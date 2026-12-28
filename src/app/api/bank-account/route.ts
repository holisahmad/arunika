import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "@/lib/auth";
import { updateOrLockBankAccount } from "@/lib/wallet-service";
import { recordAuditLog } from "@/lib/audit";
import { maskAccountNumber } from "@/lib/dashboard-helpers";
import { validateBankAccountInput } from "@/lib/bank-helpers";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

const bankSchema = z.object({
  bankName: z.string().min(2).max(50),
  accountNumber: z.string().min(5).max(30),
  accountHolderName: z.string().min(2).max(80),
  lockNow: z.boolean().optional(),
});

export async function GET() {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: "Sesi Anda telah berakhir. Silakan login kembali." }, { status: 401 });
  }

  const bankAccount = await prisma.bankAccount.findUnique({
    where: { userId: session.userId },
    select: {
      bankName: true,
      accountNumber: true,
      accountHolderName: true,
      isLocked: true,
      lockedAt: true,
    },
  });

  return NextResponse.json({
    bankAccount: bankAccount
      ? {
          bankName: bankAccount.bankName,
          accountNumber: maskAccountNumber(bankAccount.accountNumber),
          accountHolderName: bankAccount.accountHolderName,
          isLocked: bankAccount.isLocked,
          lockedAt: bankAccount.lockedAt,
        }
      : null,
  });
}

export async function PUT(request: Request) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: "Sesi Anda telah berakhir. Silakan login kembali." }, { status: 401 });
  }

  if (session.impersonatorId) {
    return NextResponse.json(
      {
        error:
          "Aksi sensitif penguncian rekening tidak diizinkan saat mode impersonate admin.",
      },
      { status: 403 }
    );
  }

  const ip = getClientIp(request.headers);
  const rl = checkRateLimit(`bank:${session.userId}:${ip}`, 8, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Terlalu banyak percobaan. Tunggu 1 menit." },
      { status: 429 }
    );
  }

  try {
    const body = await request.json();
    const parsed = bankSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message || "Data rekening tidak valid.",
        },
        { status: 400 }
      );
    }

    const bankCheck = validateBankAccountInput(parsed.data);
    if (!bankCheck.valid) {
      return NextResponse.json(
        { error: bankCheck.error || "Data rekening tidak valid." },
        { status: 400 }
      );
    }

    const updated = await updateOrLockBankAccount(session.userId, {
      bankName: bankCheck.bankName,
      accountNumber: bankCheck.accountNumber,
      accountHolderName: bankCheck.accountHolderName,
      lockNow: true,
    });

    const maskedNumber = maskAccountNumber(updated.accountNumber);

    await recordAuditLog({
      actorId: session.userId,
      action: "LOCK_BANK_ACCOUNT",
      targetUserId: session.userId,
      metadata: {
        bankName: updated.bankName,
        maskedAccountNumber: maskedNumber,
      },
    });

    return NextResponse.json({
      ok: true,
      bankAccount: {
        bankName: updated.bankName,
        accountNumber: maskedNumber,
        accountHolderName: updated.accountHolderName,
        isLocked: updated.isLocked,
        lockedAt: updated.lockedAt,
      },
    });
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : "Gagal menyimpan rekening.";
    const status = msg.includes("terkunci") ? 403 : 400;
    return NextResponse.json({ error: msg }, { status });
  }
}
