import { NextResponse } from "next/server";
import { DepositStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import {
  getExpectedWebhookToken,
  verifyWebhookTokenConstantTime,
} from "@/lib/payment-gateway";
import { approveDepositAndPlaceSlot } from "@/lib/matrix-engine";
import {
  finalizeGatewayWithdrawalFailure,
  finalizeGatewayWithdrawalSuccess,
} from "@/lib/wallet-service";
import { recordAuditLog } from "@/lib/audit";
import {
  getOrCreateRequestId,
  logStructured,
  sendOpsAlert,
} from "@/lib/logger";

/**
 * Webhook Xendit (QRIS, Virtual Account, & Disbursement) + dukungan mock lokal.
 * Sumber kebenaran server-side: verifikasi token constant-time, kecocokan externalId,
 * nominal persis, mata uang IDR, dan eksekusi idempoten.
 */
export async function POST(request: Request) {
  const requestId = getOrCreateRequestId(request);
  const ip = getClientIp(request.headers);
  const rl = checkRateLimit(`webhook-xendit:${ip}`, 120, 60_000);
  if (!rl.allowed) {
    logStructured({
      level: "warn",
      event: "WEBHOOK_XENDIT_RATE_LIMITED",
      requestId,
      route: "/api/webhooks/xendit",
      msg: "Rate limit webhook terlampaui.",
    });
    return NextResponse.json(
      { error: "Terlalu banyak permintaan webhook." },
      { status: 429, headers: { "x-request-id": requestId } }
    );
  }

  const receivedToken = request.headers.get("x-callback-token");
  const expectedToken = getExpectedWebhookToken();
  if (!verifyWebhookTokenConstantTime(receivedToken, expectedToken)) {
    logStructured({
      level: "warn",
      event: "WEBHOOK_XENDIT_UNAUTHORIZED",
      requestId,
      route: "/api/webhooks/xendit",
      msg: "Webhook Xendit ditolak karena token tidak valid atau belum dikonfigurasi.",
      meta: { hasHeaderToken: Boolean(receivedToken) },
    });
    sendOpsAlert({
      event: "WEBHOOK_XENDIT_UNAUTHORIZED",
      requestId,
      route: "/api/webhooks/xendit",
      msg: "Percobaan webhook Xendit dengan token tidak valid (401).",
    });
    return NextResponse.json(
      { error: "Token webhook tidak valid." },
      { status: 401, headers: { "x-request-id": requestId } }
    );
  }

  let payload: Record<string, unknown>;
  try {
    payload = (await request.json()) as Record<string, unknown>;
  } catch {
    logStructured({
      level: "warn",
      event: "WEBHOOK_XENDIT_BAD_JSON",
      requestId,
      route: "/api/webhooks/xendit",
      msg: "Payload JSON webhook Xendit tidak valid.",
    });
    return NextResponse.json(
      { error: "Payload webhook tidak valid." },
      { status: 400, headers: { "x-request-id": requestId } }
    );
  }

  const dataObj =
    payload.data && typeof payload.data === "object"
      ? (payload.data as Record<string, unknown>)
      : payload;

  const externalId = String(
    dataObj.external_id ||
      dataObj.reference_id ||
      payload.external_id ||
      payload.reference_id ||
      ""
  ).trim();
  const statusRaw = String(
    dataObj.status || payload.status || payload.event || ""
  )
    .trim()
    .toUpperCase();
  const amountRaw = Number(
    dataObj.amount ?? payload.amount ?? dataObj.paid_amount ?? 0
  );
  const currencyRaw = String(
    dataObj.currency || payload.currency || "IDR"
  ).toUpperCase();

  if (!externalId) {
    return NextResponse.json(
      { error: "external_id wajib ada pada webhook." },
      { status: 400 }
    );
  }

  // 1. Cek apakah externalId milik Deposit
  const deposit = await prisma.deposit.findUnique({
    where: { externalId },
    select: {
      id: true,
      userId: true,
      totalAmount: true,
      status: true,
      gatewayExpiresAt: true,
    },
  });

  if (deposit) {
    if (currencyRaw !== "IDR") {
      return NextResponse.json(
        { error: "Mata uang tidak sesuai (wajib IDR)." },
        { status: 400 }
      );
    }

    const isPaidStatus =
      statusRaw === "PAID" ||
      statusRaw === "COMPLETED" ||
      statusRaw === "SUCCEEDED" ||
      statusRaw === "QR_CODE.PAID";

    if (!isPaidStatus) {
      return NextResponse.json({ ok: true, ignored: true, status: statusRaw });
    }

    if (deposit.status === DepositStatus.APPROVED) {
      return NextResponse.json({ ok: true, alreadyProcessed: true });
    }

    if (
      deposit.gatewayExpiresAt &&
      deposit.gatewayExpiresAt.getTime() < Date.now()
    ) {
      await recordAuditLog({
        actorId: deposit.userId,
        action: "GATEWAY_DEPOSIT_WEBHOOK_FAILED",
        targetUserId: deposit.userId,
        ipAddress: ip,
        metadata: { depositId: deposit.id, reason: "Tagihan sudah kedaluwarsa" },
      });
      return NextResponse.json(
        { error: "Tagihan sudah kedaluwarsa." },
        { status: 400 }
      );
    }

    if (amountRaw !== deposit.totalAmount) {
      await recordAuditLog({
        actorId: deposit.userId,
        action: "GATEWAY_DEPOSIT_WEBHOOK_FAILED",
        targetUserId: deposit.userId,
        ipAddress: ip,
        metadata: {
          depositId: deposit.id,
          reason: "Nominal tidak cocok",
          expected: deposit.totalAmount,
          received: amountRaw,
        },
      });
      return NextResponse.json(
        { error: "Nominal pembayaran tidak cocok dengan tagihan." },
        { status: 400 }
      );
    }

    const result = await approveDepositAndPlaceSlot(deposit.id, null, {
      idempotent: true,
      gatewayPaidAt: new Date(),
      gatewaySummary: {
        externalId,
        status: statusRaw,
        amount: amountRaw,
      },
    });

    await recordAuditLog({
      actorId: deposit.userId,
      action: "GATEWAY_DEPOSIT_WEBHOOK_PAID",
      targetUserId: deposit.userId,
      ipAddress: ip,
      metadata: {
        depositId: deposit.id,
        externalId,
        alreadyProcessed: Boolean("alreadyProcessed" in result && result.alreadyProcessed),
      },
    });

    return NextResponse.json({ ok: true, kind: "DEPOSIT", ...result });
  }

  // 2. Cek apakah externalId milik Withdrawal (Disbursement)
  const withdrawal = await prisma.withdrawal.findUnique({
    where: { externalId },
    select: { id: true, userId: true, netAmount: true, status: true },
  });

  if (withdrawal) {
    if (statusRaw === "COMPLETED" || statusRaw === "SUCCEEDED") {
      const res = await finalizeGatewayWithdrawalSuccess(externalId, {
        externalId,
        status: statusRaw,
      });
      if (!res.alreadyProcessed) {
        await recordAuditLog({
          actorId: withdrawal.userId,
          action: "GATEWAY_WD_COMPLETED",
          targetUserId: withdrawal.userId,
          ipAddress: ip,
          metadata: { withdrawalId: withdrawal.id, externalId },
        });
      }
      return NextResponse.json({ ok: true, kind: "WITHDRAWAL", ...res });
    }

    if (statusRaw === "FAILED" || statusRaw === "CANCELLED") {
      const failReason = String(
        dataObj.failure_code ||
          payload.failure_code ||
          "Pengiriman dana melalui payment gateway gagal."
      );
      const res = await finalizeGatewayWithdrawalFailure(
        externalId,
        `Disbursement gateway gagal (${failReason}). Saldo telah dikembalikan utuh.`,
        { externalId, status: statusRaw, failureCode: failReason }
      );
      if (!res.alreadyProcessed) {
        await recordAuditLog({
          actorId: withdrawal.userId,
          action: "GATEWAY_WD_FAILED_REFUNDED",
          targetUserId: withdrawal.userId,
          ipAddress: ip,
          metadata: { withdrawalId: withdrawal.id, externalId, failReason },
        });
      }
      return NextResponse.json({ ok: true, kind: "WITHDRAWAL", ...res });
    }

    return NextResponse.json({ ok: true, ignored: true, status: statusRaw });
  }

  return NextResponse.json(
    { ok: true, ignored: true, reason: "Transaksi tidak ditemukan" },
    { status: 200 }
  );
}
