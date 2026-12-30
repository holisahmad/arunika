import crypto from "node:crypto";
import { prisma } from "./prisma";
import { MATRIX_CONSTANTS } from "./matrix-math";
import {
  atcGatewayAdapter,
  getAtcReadiness,
} from "./payment-gateway-atc";
import type {
  GatewayMode,
  GatewayProviderName,
  GatewayRuntimeConfig,
} from "./payment-gateway-types";

export type {
  GatewayMode,
  GatewayProviderName,
  GatewayRuntimeConfig,
  PaymentGatewayAdapter,
} from "./payment-gateway-types";

const DEFAULT_VA_BANKS = ["BCA", "BNI", "BRI", "MANDIRI", "PERMATA"];

const XENDIT_BANK_CODE_MAP: Record<string, string> = {
  BCA: "BCA",
  BRI: "BRI",
  BNI: "BNI",
  MANDIRI: "MANDIRI",
  PERMATA: "PERMATA",
  CIMB: "CIMB",
  BSI: "BSI",
  DANAMON: "DANAMON",
  BTN: "BTN",
  OVO: "OVO",
  DANA: "DANA",
  GOPAY: "GOPAY",
  SHOPEEPAY: "SHOPEEPAY",
  LINKAJA: "LINKAJA",
};

export function mapToGatewayBankCode(bankName: string): string {
  const upper = bankName.trim().toUpperCase();
  for (const [key, code] of Object.entries(XENDIT_BANK_CODE_MAP)) {
    if (upper.includes(key)) return code;
  }
  return upper.replace(/[^A-Z0-9_]/g, "").slice(0, 20) || "BCA";
}

export function resolveSelectedGatewayProvider(): GatewayProviderName | null {
  const raw = (process.env.PAYMENT_GATEWAY_PROVIDER || "").trim().toLowerCase();
  if (raw === "atc" || raw === "xendit" || raw === "mock") {
    return raw;
  }
  return null;
}

export function isMockGatewayAllowed(): boolean {
  const selected = resolveSelectedGatewayProvider();
  if (selected === "atc") return false;
  if (selected === "mock") {
    if (process.env.NODE_ENV !== "production") return true;
    return process.env.PAYMENT_GATEWAY_ALLOW_MOCK === "true";
  }
  const mode = (process.env.PAYMENT_GATEWAY_MODE || "sandbox").toLowerCase();
  if (process.env.NODE_ENV !== "production") {
    return mode === "mock" || !process.env.XENDIT_SECRET_KEY;
  }
  return process.env.PAYMENT_GATEWAY_ALLOW_MOCK === "true" && mode === "mock";
}

export function verifyWebhookTokenConstantTime(
  receivedToken: string | null | undefined,
  expectedToken: string | null | undefined
): boolean {
  const a = (receivedToken || "").trim();
  const b = (expectedToken || "").trim();
  if (!a || !b) return false;
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function getExpectedWebhookToken(): string {
  const envToken = (process.env.XENDIT_WEBHOOK_TOKEN || "").trim();
  if (envToken) return envToken;
  if (isMockGatewayAllowed()) return "arunika-mock-webhook-token";
  return "";
}

export async function getGatewayRuntimeConfig(): Promise<GatewayRuntimeConfig> {
  const settingKeys = [
    "DEPOSIT_BANK_FEE",
    "WD_BANK_FEE",
    "GATEWAY_QRIS_ENABLED",
    "GATEWAY_VA_ENABLED",
    "GATEWAY_DISBURSEMENT_ENABLED",
    "GATEWAY_VA_BANKS",
  ];

  const rows = await prisma.systemSetting.findMany({
    where: { key: { in: settingKeys } },
    select: { key: true, value: true },
  });
  const map = new Map(rows.map((r) => [r.key, r.value]));

  const parseFee = (key: string, fallback: number) => {
    const raw = map.get(key);
    if (raw === undefined) return fallback;
    const n = Number(raw);
    return Number.isInteger(n) && n >= 0 ? n : fallback;
  };

  const depositBankFee = parseFee(
    "DEPOSIT_BANK_FEE",
    MATRIX_CONSTANTS.DEFAULT_DEPOSIT_BANK_FEE
  );
  const wdBankFee = parseFee(
    "WD_BANK_FEE",
    MATRIX_CONSTANTS.DEFAULT_WD_BANK_FEE
  );

  const selectedProvider = resolveSelectedGatewayProvider();
  const rawMode = (process.env.PAYMENT_GATEWAY_MODE || "sandbox").toLowerCase();

  const envQris = process.env.XENDIT_QRIS_ENABLED !== "false";
  const envDisb = process.env.XENDIT_DISBURSEMENT_ENABLED !== "false";
  const envBanks = (process.env.XENDIT_VA_BANKS || DEFAULT_VA_BANKS.join(","))
    .split(",")
    .map((b) => b.trim().toUpperCase())
    .filter(Boolean);

  const dbQris = map.get("GATEWAY_QRIS_ENABLED");
  const dbVa = map.get("GATEWAY_VA_ENABLED");
  const dbDisb = map.get("GATEWAY_DISBURSEMENT_ENABLED");
  const dbBanks = map.get("GATEWAY_VA_BANKS");

  const vaBanks = dbBanks
    ? dbBanks
        .split(",")
        .map((b) => b.trim().toUpperCase())
        .filter(Boolean)
    : envBanks.length > 0
    ? envBanks
    : DEFAULT_VA_BANKS;

  if (selectedProvider === "atc") {
    const atcReady = getAtcReadiness();
    const atcMode: GatewayMode =
      (process.env.ATC_ENV || rawMode).toLowerCase() === "production"
        ? "production"
        : "sandbox";
    const isConfigured = atcReady.ready;
    return {
      provider: "atc",
      mode: atcMode,
      isConfigured,
      isMockMode: false,
      qrisEnabled: isConfigured && dbQris !== "false",
      vaEnabled: isConfigured && vaBanks.length > 0 && dbVa !== "false",
      disbursementEnabled: isConfigured && dbDisb !== "false",
      vaBanks,
      depositBankFee,
      wdBankFee,
      statusReason: atcReady.reason,
    };
  }

  const secretKey = (process.env.XENDIT_SECRET_KEY || "").trim();
  const mockAllowed = isMockGatewayAllowed();
  const isConfigured = Boolean(secretKey) || mockAllowed;
  const mode: GatewayMode =
    selectedProvider === "mock" && mockAllowed
      ? "mock"
      : mockAllowed && !secretKey
      ? "mock"
      : rawMode === "production"
      ? "production"
      : rawMode === "mock" && mockAllowed
      ? "mock"
      : "sandbox";

  return {
    provider: mode === "mock" ? "mock" : "xendit",
    mode,
    isConfigured,
    isMockMode: mode === "mock",
    qrisEnabled: isConfigured && envQris && dbQris !== "false",
    vaEnabled: isConfigured && vaBanks.length > 0 && dbVa !== "false",
    disbursementEnabled: isConfigured && envDisb && dbDisb !== "false",
    vaBanks,
    depositBankFee,
    wdBankFee,
  };
}

function xenditAuthHeader(): string {
  const key = (process.env.XENDIT_SECRET_KEY || "").trim();
  if (!key) {
    throw new Error("Kunci Xendit belum dikonfigurasi di server.");
  }
  return `Basic ${Buffer.from(`${key}:`).toString("base64")}`;
}

export async function createGatewayQrisCharge(params: {
  externalId: string;
  amount: number;
  expiresAt: Date;
}): Promise<{
  provider: GatewayProviderName;
  qrString: string;
  summary: Record<string, unknown>;
}> {
  const cfg = await getGatewayRuntimeConfig();
  if (!cfg.qrisEnabled) {
    throw new Error(cfg.statusReason || "Pembayaran QRIS otomatis belum aktif di server.");
  }
  if (cfg.provider === "atc") {
    return atcGatewayAdapter.createQrisCharge(params);
  }

  if (cfg.isMockMode) {
    const qrString = `00020101021226610014ID.ARUNIKA.SIM01189360099900000000010215${params.externalId}520459995303360540${params.amount}5802ID5907ARUNIKA6007JAKARTA6304MOCK`;
    return {
      provider: "mock",
      qrString,
      summary: { mode: "mock", amount: params.amount, externalId: params.externalId },
    };
  }

  const res = await fetch("https://api.xendit.co/qr_codes", {
    method: "POST",
    headers: {
      Authorization: xenditAuthHeader(),
      "Content-Type": "application/json",
      "api-version": "2022-07-31",
    },
    body: JSON.stringify({
      reference_id: params.externalId,
      type: "DYNAMIC",
      currency: "IDR",
      amount: params.amount,
      expires_at: params.expiresAt.toISOString(),
    }),
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok || typeof data.qr_string !== "string") {
    throw new Error("Gagal membuat tagihan QRIS ke gateway. Coba lagi atau gunakan Transfer Manual.");
  }

  return {
    provider: "xendit",
    qrString: data.qr_string,
    summary: {
      id: data.id,
      status: data.status,
      amount: data.amount,
      reference_id: data.reference_id,
    },
  };
}

export async function createGatewayVirtualAccount(params: {
  externalId: string;
  bankCode: string;
  accountName: string;
  amount: number;
  expiresAt: Date;
}): Promise<{
  provider: GatewayProviderName;
  accountNumber: string;
  bankCode: string;
  summary: Record<string, unknown>;
}> {
  const cfg = await getGatewayRuntimeConfig();
  if (!cfg.vaEnabled) {
    throw new Error(cfg.statusReason || "Pembayaran Virtual Account otomatis belum aktif di server.");
  }
  if (cfg.provider === "atc") {
    return atcGatewayAdapter.createVirtualAccount(params);
  }

  const bankCode = params.bankCode.trim().toUpperCase();
  if (!cfg.vaBanks.includes(bankCode)) {
    throw new Error("Bank Virtual Account tidak tersedia.");
  }

  if (cfg.isMockMode) {
    const numSuffix = String(
      Math.abs(
        params.externalId
          .split("")
          .reduce((acc, ch) => (acc * 31 + ch.charCodeAt(0)) % 100_000_000, 7)
      )
    ).padStart(8, "0");
    const accountNumber = `8808${numSuffix}`;
    return {
      provider: "mock",
      accountNumber,
      bankCode,
      summary: { mode: "mock", bankCode, amount: params.amount, externalId: params.externalId },
    };
  }

  const res = await fetch("https://api.xendit.co/callback_virtual_accounts", {
    method: "POST",
    headers: {
      Authorization: xenditAuthHeader(),
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      external_id: params.externalId,
      bank_code: bankCode,
      name: params.accountName.slice(0, 50),
      expected_amount: params.amount,
      is_closed: true,
      is_single_use: true,
      expiration_date: params.expiresAt.toISOString(),
    }),
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok || typeof data.account_number !== "string") {
    throw new Error("Gagal membuat nomor Virtual Account ke gateway. Coba lagi atau gunakan Transfer Manual.");
  }

  return {
    provider: "xendit",
    accountNumber: data.account_number,
    bankCode,
    summary: {
      id: data.id,
      status: data.status,
      bank_code: data.bank_code,
      expected_amount: data.expected_amount,
      external_id: data.external_id,
    },
  };
}

export async function queryGatewayDepositStatus(params: {
  provider: string | null;
  paymentMethod: string;
  externalId: string | null;
  gatewaySummaryJson: string | null;
}): Promise<{ status: "PAID" | "EXPIRED" | "PENDING"; paidAmount?: number }> {
  if (!params.externalId || params.provider === "mock" || isMockGatewayAllowed()) {
    return { status: "PENDING" };
  }
  if (params.provider === "atc") {
    const r = await atcGatewayAdapter.queryDepositStatus(params);
    return {
      status: r.status === "FAILED" ? "EXPIRED" : r.status,
      paidAmount: r.paidAmount,
    };
  }

  let gatewayId = "";
  if (params.gatewaySummaryJson) {
    try {
      const parsed = JSON.parse(params.gatewaySummaryJson) as { id?: string };
      if (parsed.id) gatewayId = parsed.id;
    } catch {
      gatewayId = "";
    }
  }

  if (params.paymentMethod === "QRIS_AUTO" && gatewayId) {
    const res = await fetch(`https://api.xendit.co/qr_codes/${encodeURIComponent(gatewayId)}`, {
      headers: { Authorization: xenditAuthHeader(), "api-version": "2022-07-31" },
    });
    if (res.ok) {
      const data = (await res.json()) as { status?: string; amount?: number };
      if (data.status === "COMPLETED" || data.status === "PAID") {
        return { status: "PAID", paidAmount: Number(data.amount) || undefined };
      }
      if (data.status === "INACTIVE" || data.status === "EXPIRED") {
        return { status: "EXPIRED" };
      }
    }
  }

  if (params.paymentMethod === "VA_AUTO" && gatewayId) {
    const res = await fetch(
      `https://api.xendit.co/callback_virtual_accounts/${encodeURIComponent(gatewayId)}`,
      { headers: { Authorization: xenditAuthHeader() } }
    );
    if (res.ok) {
      const data = (await res.json()) as { status?: string; expected_amount?: number };
      if (data.status === "INACTIVE") {
        return { status: "PENDING" };
      }
    }
  }

  return { status: "PENDING" };
}

export async function createGatewayDisbursement(params: {
  externalId: string;
  bankName: string;
  accountNumber: string;
  accountHolderName: string;
  amount: number;
  description: string;
}): Promise<
  | { ok: true; provider: GatewayProviderName; summary: Record<string, unknown> }
  | { ok: false; error: string }
> {
  const cfg = await getGatewayRuntimeConfig();
  if (!cfg.disbursementEnabled) {
    return {
      ok: false,
      error: cfg.statusReason || "Disbursement otomatis gateway belum aktif.",
    };
  }
  if (cfg.provider === "atc") {
    return atcGatewayAdapter.createDisbursement(params);
  }

  const bankCode = mapToGatewayBankCode(params.bankName);
  if (cfg.isMockMode) {
    return {
      ok: true,
      provider: "mock",
      summary: {
        mode: "mock",
        status: "PROCESSING",
        bankCode,
        amount: params.amount,
        externalId: params.externalId,
      },
    };
  }

  try {
    const res = await fetch("https://api.xendit.co/disbursements", {
      method: "POST",
      headers: {
        Authorization: xenditAuthHeader(),
        "Content-Type": "application/json",
        "X-IDEMPOTENCY-KEY": params.externalId,
      },
      body: JSON.stringify({
        external_id: params.externalId,
        bank_code: bankCode,
        account_holder_name: params.accountHolderName,
        account_number: params.accountNumber,
        description: params.description.slice(0, 120),
        amount: params.amount,
      }),
    });
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) {
      return {
        ok: false,
        error: "Gateway menolak permintaan disbursement (periksa saldo gateway atau data rekening).",
      };
    }
    return {
      ok: true,
      provider: "xendit",
      summary: {
        id: data.id,
        status: data.status,
        bank_code: data.bank_code,
        amount: data.amount,
        external_id: data.external_id,
      },
    };
  } catch {
    return {
      ok: false,
      error: "Koneksi ke payment gateway gagal saat membuat disbursement.",
    };
  }
}
