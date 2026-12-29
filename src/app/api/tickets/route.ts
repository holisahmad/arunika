import crypto from "node:crypto";
import { NextResponse } from "next/server";
import fs from "node:fs";
import path from "node:path";
import {
  Prisma,
  TicketCategory,
  TicketPriority,
  TicketStatus,
  UserRole,
} from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getServerSession, requireRole } from "@/lib/auth";
import { recordAuditLog } from "@/lib/audit";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { sanitizeAndCompressToWebp } from "@/lib/file-security";
import {
  formatTicketPreview,
  inferInitialTicketPriority,
} from "@/lib/ticket-helpers";

const CHAT_IMG_DIR = path.resolve("storage/chat");

const createTicketSchema = z.object({
  subject: z.string().min(3, "Subjek tiket minimal 3 karakter").max(120),
  message: z.string().max(1500).optional().default(""),
  category: z
    .enum(["DEPOSIT", "WITHDRAWAL", "BANK_LOCK", "EBOOK", "ACCOUNT", "OTHER"])
    .optional()
    .default("OTHER"),
});

const patchTicketSchema = z.object({
  ticketId: z.string().min(1),
  action: z
    .enum(["CLAIM", "ASSIGN", "UPDATE_META", "SET_STATUS"])
    .optional(),
  status: z
    .enum([
      "OPEN",
      "IN_PROGRESS",
      "PENDING_MEMBER",
      "PENDING_INTERNAL",
      "RESOLVED",
      "CLOSED",
    ])
    .optional(),
  priority: z.enum(["LOW", "NORMAL", "HIGH", "URGENT"]).optional(),
  category: z
    .enum(["DEPOSIT", "WITHDRAWAL", "BANK_LOCK", "EBOOK", "ACCOUNT", "OTHER"])
    .optional(),
  assignedToId: z.string().nullable().optional(),
  pendingReason: z.string().max(500).optional(),
  closeReason: z.string().max(500).optional(),
  resolutionNote: z.string().max(1000).optional(),
  followUpAt: z.string().nullable().optional(),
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
  const statusFilter = searchParams.get("status") as TicketStatus | null;
  const tab = searchParams.get("tab") || "all"; // new | mine | waiting | closed | all
  const q = (searchParams.get("q") || "").trim();
  const category = searchParams.get("category") as TicketCategory | null;
  const priority = searchParams.get("priority") as TicketPriority | null;
  const assignee = searchParams.get("assignee") || "";
  const cursor = Math.max(0, Number.parseInt(searchParams.get("cursor") || "0", 10) || 0);
  const limit = Math.min(50, Math.max(1, Number.parseInt(searchParams.get("limit") || "20", 10) || 20));
  const checkSince = searchParams.get("checkSince");

  // Lightweight change-check endpoint for visible-tab refresh
  if (checkSince && isAdmin) {
    const sinceDate = new Date(checkSince);
    const [changedCount, latest, unreadCount] = await Promise.all([
      Number.isFinite(sinceDate.getTime())
        ? prisma.supportTicket.count({
            where: { updatedAt: { gt: sinceDate } },
          })
        : 0,
      prisma.supportTicket.findFirst({
        orderBy: { updatedAt: "desc" },
        select: { updatedAt: true },
      }),
      prisma.supportTicket.count({
        where: { adminUnreadCount: { gt: 0 }, status: { notIn: ["RESOLVED", "CLOSED"] } },
      }),
    ]);

    return NextResponse.json({
      hasUpdates: changedCount > 0,
      latestUpdatedAt: latest?.updatedAt?.toISOString() ?? null,
      unreadTicketsCount: unreadCount,
    });
  }

  const where: Prisma.SupportTicketWhereInput = {
    ...(isAdmin ? {} : { userId: session.userId }),
    ...(statusFilter ? { status: statusFilter } : {}),
    ...(category ? { category } : {}),
    ...(priority ? { priority } : {}),
  };

  if (isAdmin) {
    if (tab === "new") {
      where.status = TicketStatus.OPEN;
    } else if (tab === "mine") {
      where.assignedToId = session.userId;
      where.status = { notIn: [TicketStatus.RESOLVED, TicketStatus.CLOSED] };
    } else if (tab === "waiting") {
      where.status = {
        in: [TicketStatus.PENDING_MEMBER, TicketStatus.PENDING_INTERNAL],
      };
    } else if (tab === "closed") {
      where.status = { in: [TicketStatus.RESOLVED, TicketStatus.CLOSED] };
    }

    if (assignee === "me") {
      where.assignedToId = session.userId;
    } else if (assignee === "unassigned") {
      where.assignedToId = null;
    } else if (assignee) {
      where.assignedToId = assignee;
    }

    if (q.length >= 1) {
      where.OR = [
        { subject: { contains: q, mode: "insensitive" } },
        { lastMessagePreview: { contains: q, mode: "insensitive" } },
        { user: { username: { contains: q, mode: "insensitive" } } },
        { user: { fullName: { contains: q, mode: "insensitive" } } },
      ];
    }
  }

  const [tickets, totalMatching] = await Promise.all([
    prisma.supportTicket.findMany({
      where,
      orderBy: isAdmin
        ? [{ priority: "desc" }, { lastMessageAt: "asc" }]
        : [{ updatedAt: "desc" }],
      skip: cursor,
      take: limit,
      include: {
        user: { select: { id: true, username: true, fullName: true, city: true } },
        assignedTo: { select: { id: true, username: true, fullName: true } },
        resolvedBy: { select: { username: true, fullName: true } },
        _count: { select: { messages: true } },
      },
    }),
    prisma.supportTicket.count({ where }),
  ]);

  const nextCursor = cursor + tickets.length < totalMatching ? cursor + tickets.length : null;

  if (!isAdmin) {
    // Jangan membocorkan field internal admin (assignedTo, adminUnreadCount, pendingReason internal) ke member
    const safeTickets = tickets.map((t) => ({
      id: t.id,
      subject: t.subject,
      category: t.category,
      status: t.status,
      pendingReason: t.status === "PENDING_MEMBER" ? t.pendingReason : null,
      closeReason: t.closeReason,
      resolutionNote: t.resolutionNote,
      lastMessageAt: t.lastMessageAt,
      lastMessagePreview: t.lastMessagePreview,
      memberUnreadCount: t.memberUnreadCount,
      createdAt: t.createdAt,
      updatedAt: t.updatedAt,
    }));
    return NextResponse.json({
      tickets: safeTickets,
      totalMatching,
      nextCursor,
    });
  }

  const [newCount, mineCount, waitingCount, closedCount, allCount, admins, latest] =
    await Promise.all([
      prisma.supportTicket.count({ where: { status: TicketStatus.OPEN } }),
      prisma.supportTicket.count({
        where: {
          assignedToId: session.userId,
          status: { notIn: [TicketStatus.RESOLVED, TicketStatus.CLOSED] },
        },
      }),
      prisma.supportTicket.count({
        where: {
          status: {
            in: [TicketStatus.PENDING_MEMBER, TicketStatus.PENDING_INTERNAL],
          },
        },
      }),
      prisma.supportTicket.count({
        where: { status: { in: [TicketStatus.RESOLVED, TicketStatus.CLOSED] } },
      }),
      prisma.supportTicket.count(),
      prisma.user.findMany({
        where: {
          role: { in: [UserRole.ADMIN_MEMBER, UserRole.DEVELOPER] },
          isSuspended: false,
        },
        select: { id: true, username: true, fullName: true },
        orderBy: { fullName: "asc" },
      }),
      prisma.supportTicket.findFirst({
        orderBy: { updatedAt: "desc" },
        select: { updatedAt: true },
      }),
    ]);

  return NextResponse.json({
    tickets,
    totalMatching,
    nextCursor,
    tabCounts: {
      new: newCount,
      mine: mineCount,
      waiting: waitingCount,
      closed: closedCount,
      all: allCount,
    },
    admins,
    latestUpdatedAt: latest?.updatedAt?.toISOString() ?? null,
  });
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
      { error: "Tidak dapat membuat tiket saat mode impersonate admin." },
      { status: 403 }
    );
  }

  const creatorUser = await prisma.user.findUnique({
    where: { id: session.userId },
    select: { accountType: true },
  });
  if (creatorUser?.accountType === "PROMO") {
    return NextResponse.json(
      { error: "Akun promosi perusahaan tidak dapat membuat tiket bantuan." },
      { status: 403 }
    );
  }

  const ip = getClientIp(request.headers);
  const rl = checkRateLimit(`ticket-create:${session.userId}:${ip}`, 8, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Terlalu banyak pembuatan tiket. Tunggu 1 menit." },
      { status: 429 }
    );
  }

  const writtenPaths: string[] = [];

  try {
    let subject = "";
    let messageText = "";
    let categoryRaw = "OTHER";
    let files: File[] = [];

    const contentType = request.headers.get("content-type") || "";
    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      subject = String(formData.get("subject") || "").trim();
      messageText = String(formData.get("message") || "").trim();
      categoryRaw = String(formData.get("category") || "OTHER").trim();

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
      subject = String(body.subject || "").trim();
      messageText = String(body.message || "").trim();
      categoryRaw = String(body.category || "OTHER").trim();
    }

    const parsed = createTicketSchema.safeParse({
      subject,
      message: messageText,
      category: categoryRaw,
    });
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Data tiket tidak valid." },
        { status: 400 }
      );
    }

    if (parsed.data.message.length < 3 && files.length === 0) {
      return NextResponse.json(
        { error: "Tulis pesan minimal 3 karakter atau lampirkan gambar." },
        { status: 400 }
      );
    }

    const compressedImages: Buffer[] = [];
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      if (file.size > 5 * 1024 * 1024) {
        return NextResponse.json(
          { error: "Ukuran tiap gambar maksimal 5 MB." },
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
        const dest = path.join(CHAT_IMG_DIR, fileName);
        fs.writeFileSync(dest, webpBuf);
        writtenPaths.push(dest);
        imageUrls.push(`/api/chat/image/${fileName}`);
      }
    }

    const priority = inferInitialTicketPriority(
      parsed.data.category,
      parsed.data.subject,
      parsed.data.message
    );
    const preview = formatTicketPreview(
      parsed.data.message,
      imageUrls.length > 0
    );
    const now = new Date();

    const ticket = await prisma.supportTicket.create({
      data: {
        userId: session.userId,
        subject: parsed.data.subject,
        category: parsed.data.category as TicketCategory,
        priority: priority as TicketPriority,
        status: TicketStatus.OPEN,
        lastMessageAt: now,
        lastMessagePreview: preview,
        lastSenderRole: "MEMBER",
        adminUnreadCount: 1,
        memberUnreadCount: 0,
        memberLastReadAt: now,
        messages: {
          create: {
            roomUserId: session.userId,
            senderId: session.userId,
            message: parsed.data.message || "(Lampiran gambar)",
            imageUrlsJson:
              imageUrls.length > 0 ? JSON.stringify(imageUrls) : null,
            isInternal: false,
          },
        },
      },
      select: {
        id: true,
        subject: true,
        category: true,
        status: true,
        createdAt: true,
      },
    });

    return NextResponse.json({ ok: true, ticket });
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
    console.error("Create ticket error:", err);
    return NextResponse.json(
      { error: "Gagal membuat tiket." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  const auth = await requireRole([UserRole.ADMIN_MEMBER, UserRole.DEVELOPER]);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const body = await request.json();
    const parsed = patchTicketSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Input tidak valid." },
        { status: 400 }
      );
    }

    const existing = await prisma.supportTicket.findUnique({
      where: { id: parsed.data.ticketId },
    });
    if (!existing) {
      return NextResponse.json(
        { error: "Tiket tidak ditemukan." },
        { status: 404 }
      );
    }

    const { action, status, priority, category, assignedToId, pendingReason, closeReason, resolutionNote, followUpAt } =
      parsed.data;

    const updateData: Prisma.SupportTicketUpdateInput = {};
    let auditAction = "TICKET_UPDATED";
    let closingMessageText: string | null = null;

    if (action === "CLAIM") {
      updateData.assignedTo = { connect: { id: auth.session.userId } };
      if (existing.status === TicketStatus.OPEN) {
        updateData.status = TicketStatus.IN_PROGRESS;
      }
      auditAction = "TICKET_CLAIMED";
    } else if (action === "ASSIGN") {
      updateData.assignedTo = assignedToId
        ? { connect: { id: assignedToId } }
        : { disconnect: true };
      if (assignedToId && existing.status === TicketStatus.OPEN) {
        updateData.status = TicketStatus.IN_PROGRESS;
      }
      auditAction = "TICKET_ASSIGNED";
    } else if (action === "UPDATE_META") {
      if (priority) updateData.priority = priority as TicketPriority;
      if (category) updateData.category = category as TicketCategory;
      auditAction = "TICKET_META_UPDATED";
    } else {
      const targetStatus = status || existing.status;
      if (
        (targetStatus === "PENDING_MEMBER" ||
          targetStatus === "PENDING_INTERNAL") &&
        (!pendingReason || pendingReason.trim().length < 3)
      ) {
        return NextResponse.json(
          { error: "Alasan pending wajib diisi (min. 3 karakter)." },
          { status: 400 }
        );
      }
      if (
        targetStatus === "CLOSED" &&
        (!closeReason || closeReason.trim().length < 5)
      ) {
        return NextResponse.json(
          { error: "Alasan penutupan/penolakan wajib diisi (min. 5 karakter)." },
          { status: 400 }
        );
      }
      if (
        targetStatus === "RESOLVED" &&
        (!resolutionNote || resolutionNote.trim().length < 5)
      ) {
        return NextResponse.json(
          { error: "Ringkasan penyelesaian wajib diisi (min. 5 karakter)." },
          { status: 400 }
        );
      }

      updateData.status = targetStatus as TicketStatus;
      auditAction = `TICKET_${targetStatus}`;

      if (
        targetStatus === "PENDING_MEMBER" ||
        targetStatus === "PENDING_INTERNAL"
      ) {
        updateData.pendingReason = pendingReason?.trim() || null;
        updateData.followUpAt = followUpAt ? new Date(followUpAt) : null;
      } else if (targetStatus === "RESOLVED") {
        const note = resolutionNote!.trim();
        updateData.resolutionNote = note;
        updateData.resolvedBy = { connect: { id: auth.session.userId } };
        updateData.resolvedAt = new Date();
        updateData.pendingReason = null;
        closingMessageText = `Tiket diselesaikan oleh Admin.\nRingkasan: ${note}`;
      } else if (targetStatus === "CLOSED") {
        const reason = closeReason!.trim();
        updateData.closeReason = reason;
        updateData.resolvedBy = { connect: { id: auth.session.userId } };
        updateData.resolvedAt = new Date();
        updateData.pendingReason = null;
        closingMessageText = `Tiket ditutup oleh Admin.\nAlasan: ${reason}`;
      } else if (targetStatus === "OPEN" || targetStatus === "IN_PROGRESS") {
        updateData.pendingReason = null;
        updateData.closeReason = null;
        updateData.followUpAt = null;
      }
    }

    const updated = await prisma.$transaction(async (tx) => {
      if (closingMessageText) {
        const now = new Date();
        await tx.supportChatMessage.create({
          data: {
            ticketId: existing.id,
            roomUserId: existing.userId,
            senderId: auth.session.userId,
            message: closingMessageText,
            isInternal: false,
          },
        });
        updateData.lastMessageAt = now;
        updateData.lastMessagePreview = formatTicketPreview(closingMessageText);
        updateData.lastSenderRole = "ADMIN";
        updateData.memberUnreadCount = { increment: 1 };
      }

      return tx.supportTicket.update({
        where: { id: existing.id },
        data: updateData,
        include: {
          user: { select: { id: true, username: true, fullName: true, city: true } },
          assignedTo: { select: { id: true, username: true, fullName: true } },
          resolvedBy: { select: { username: true, fullName: true } },
        },
      });
    });

    await recordAuditLog({
      actorId: auth.session.userId,
      action: auditAction,
      targetUserId: updated.userId,
      metadata: {
        ticketId: updated.id,
        status: updated.status,
        priority: updated.priority,
        category: updated.category,
        assignedToId: updated.assignedToId,
        pendingReason: updated.pendingReason,
        closeReason: updated.closeReason,
        resolutionNote: updated.resolutionNote,
      },
    });

    return NextResponse.json({ ok: true, ticket: updated });
  } catch (err) {
    console.error("Update ticket error:", err);
    return NextResponse.json(
      { error: "Gagal memperbarui tiket." },
      { status: 500 }
    );
  }
}
