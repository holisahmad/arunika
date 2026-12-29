import crypto from "node:crypto";
import { NextResponse } from "next/server";
import fs from "node:fs";
import path from "node:path";
import { TicketStatus, UserRole } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "@/lib/auth";
import { sanitizeAndCompressToWebp } from "@/lib/file-security";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import {
  formatTicketPreview,
  resolveNextStatusOnAdminReply,
  resolveNextStatusOnMemberReply,
} from "@/lib/ticket-helpers";

const CHAT_IMG_DIR = path.resolve("storage/chat");

const chatSchema = z.object({
  ticketId: z.string().min(1, "Tiket wajib dipilih"),
  message: z.string().max(1500).optional(),
  isInternal: z.boolean().optional(),
});

export async function GET(request: Request) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: "Sesi Anda telah berakhir. Silakan login kembali." }, { status: 401 });
  }
  if (session.mustChangePassword) {
    return NextResponse.json(
      {
        error: "Anda wajib membuat password baru terlebih dahulu.",
        mustChangePassword: true,
      },
      { status: 403 }
    );
  }

  const isAdmin =
    session.role === UserRole.ADMIN_MEMBER ||
    session.role === UserRole.DEVELOPER;

  const { searchParams } = new URL(request.url);
  const ticketId = searchParams.get("ticketId");
  const roomParam = searchParams.get("roomUserId");
  const afterParam = searchParams.get("after");
  const markRead = searchParams.get("markRead") !== "0" && !session.impersonatorId;

  if (ticketId) {
    const ticket = await prisma.supportTicket.findUnique({
      where: { id: ticketId },
      include: {
        user: { select: { id: true, username: true, fullName: true } },
        assignedTo: { select: { id: true, username: true, fullName: true } },
        resolvedBy: { select: { username: true, fullName: true } },
      },
    });
    if (!ticket) {
      return NextResponse.json(
        { error: "Tiket tidak ditemukan." },
        { status: 404 }
      );
    }
    if (!isAdmin && ticket.userId !== session.userId) {
      return NextResponse.json({ error: "Anda tidak memiliki izin untuk mengakses data ini." }, { status: 403 });
    }

    const afterDate = afterParam ? new Date(afterParam) : null;
    const isIncremental = Boolean(
      afterDate && Number.isFinite(afterDate.getTime())
    );

    const rawMessages = await prisma.supportChatMessage.findMany({
      where: {
        ticketId,
        // Catatan internal TIDAK PERNAH dikirim ke member
        ...(isAdmin ? {} : { isInternal: false }),
        ...(isIncremental && afterDate ? { createdAt: { gt: afterDate } } : {}),
      },
      // Jika fetch awal, ambil 250 pesan TERBARU lalu balikkan ke urutan kronologis
      orderBy: { createdAt: isIncremental ? "asc" : "desc" },
      take: 250,
      include: {
        sender: { select: { username: true, role: true, fullName: true } },
      },
    });
    const messages = isIncremental ? rawMessages : rawMessages.reverse();

    if (markRead) {
      if (isAdmin && ticket.adminUnreadCount > 0) {
        await prisma.supportTicket.update({
          where: { id: ticketId },
          data: { adminUnreadCount: 0, adminLastReadAt: new Date() },
        });
      } else if (!isAdmin && ticket.memberUnreadCount > 0) {
        await prisma.supportTicket.update({
          where: { id: ticketId },
          data: { memberUnreadCount: 0, memberLastReadAt: new Date() },
        });
      }
    }

    const safeTicket = isAdmin
      ? ticket
      : {
          id: ticket.id,
          subject: ticket.subject,
          category: ticket.category,
          status: ticket.status,
          pendingReason:
            ticket.status === "PENDING_MEMBER" ? ticket.pendingReason : null,
          closeReason: ticket.closeReason,
          resolutionNote: ticket.resolutionNote,
          lastMessageAt: ticket.lastMessageAt,
          memberUnreadCount: markRead ? 0 : ticket.memberUnreadCount,
        };

    return NextResponse.json({ ticket: safeTicket, messages });
  }

  // Backward-compatible read-only query untuk pesan lama tanpa ticketId
  const roomUserId = isAdmin && roomParam ? roomParam : session.userId;
  const messages = await prisma.supportChatMessage.findMany({
    where: {
      roomUserId,
      ticketId: null,
      ...(isAdmin ? {} : { isInternal: false }),
    },
    orderBy: { createdAt: "asc" },
    take: 100,
    include: {
      sender: { select: { username: true, role: true, fullName: true } },
    },
  });

  return NextResponse.json({ messages, activeRoomUserId: roomUserId });
}

export async function POST(request: Request) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: "Sesi Anda telah berakhir. Silakan login kembali." }, { status: 401 });
  }
  if (session.mustChangePassword) {
    return NextResponse.json(
      {
        error: "Anda wajib membuat password baru terlebih dahulu.",
        mustChangePassword: true,
      },
      { status: 403 }
    );
  }

  if (session.impersonatorId) {
    return NextResponse.json(
      { error: "Tidak dapat mengirim pesan saat mode impersonate admin." },
      { status: 403 }
    );
  }

  const senderUser = await prisma.user.findUnique({
    where: { id: session.userId },
    select: { accountType: true },
  });
  if (senderUser?.accountType === "PROMO") {
    return NextResponse.json(
      { error: "Akun promosi perusahaan tidak dapat menggunakan layanan chat." },
      { status: 403 }
    );
  }

  const ip = getClientIp(request.headers);
  const rl = checkRateLimit(`chat-send:${session.userId}:${ip}`, 20, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Terlalu banyak pesan dalam 1 menit. Mohon tunggu sebentar." },
      { status: 429 }
    );
  }

  const isAdmin =
    session.role === UserRole.ADMIN_MEMBER ||
    session.role === UserRole.DEVELOPER;

  let ticketId: string | undefined;
  let messageText = "";
  let isInternal = false;
  let files: File[] = [];
  const writtenPaths: string[] = [];

  try {
    const contentType = request.headers.get("content-type") || "";
    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      ticketId = String(formData.get("ticketId") || "").trim() || undefined;
      messageText = String(formData.get("message") || "").trim();
      isInternal =
        isAdmin && String(formData.get("isInternal") || "") === "true";

      files = formData
        .getAll("images")
        .filter((f): f is File => f instanceof File && f.size > 0);

      if (files.length > 3) {
        return NextResponse.json(
          { error: "Maksimal 3 gambar per pesan." },
          { status: 400 }
        );
      }
    } else {
      const body = await request.json();
      const parsed = chatSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          { error: parsed.error.issues[0]?.message || "Pesan tidak valid." },
          { status: 400 }
        );
      }
      ticketId = parsed.data.ticketId;
      messageText = (parsed.data.message || "").trim();
      isInternal = Boolean(isAdmin && parsed.data.isInternal);
    }

    if (!ticketId) {
      return NextResponse.json(
        { error: "Tiket wajib dipilih sebelum mengirim pesan." },
        { status: 400 }
      );
    }

    if (messageText.length > 1500) {
      return NextResponse.json(
        { error: "Pesan maksimal 1500 karakter." },
        { status: 400 }
      );
    }

    if (!messageText && files.length === 0) {
      return NextResponse.json(
        { error: "Tulis pesan atau pilih minimal 1 gambar." },
        { status: 400 }
      );
    }

    const ticket = await prisma.supportTicket.findUnique({
      where: { id: ticketId },
    });
    if (!ticket) {
      return NextResponse.json(
        { error: "Tiket tidak ditemukan." },
        { status: 404 }
      );
    }
    if (!isAdmin && ticket.userId !== session.userId) {
      return NextResponse.json({ error: "Anda tidak memiliki izin untuk mengakses data ini." }, { status: 403 });
    }

    const nextStatus = isAdmin
      ? resolveNextStatusOnAdminReply(ticket.status, isInternal)
      : resolveNextStatusOnMemberReply(
          ticket.status,
          Boolean(ticket.assignedToId)
        );

    if (nextStatus === null) {
      return NextResponse.json(
        {
          error:
            "Tiket ini sudah selesai/ditutup. Buka kembali tiket atau buat tiket baru.",
        },
        { status: 400 }
      );
    }

    // Validasi & kompres gambar sebelum menulis ke disk
    const compressedImages: Buffer[] = [];
    for (const file of files) {
      if (file.size > 5 * 1024 * 1024) {
        return NextResponse.json(
          { error: "Ukuran tiap gambar maksimal 5 MB sebelum kompresi." },
          { status: 400 }
        );
      }
      const buf = Buffer.from(await file.arrayBuffer());
      try {
        compressedImages.push(await sanitizeAndCompressToWebp(buf));
      } catch (imgErr) {
        return NextResponse.json(
          {
            error:
              imgErr instanceof Error
                ? imgErr.message
                : "Lampiran bukan gambar valid.",
          },
          { status: 400 }
        );
      }
    }

    const imageUrls: string[] = [];
    if (compressedImages.length > 0) {
      fs.mkdirSync(CHAT_IMG_DIR, { recursive: true });
      for (const webpBuf of compressedImages) {
        const fileName = `chat-${crypto.randomUUID()}.webp`;
        const destPath = path.join(CHAT_IMG_DIR, fileName);
        fs.writeFileSync(destPath, webpBuf);
        writtenPaths.push(destPath);
        imageUrls.push(`/api/chat/image/${fileName}`);
      }
    }

    const imageUrlsJson =
      imageUrls.length > 0 ? JSON.stringify(imageUrls) : null;
    const now = new Date();
    const preview = formatTicketPreview(messageText, imageUrls.length > 0);

    const created = await prisma.$transaction(async (tx) => {
      const msg = await tx.supportChatMessage.create({
        data: {
          ticketId: ticket.id,
          roomUserId: ticket.userId,
          senderId: session.userId,
          message: messageText || "(Lampiran gambar)",
          imageUrlsJson,
          isInternal,
        },
        include: {
          sender: { select: { username: true, role: true, fullName: true } },
        },
      });

      if (isInternal) {
        await tx.supportTicket.update({
          where: { id: ticket.id },
          data: { updatedAt: now },
        });
      } else if (isAdmin) {
        await tx.supportTicket.update({
          where: { id: ticket.id },
          data: {
            status: nextStatus as TicketStatus,
            lastMessageAt: now,
            lastMessagePreview: preview,
            lastSenderRole: "ADMIN",
            memberUnreadCount: { increment: 1 },
            adminUnreadCount: 0,
            adminLastReadAt: now,
            ...(nextStatus === "IN_PROGRESS" && !ticket.assignedToId
              ? { assignedToId: session.userId }
              : {}),
          },
        });
      } else {
        await tx.supportTicket.update({
          where: { id: ticket.id },
          data: {
            status: nextStatus as TicketStatus,
            lastMessageAt: now,
            lastMessagePreview: preview,
            lastSenderRole: "MEMBER",
            adminUnreadCount: { increment: 1 },
            memberUnreadCount: 0,
            memberLastReadAt: now,
            pendingReason:
              nextStatus !== ticket.status ? null : ticket.pendingReason,
          },
        });
      }

      return msg;
    });

    return NextResponse.json({ ok: true, message: created, status: nextStatus });
  } catch (err) {
    for (const p of writtenPaths) {
      if (fs.existsSync(p)) {
        try {
          fs.unlinkSync(p);
        } catch {
          // ignore
        }
      }
    }
    console.error("Chat send error:", err);
    return NextResponse.json(
      { error: "Gagal mengirim pesan." },
      { status: 500 }
    );
  }
}
