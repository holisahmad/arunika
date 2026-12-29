import { UserRole } from "@prisma/client";

export function maskWaNumber(wa: string | null | undefined): string {
  const clean = (wa || "").replace(/[^0-9]/g, "");
  if (clean.length <= 5) return clean || "—";
  return `${clean.slice(0, 4)}••••${clean.slice(-3)}`;
}

export function validateSettingUpdate(
  key: string,
  value: string
): { ok: true; normalized: string } | { ok: false; error: string } {
  const trimmed = value.trim();
  if (
    key === "FREEZE_ALL" ||
    key === "FREEZE_REGISTER" ||
    key === "FREEZE_DEPOSIT" ||
    key === "FREEZE_WD"
  ) {
    if (trimmed !== "true" && trimmed !== "false") {
      return {
        ok: false,
        error: "Nilai status pembekuan harus aktif atau nonaktif.",
      };
    }
    return { ok: true, normalized: trimmed };
  }

  if (key === "WD_FEE_PERCENT") {
    const num = Number(trimmed);
    if (!Number.isInteger(num) || num < 0 || num > 50) {
      return { ok: false, error: "Persentase biaya WD harus bilangan bulat 0–50." };
    }
    return { ok: true, normalized: String(num) };
  }

  if (
    key === "WD_COMPANY_SHARE_PERCENT" ||
    key === "WD_DEVELOPER_SHARE_PERCENT"
  ) {
    const num = Number(trimmed);
    if (!Number.isInteger(num) || num < 0 || num > 100) {
      return { ok: false, error: "Persentase pembagian biaya WD harus 0–100." };
    }
    return { ok: true, normalized: String(num) };
  }

  if (key === "APP_NAME") {
    if (trimmed.length < 2 || trimmed.length > 40) {
      return { ok: false, error: "Nama aplikasi wajib 2–40 karakter." };
    }
    return { ok: true, normalized: trimmed };
  }

  if (key === "DEPOSIT_BANK_FEE" || key === "WD_BANK_FEE") {
    const num = Number(trimmed);
    if (!Number.isInteger(num) || num < 0 || num > 50_000) {
      return {
        ok: false,
        error: "Biaya bank harus bilangan bulat antara Rp0 sampai Rp50.000.",
      };
    }
    return { ok: true, normalized: String(num) };
  }

  if (
    key === "GATEWAY_QRIS_ENABLED" ||
    key === "GATEWAY_VA_ENABLED" ||
    key === "GATEWAY_DISBURSEMENT_ENABLED"
  ) {
    if (trimmed !== "true" && trimmed !== "false") {
      return {
        ok: false,
        error: "Status metode gateway harus aktif atau nonaktif.",
      };
    }
    return { ok: true, normalized: trimmed };
  }

  if (key === "GATEWAY_VA_BANKS") {
    const banks = trimmed
      .split(",")
      .map((b) => b.trim().toUpperCase())
      .filter((b) => /^[A-Z0-9_]{2,20}$/.test(b));
    if (banks.length === 0) {
      return {
        ok: false,
        error: "Daftar bank VA harus berisi minimal satu kode bank valid (mis. BCA,BNI,BRI,MANDIRI,PERMATA).",
      };
    }
    return { ok: true, normalized: [...new Set(banks)].join(",") };
  }

  return { ok: false, error: "Kunci pengaturan tidak dikenali." };
}

export function canTargetMemberControl(
  targetRole: UserRole | string,
  targetId: string,
  actorId: string
): { ok: true } | { ok: false; error: string } {
  if (targetId === actorId) {
    return { ok: false, error: "Tidak dapat mengubah status akun Anda sendiri." };
  }
  if (
    targetRole !== UserRole.MEMBER &&
    targetRole !== UserRole.CONSULTANT
  ) {
    return {
      ok: false,
      error: "Kontrol hanya berlaku untuk akun Member atau Konsultan.",
    };
  }
  return { ok: true };
}

export function canImpersonateTarget(
  targetRole: UserRole | string,
  targetId: string,
  actorId: string,
  isSuspended: boolean
): { ok: true } | { ok: false; error: string } {
  if (targetId === actorId) {
    return {
      ok: false,
      error: "Tidak dapat masuk ke akun sendiri melalui mode layanan admin.",
    };
  }
  if (isSuspended) {
    return {
      ok: false,
      error:
        "Akun yang sedang ditangguhkan tidak dapat diakses melalui mode layanan admin.",
    };
  }
  if (
    targetRole !== UserRole.MEMBER &&
    targetRole !== UserRole.CONSULTANT
  ) {
    return {
      ok: false,
      error:
        "Mode layanan admin hanya diizinkan untuk akun Member atau Konsultan.",
    };
  }
  return { ok: true };
}

export function computeComplementaryWdShare(
  changedKey: "WD_COMPANY_SHARE_PERCENT" | "WD_DEVELOPER_SHARE_PERCENT",
  value: number
): { companyPct: number; developerPct: number } {
  const clamped = Math.max(0, Math.min(100, Math.round(value)));
  if (changedKey === "WD_COMPANY_SHARE_PERCENT") {
    return { companyPct: clamped, developerPct: 100 - clamped };
  }
  return { companyPct: 100 - clamped, developerPct: clamped };
}

const ADMIN_VISIBLE_SETTING_KEYS = new Set([
  "FREEZE_ALL",
  "FREEZE_REGISTER",
  "FREEZE_DEPOSIT",
  "FREEZE_WD",
  "COMPANY_BANK_NAME",
  "COMPANY_BANK_HOLDER",
  "COMPANY_QRIS_MERCHANT",
  "COMPANY_PAYMENT_LOCKED",
]);

export function sanitizeSettingsForRole<T extends { key: string }>(
  role: UserRole | string,
  settings: T[]
): T[] {
  if (role === UserRole.DEVELOPER) return settings;
  if (role === UserRole.ADMIN_MEMBER) {
    return settings.filter((s) => ADMIN_VISIBLE_SETTING_KEYS.has(s.key));
  }
  return [];
}
