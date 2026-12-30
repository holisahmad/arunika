import { NextResponse } from "next/server";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import {
  atcGatewayAdapter,
  getAtcReadiness,
} from "@/lib/payment-gateway-atc";
import {
  getOrCreateRequestId,
  logStructured,
  sendOpsAlert,
} from "@/lib/logger";

/**
 * Webhook ATC Esoftdream via SIP Payment.
 * Fail-closed: menolak seluruh callback apabila dokumentasi signature / secret
 * ATC belum dikonfigurasi atau verifikasi signature gagal.
 */
export async function POST(request: Request) {
  const requestId = getOrCreateRequestId(request);
  const ip = getClientIp(request.headers);
  const rl = checkRateLimit(`webhook-atc:${ip}`, 120, 60_000);
  if (!rl.allowed) {
    logStructured({
      level: "warn",
      event: "WEBHOOK_ATC_RATE_LIMITED",
      requestId,
      route: "/api/webhooks/atc",
      msg: "Rate limit webhook ATC terlampaui.",
    });
    return NextResponse.json(
      { error: "Terlalu banyak permintaan webhook." },
      { status: 429, headers: { "x-request-id": requestId } }
    );
  }

  const readiness = getAtcReadiness();
  if (!readiness.ready) {
    logStructured({
      level: "warn",
      event: "WEBHOOK_ATC_NOT_READY",
      requestId,
      route: "/api/webhooks/atc",
      msg: "Webhook ATC ditolak karena adapter belum siap/belum dikonfigurasi.",
    });
    return NextResponse.json(
      { error: "Integrasi webhook ATC belum aktif." },
      { status: 503, headers: { "x-request-id": requestId } }
    );
  }

  const rawBody = await request.text();
  if (!atcGatewayAdapter.verifyWebhook({ headers: request.headers, rawBody })) {
    logStructured({
      level: "warn",
      event: "WEBHOOK_ATC_UNAUTHORIZED",
      requestId,
      route: "/api/webhooks/atc",
      msg: "Webhook ATC ditolak karena signature tidak valid.",
    });
    sendOpsAlert({
      event: "WEBHOOK_ATC_UNAUTHORIZED",
      requestId,
      route: "/api/webhooks/atc",
      msg: "Percobaan webhook ATC dengan signature tidak valid (401).",
    });
    return NextResponse.json(
      { error: "Signature webhook ATC tidak valid." },
      { status: 401, headers: { "x-request-id": requestId } }
    );
  }

  // Sampai dokumentasi payload resmi ATC diterima, endpoint tidak memproses mutasi saldo otomatis.
  return NextResponse.json(
    {
      error:
        "Pemrosesan payload webhook ATC menunggu spesifikasi resmi dokumentasi API ATC.",
    },
    { status: 501, headers: { "x-request-id": requestId } }
  );
}
