import crypto from "node:crypto";
import type {
  CreateDisbursementParams,
  CreateDisbursementResult,
  CreateQrisChargeParams,
  CreateQrisChargeResult,
  CreateVirtualAccountParams,
  CreateVirtualAccountResult,
  GatewayInternalDepositStatus,
  GatewayInternalDisbursementStatus,
  PaymentGatewayAdapter,
  QueryDepositStatusParams,
  QueryDepositStatusResult,
  ValidateBankAccountParams,
  ValidateBankAccountResult,
} from "./payment-gateway-types";

/**
 * Kerangka Adapter ATC Esoftdream via SIP Payment (Sandbox/Production).
 *
 * CATATAN PENTING:
 * - Dokumentasi API ATC, credential API, metode aktif, fee perantara SIP,
 *   signature webhook, dan endpoint disbursement belum tersedia karena OTP
 *   sandbox belum pulih.
 * - Adapter ini bersifat fail-closed: tidak mengarang endpoint HTTP dan tidak
 *   pernah membuat instruksi/transaksi palsu sebelum kredensial & ATC_ENDPOINTS_READY=true
 *   dikonfigurasi.
 */

export interface AtcEnvConfig {
  env: "sandbox" | "production";
  baseUrl: string;
  merchantId: string;
  clientId: string;
  clientSecret: string;
  apiKey: string;
  webhookSecret: string;
  callbackUrl: string;
  endpointsReady: boolean;
}

export function getAtcEnvConfig(): AtcEnvConfig {
  const rawEnv = (process.env.ATC_ENV || "sandbox").trim().toLowerCase();
  return {
    env: rawEnv === "production" ? "production" : "sandbox",
    baseUrl: (
      process.env.ATC_BASE_URL || "https://atcsandbox-api.esoftdream.net"
    )
      .trim()
      .replace(/\/+$/, ""),
    merchantId: (process.env.ATC_MERCHANT_ID || "").trim(),
    clientId: (process.env.ATC_CLIENT_ID || "").trim(),
    clientSecret: (process.env.ATC_CLIENT_SECRET || "").trim(),
    apiKey: (process.env.ATC_API_KEY || "").trim(),
    webhookSecret: (process.env.ATC_WEBHOOK_SECRET || "").trim(),
    callbackUrl: (process.env.ATC_CALLBACK_URL || "").trim(),
    endpointsReady: process.env.ATC_ENDPOINTS_READY === "true",
  };
}

export function getAtcReadiness(): { ready: boolean; reason?: string } {
  const cfg = getAtcEnvConfig();
  if (!cfg.endpointsReady) {
    return {
      ready: false,
      reason:
        "Adapter ATC via SIP Payment belum aktif (menunggu dokumentasi API resmi & OTP sandbox).",
    };
  }
  const missing: string[] = [];
  if (!cfg.baseUrl) missing.push("ATC_BASE_URL");
  if (!cfg.merchantId) missing.push("ATC_MERCHANT_ID");
  if (!cfg.clientId) missing.push("ATC_CLIENT_ID");
  if (!cfg.clientSecret) missing.push("ATC_CLIENT_SECRET");
  if (!cfg.apiKey) missing.push("ATC_API_KEY");
  if (!cfg.webhookSecret) missing.push("ATC_WEBHOOK_SECRET");

  if (missing.length > 0) {
    return {
      ready: false,
      reason: `Konfigurasi server ATC belum lengkap (${missing.length} variabel belum diisi).`,
    };
  }

  return { ready: true };
}

export function mapAtcDepositStatus(
  rawStatus: unknown
): GatewayInternalDepositStatus {
  const s = String(rawStatus ?? "")
    .trim()
    .toUpperCase();
  if (s === "PAID" || s === "SETTLED" || s === "SUCCESS" || s === "COMPLETED") {
    return "PAID";
  }
  if (s === "EXPIRED" || s === "TIMEOUT") {
    return "EXPIRED";
  }
  if (s === "FAILED" || s === "CANCELLED" || s === "VOID" || s === "REJECTED") {
    return "FAILED";
  }
  // Status tidak dikenal wajib tetap PENDING (tidak pernah mengaktifkan deposit secara tidak sengaja)
  return "PENDING";
}

export function mapAtcDisbursementStatus(
  rawStatus: unknown
): GatewayInternalDisbursementStatus {
  const s = String(rawStatus ?? "")
    .trim()
    .toUpperCase();
  if (s === "COMPLETED" || s === "SUCCESS" || s === "SETTLED") {
    return "COMPLETED";
  }
  if (s === "FAILED" || s === "REJECTED" || s === "CANCELLED" || s === "REVERSED") {
    return "FAILED";
  }
  // Status tidak dikenal wajib tetap PROCESSING (tidak pernah menyelesaikan WD secara tidak sengaja)
  return "PROCESSING";
}

export function verifyAtcWebhookSignature(params: {
  headers: Headers;
  rawBody: string;
}): boolean {
  const readiness = getAtcReadiness();
  if (!readiness.ready) {
    return false;
  }
  const cfg = getAtcEnvConfig();
  if (!cfg.webhookSecret || !params.rawBody) {
    return false;
  }

  // Placeholder fail-closed: sesuaikan nama header & format HMAC persis dengan dokumentasi ATC saat tersedia.
  const sigHeader =
    params.headers.get("x-atc-signature") ||
    params.headers.get("x-signature") ||
    "";
  const provided = sigHeader.trim();
  if (!provided) return false;

  const expectedHex = crypto
    .createHmac("sha256", cfg.webhookSecret)
    .update(params.rawBody, "utf8")
    .digest("hex");

  const bufA = Buffer.from(provided, "utf8");
  const bufB = Buffer.from(expectedHex, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export const atcGatewayAdapter: PaymentGatewayAdapter = {
  providerName: "atc",

  getReadiness: getAtcReadiness,

  async createQrisCharge(
    _params: CreateQrisChargeParams
  ): Promise<CreateQrisChargeResult> {
    const readiness = getAtcReadiness();
    throw new Error(
      readiness.reason ||
        "Pembuatan tagihan QRIS melalui ATC via SIP belum diimplementasikan (menunggu dokumentasi API)."
    );
  },

  async createVirtualAccount(
    _params: CreateVirtualAccountParams
  ): Promise<CreateVirtualAccountResult> {
    const readiness = getAtcReadiness();
    throw new Error(
      readiness.reason ||
        "Pembuatan Virtual Account melalui ATC via SIP belum diimplementasikan (menunggu dokumentasi API)."
    );
  },

  async queryDepositStatus(
    _params: QueryDepositStatusParams
  ): Promise<QueryDepositStatusResult> {
    return { status: "PENDING" };
  },

  async cancelDepositInstruction(
    _externalId: string
  ): Promise<{ ok: boolean; supported: boolean; reason?: string }> {
    return {
      ok: false,
      supported: false,
      reason: "Pembatalan instruksi ATC menunggu dokumentasi endpoint resmi.",
    };
  },

  async createDisbursement(
    _params: CreateDisbursementParams
  ): Promise<CreateDisbursementResult> {
    const readiness = getAtcReadiness();
    return {
      ok: false,
      error:
        readiness.reason ||
        "Disbursement otomatis ATC via SIP belum diimplementasikan (menunggu dokumentasi API).",
    };
  },

  async queryDisbursementStatus(
    _externalId: string
  ): Promise<{ status: GatewayInternalDisbursementStatus }> {
    return { status: "PROCESSING" };
  },

  async validateBankAccount(
    _params: ValidateBankAccountParams
  ): Promise<ValidateBankAccountResult> {
    return {
      supported: false,
      reason: "Validasi rekening otomatis ATC menunggu dokumentasi API.",
    };
  },

  verifyWebhook: verifyAtcWebhookSignature,
  mapDepositStatus: mapAtcDepositStatus,
  mapDisbursementStatus: mapAtcDisbursementStatus,
};
