import { NextResponse } from "next/server";
import { DepositStatus, UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { queryGatewayDepositStatus } from "@/lib/payment-gateway";
import { approveDepositAndPlaceSlot } from "@/lib/matrix-engine";
import { recordAuditLog } from "@/lib/audit";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole([UserRole.ADMIN_MEMBER, UserRole.DEVELOPER]);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { id } = await context.params;
  const deposit = await prisma.deposit.findUnique({
    where: { id },
    select: {
      id: true,
      userId: true,
      status: true,
      paymentMethod: true,
      provider: true,
      externalId: true,
      totalAmount: true,
      gatewaySummaryJson: true,
    },
  });

  if (!deposit) {
    return NextResponse.json(
      { error: "Tagihan deposit tidak ditemukan." },
      { status: 404 }
    );
  }
  if (deposit.status !== DepositStatus.PENDING) {
    return NextResponse.json({
      ok: true,
      status: deposit.status,
      message: "Deposit sudah diproses sebelumnya.",
    });
  }
  if (deposit.paymentMethod !== "QRIS_AUTO" && deposit.paymentMethod !== "VA_AUTO") {
    return NextResponse.json(
      { error: "Hanya tagihan gateway otomatis yang dapat direkonsiliasi ke gateway." },
      { status: 400 }
    );
  }

  const gw = await queryGatewayDepositStatus({
    provider: deposit.provider,
    paymentMethod: deposit.paymentMethod,
    externalId: deposit.externalId,
    gatewaySummaryJson: deposit.gatewaySummaryJson,
  });

  if (gw.status === "PAID" && (!gw.paidAmount || gw.paidAmount === deposit.totalAmount)) {
    const res = await approveDepositAndPlaceSlot(deposit.id, auth.session.userId, {
      idempotent: true,
      gatewayPaidAt: new Date(),
    });
    await recordAuditLog({
      actorId: auth.session.userId,
      action: "RECONCILE_GATEWAY_DEPOSIT_PAID",
      targetUserId: deposit.userId,
      metadata: { depositId: deposit.id, externalId: deposit.externalId },
    });
    return NextResponse.json({ ok: true, status: "APPROVED", ...res });
  }

  return NextResponse.json({
    ok: true,
    status: deposit.status,
    gatewayStatus: gw.status,
    message:
      gw.status === "EXPIRED"
        ? "Tagihan tercatat kedaluwarsa di gateway."
        : "Tagihan masih menunggu pembayaran di gateway.",
  });
}
