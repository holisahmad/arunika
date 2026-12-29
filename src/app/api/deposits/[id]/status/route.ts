import { NextResponse } from "next/server";
import { DepositStatus, UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "@/lib/auth";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { queryGatewayDepositStatus } from "@/lib/payment-gateway";
import { approveDepositAndPlaceSlot } from "@/lib/matrix-engine";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json(
      { error: "Sesi Anda telah berakhir. Silakan login kembali." },
      { status: 401 }
    );
  }

  const ip = getClientIp(request.headers);
  const rl = checkRateLimit(`dep-status:${session.userId}:${ip}`, 20, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Terlalu sering memeriksa status. Tunggu sebentar." },
      { status: 429 }
    );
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
      gatewayStatus: true,
      gatewayExpiresAt: true,
      gatewayPaidAt: true,
      gatewaySummaryJson: true,
    },
  });

  if (!deposit) {
    return NextResponse.json(
      { error: "Tagihan deposit tidak ditemukan." },
      { status: 404 }
    );
  }

  const isAdmin =
    session.role === UserRole.ADMIN_MEMBER ||
    session.role === UserRole.DEVELOPER;
  if (deposit.userId !== session.userId && !isAdmin) {
    return NextResponse.json(
      { error: "Anda tidak memiliki izin memeriksa tagihan ini." },
      { status: 403 }
    );
  }

  if (
    deposit.status === DepositStatus.PENDING &&
    (deposit.paymentMethod === "QRIS_AUTO" || deposit.paymentMethod === "VA_AUTO")
  ) {
    if (
      deposit.gatewayExpiresAt &&
      deposit.gatewayExpiresAt.getTime() < Date.now()
    ) {
      await prisma.deposit.update({
        where: { id: deposit.id },
        data: {
          gatewayStatus: "EXPIRED",
          status: DepositStatus.REJECTED,
          rejectReason: "Tagihan pembayaran otomatis kedaluwarsa. Silakan buat tagihan baru.",
        },
      });
      return NextResponse.json({
        status: "REJECTED",
        gatewayStatus: "EXPIRED",
      });
    }

    try {
      const gw = await queryGatewayDepositStatus({
        provider: deposit.provider,
        paymentMethod: deposit.paymentMethod,
        externalId: deposit.externalId,
        gatewaySummaryJson: deposit.gatewaySummaryJson,
      });
      if (
        gw.status === "PAID" &&
        (!gw.paidAmount || gw.paidAmount === deposit.totalAmount)
      ) {
        await approveDepositAndPlaceSlot(deposit.id, null, {
          idempotent: true,
          gatewayPaidAt: new Date(),
        });
        return NextResponse.json({
          status: "APPROVED",
          gatewayStatus: "PAID",
        });
      }
      if (gw.status === "EXPIRED") {
        await prisma.deposit.update({
          where: { id: deposit.id },
          data: {
            gatewayStatus: "EXPIRED",
            status: DepositStatus.REJECTED,
            rejectReason: "Tagihan pembayaran otomatis kedaluwarsa.",
          },
        });
        return NextResponse.json({
          status: "REJECTED",
          gatewayStatus: "EXPIRED",
        });
      }
    } catch {
      // Abaikan error jaringan gateway sementara; kembalikan status DB terbaru
    }
  }

  return NextResponse.json({
    status: deposit.status,
    gatewayStatus: deposit.gatewayStatus,
    gatewayPaidAt: deposit.gatewayPaidAt,
  });
}
