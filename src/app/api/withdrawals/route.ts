import { NextResponse } from "next/server";
import { UserRole, WithdrawalSource } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "@/lib/auth";
import { requestWithdrawal } from "@/lib/wallet-service";
import { maskBankSnapshot } from "@/lib/deposit-invoice";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

const wdSchema = z.object({
  sourceType: z.nativeEnum(WithdrawalSource),
  grossAmount: z.number().int().positive(),
});

export async function GET() {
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

  const rows = await prisma.withdrawal.findMany({
    where: isAdmin ? {} : { userId: session.userId },
    orderBy: { createdAt: "desc" },
    take: 100,
    select: {
      id: true,
      userId: true,
      sourceType: true,
      grossAmount: true,
      feePercent: true,
      feeAmount: true,
      netAmount: true,
      bankSnapshotJson: true,
      status: true,
      rejectReason: true,
      createdAt: true,
      reviewedAt: true,
      user: { select: { username: true, fullName: true } },
    },
  });

  const withdrawals = rows.map((w) => ({
    id: w.id,
    userId: w.userId,
    sourceType: w.sourceType,
    grossAmount: w.grossAmount,
    feePercent: w.feePercent,
    feeAmount: w.feeAmount,
    netAmount: w.netAmount,
    maskedBankLabel: maskBankSnapshot(w.bankSnapshotJson),
    status: w.status,
    rejectReason: w.rejectReason,
    createdAt: w.createdAt,
    reviewedAt: w.reviewedAt,
    user: w.user,
  }));

  return NextResponse.json({ withdrawals });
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
      {
        error:
          "Pengajuan penarikan dana (WD) tidak diizinkan saat Mode Bantuan Admin aktif (hanya baca).",
      },
      { status: 403 }
    );
  }

  const ip = getClientIp(request.headers);
  const rl = checkRateLimit(`wd:${session.userId}:${ip}`, 5, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Terlalu banyak pengajuan WD. Tunggu 1 menit." },
      { status: 429 }
    );
  }

  try {
    const body = await request.json();
    const parsed = wdSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Data penarikan tidak valid." },
        { status: 400 }
      );
    }

    const wd = await requestWithdrawal(
      session.userId,
      parsed.data.sourceType,
      parsed.data.grossAmount
    );
    return NextResponse.json({ ok: true, withdrawal: wd });
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : "Gagal mengajukan penarikan.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
