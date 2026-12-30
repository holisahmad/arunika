import { NextResponse } from "next/server";
import { BRAND_CONFIG } from "@/config/brand";
import { UserRole, WithdrawalSource } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "@/lib/auth";
import {
  finalizeGatewayWithdrawalFailure,
  requestWithdrawal,
} from "@/lib/wallet-service";
import { maskBankSnapshot } from "@/lib/deposit-invoice";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { requiresMakerChecker } from "@/lib/anti-fraud";
import {
  createGatewayDisbursement,
  getGatewayRuntimeConfig,
} from "@/lib/payment-gateway";
import { recordAuditLog } from "@/lib/audit";
import {
  getWithdrawalRiskSignals,
  loadQueueRiskContext,
} from "@/lib/anti-fraud-server";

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
      bankFee: true,
      netAmount: true,
      bankSnapshotJson: true,
      status: true,
      provider: true,
      externalId: true,
      gatewayStatus: true,
      gatewayFailureReason: true,
      gatewayCompletedAt: true,
      transferProofUrl: true,
      rejectReason: true,
      firstCheckedById: true,
      firstCheckedAt: true,
      firstCheckedBy: { select: { username: true, fullName: true } },
      createdAt: true,
      reviewedAt: true,
      user: { select: { username: true, fullName: true, createdAt: true } },
    },
  });

  const riskCtx = isAdmin
    ? await loadQueueRiskContext({ userIds: rows.map((w) => w.userId) })
    : null;

  const withdrawals = rows.map((w) => ({
    id: w.id,
    userId: w.userId,
    sourceType: w.sourceType,
    grossAmount: w.grossAmount,
    feePercent: w.feePercent,
    feeAmount: w.feeAmount,
    bankFee: w.bankFee,
    netAmount: w.netAmount,
    maskedBankLabel: maskBankSnapshot(w.bankSnapshotJson),
    status: w.status,
    provider: w.provider,
    externalIdMasked: w.externalId ? `•••${w.externalId.slice(-8)}` : null,
    gatewayStatus: w.gatewayStatus,
    gatewayFailureReason: w.gatewayFailureReason,
    gatewayCompletedAt: w.gatewayCompletedAt,
    transferProofUrl: w.transferProofUrl,
    rejectReason: w.rejectReason,
    requiresSecondApproval: requiresMakerChecker(w.grossAmount),
    firstCheckedById: w.firstCheckedById,
    firstCheckedAt: w.firstCheckedAt,
    firstCheckedByUsername: w.firstCheckedBy?.username ?? null,
    createdAt: w.createdAt,
    reviewedAt: w.reviewedAt,
    user: { username: w.user.username, fullName: w.user.fullName },
    ...(riskCtx
      ? {
          riskSignals: getWithdrawalRiskSignals(riskCtx, {
            userId: w.userId,
            grossAmount: w.grossAmount,
            userCreatedAt: w.user.createdAt,
            status: w.status,
          }),
        }
      : {}),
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

    const cfg = await getGatewayRuntimeConfig();
    const needsMakerChecker = requiresMakerChecker(parsed.data.grossAmount);
    const externalId = `ARN-WD-${session.userId.slice(-6).toUpperCase()}-${Date.now()}`;
    const initialGatewayStatus = needsMakerChecker
      ? "WAITING_MAKER_CHECKER"
      : cfg.disbursementEnabled
      ? "PROCESSING"
      : "MANUAL";

    const wd = await requestWithdrawal(
      session.userId,
      parsed.data.sourceType,
      parsed.data.grossAmount,
      {
        bankFee: cfg.wdBankFee,
        provider: cfg.disbursementEnabled ? cfg.provider : "manual",
        externalId,
        gatewayStatus: initialGatewayStatus,
      }
    );

    if (!needsMakerChecker && cfg.disbursementEnabled) {
      const bank = JSON.parse(wd.bankSnapshotJson) as {
        bankName: string;
        accountNumber: string;
        accountHolderName: string;
      };
      const disb = await createGatewayDisbursement({
        externalId,
        bankName: bank.bankName,
        accountNumber: bank.accountNumber,
        accountHolderName: bank.accountHolderName,
        amount: wd.netAmount,
        description: `Penarikan dana ${BRAND_CONFIG.name} (${wd.id})`,
      });

      if (!disb.ok) {
        await finalizeGatewayWithdrawalFailure(wd.id, disb.error);
        await recordAuditLog({
          actorId: session.userId,
          action: "GATEWAY_WD_FAILED_REFUNDED",
          targetUserId: session.userId,
          ipAddress: ip,
          metadata: { withdrawalId: wd.id, externalId, reason: disb.error },
        });
        return NextResponse.json({ error: disb.error }, { status: 502 });
      }

      await prisma.withdrawal.update({
        where: { id: wd.id },
        data: { gatewaySummaryJson: JSON.stringify(disb.summary) },
      });
      await recordAuditLog({
        actorId: session.userId,
        action: "GATEWAY_WD_DISBURSED",
        targetUserId: session.userId,
        ipAddress: ip,
        metadata: { withdrawalId: wd.id, externalId, provider: disb.provider },
      });
    }

    return NextResponse.json({ ok: true, withdrawal: wd });
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : "Gagal mengajukan penarikan.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
