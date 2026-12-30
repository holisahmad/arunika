import { BRAND_CONFIG } from "@/config/brand";

export const TEMP_PASSWORD_TTL_HOURS = 24;
export const BANK_UNLOCK_COOLDOWN_HOURS = 24;

export const RESET_PASSWORD_SOURCES = [
  "WA_ADMIN",
  "LEADER",
  "IN_PERSON",
] as const;

export type ResetPasswordSource = (typeof RESET_PASSWORD_SOURCES)[number];

export function formatResetSourceLabel(source: string): string {
  switch (source) {
    case "WA_ADMIN":
      return "WhatsApp Admin";
    case "LEADER":
      return "Melalui Leader / Pengajak";
    case "IN_PERSON":
      return "Tatap Muka";
    default:
      return "Bantuan Admin";
  }
}

export function isTempPasswordExpired(
  mustChangePassword: boolean,
  tempPasswordExpiresAt: Date | string | null | undefined,
  now = new Date()
): boolean {
  if (!mustChangePassword) return false;
  if (!tempPasswordExpiresAt) return false;
  const exp =
    tempPasswordExpiresAt instanceof Date
      ? tempPasswordExpiresAt
      : new Date(tempPasswordExpiresAt);
  if (Number.isNaN(exp.getTime())) return true;
  return exp.getTime() <= now.getTime();
}

export function isBankCooldownActive(
  wdCooldownUntil: Date | string | null | undefined,
  now = new Date()
): boolean {
  if (!wdCooldownUntil) return false;
  const until =
    wdCooldownUntil instanceof Date
      ? wdCooldownUntil
      : new Date(wdCooldownUntil);
  if (Number.isNaN(until.getTime())) return false;
  return until.getTime() > now.getTime();
}

export function formatCooldownEndId(
  wdCooldownUntil: Date | string | null | undefined
): string {
  if (!wdCooldownUntil) return "";
  const until =
    wdCooldownUntil instanceof Date
      ? wdCooldownUntil
      : new Date(wdCooldownUntil);
  if (Number.isNaN(until.getTime())) return "";
  return until.toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function buildResetPasswordWaUrl(
  waNumber: string,
  params: {
    username: string;
    tempPassword: string;
    expiresAt: Date | string;
  }
): string {
  const cleanWa = waNumber.replace(/[^0-9]/g, "");
  const expStr = formatCooldownEndId(params.expiresAt);
  const message = [
    `Halo, berikut akses sementara akun ${BRAND_CONFIG.name} Anda:`,
    `Username: ${params.username}`,
    `Password sementara: ${params.tempPassword}`,
    `Berlaku hingga: ${expStr} (maksimal 24 jam).`,
    "",
    "Setelah login, Anda wajib langsung membuat password baru pilihan Anda sendiri.",
    "PENTING: Jangan membagikan password ini kepada siapa pun, termasuk pihak yang mengaku sebagai Admin.",
  ].join("\n");

  return `https://wa.me/${cleanWa}?text=${encodeURIComponent(message)}`;
}
