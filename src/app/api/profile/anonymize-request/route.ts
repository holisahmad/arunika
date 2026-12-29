import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "@/lib/auth";
import { recordAuditLog } from "@/lib/audit";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import {
  ANONYMIZE_CONFIRM_WORD,
  checkAnonymizeEligibility,
  isUserAnonymized,
} from "@/lib/privacy-helpers";

const requestSchema = z.object({
  confirmWord: z.string().trim(),
  currentPassword: z.string().optional(),
  reason: z.string().trim().max(300).optional(),
});

export async function POST(request: Request) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json(
      { error: "Sesi Anda telah berakhir. Silakan login kembali." },
      { status: 401 }
    );
  }
  if (session.impersonatorId) {
    return NextResponse.json(
      { error: "Permintaan anonimisasi tidak diizinkan saat Mode Bantuan." },
      { status: 403 }
    );
  }

  const ip = getClientIp(request.headers);
  const rl = checkRateLimit(`anon-req:${session.userId}:${ip}`, 5, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Terlalu banyak permintaan. Tunggu 1 menit." },
      { status: 429 }
    );
  }

  let parsedBody: z.infer<typeof requestSchema>;
  try {
    const body = await request.json();
    const res = requestSchema.safeParse(body);
    if (!res.success) {
      return NextResponse.json(
        { error: "Format permintaan anonimisasi tidak valid." },
        { status: 400 }
      );
    }
    parsedBody = res.data;
  } catch {
    return NextResponse.json(
      { error: "Format permintaan anonimisasi tidak valid." },
      { status: 400 }
    );
  }

  if (parsedBody.confirmWord.toUpperCase() !== ANONYMIZE_CONFIRM_WORD) {
    return NextResponse.json(
      { error: `Ketik kata konfirmasi ${ANONYMIZE_CONFIRM_WORD} dengan benar.` },
      { status: 400 }
    );
  }

  const [user, pendingDepositCount, pendingWithdrawalCount] = await Promise.all([
    prisma.user.findUnique({
      where: { id: session.userId },
      select: {
        id: true,
        username: true,
        email: true,
        role: true,
        passwordHash: true,
        wallet: {
          select: {
            referralBalance: true,
            cycleWithdrawableBalance: true,
            lockedStageBalance: true,
            consultantBalance: true,
            developerBalance: true,
          },
        },
      },
    }),
    prisma.deposit.count({
      where: { userId: session.userId, status: "PENDING" },
    }),
    prisma.withdrawal.count({
      where: { userId: session.userId, status: "PENDING" },
    }),
  ]);

  if (!user) {
    return NextResponse.json({ error: "Akun tidak ditemukan." }, { status: 404 });
  }

  if (user.passwordHash) {
    if (!parsedBody.currentPassword) {
      return NextResponse.json(
        { error: "Masukkan password saat ini untuk verifikasi." },
        { status: 400 }
      );
    }
    const valid = await bcrypt.compare(
      parsedBody.currentPassword,
      user.passwordHash
    );
    if (!valid) {
      return NextResponse.json(
        { error: "Password saat ini tidak cocok." },
        { status: 400 }
      );
    }
  }

  const eligibility = checkAnonymizeEligibility({
    role: user.role,
    isAnonymized: isUserAnonymized(user.email, user.username),
    wallet: user.wallet,
    pendingDepositCount,
    pendingWithdrawalCount,
  });
  if (!eligibility.ok) {
    return NextResponse.json({ error: eligibility.error }, { status: 400 });
  }

  const now = new Date();
  const ticket = await prisma.supportTicket.create({
    data: {
      userId: user.id,
      category: "ACCOUNT",
      priority: "HIGH",
      subject: "Permintaan Anonimisasi Akun (Hak Privasi)",
      status: "OPEN",
      lastMessageAt: now,
      lastSenderRole: "MEMBER",
      adminUnreadCount: 1,
      messages: {
        create: {
          roomUserId: user.id,
          senderId: user.id,
          message:
            parsedBody.reason ||
            "Saya mengajukan anonimisasi akun sesuai kebijakan privasi (saldo Rp0, tanpa transaksi menunggu).",
        },
      },
    },
    select: { id: true },
  });

  await recordAuditLog({
    actorId: user.id,
    action: "MEMBER_ANONYMIZATION_REQUESTED",
    ipAddress: ip,
    metadata: { ticketId: ticket.id },
  });

  return NextResponse.json({
    ok: true,
    ticketId: ticket.id,
    message:
      "Permintaan anonimisasi akun telah dicatat dan dikirim ke antrean admin.",
  });
}
