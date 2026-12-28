/**
 * Pure helper functions for Auth, WA normalization, safe redirect,
 * Google ID token claim validation, role routing, and starter copy.
 */

export const CURRENT_TERMS_VERSION = "2026-12-01";

export function normalizeWhatsappId(raw: string): {
  valid: boolean;
  normalized: string;
  error?: string;
} {
  const digits = (raw || "").replace(/[^0-9]/g, "");
  if (!digits) {
    return {
      valid: false,
      normalized: "",
      error: "Nomor WhatsApp aktif wajib diisi.",
    };
  }

  let normalized = digits;
  if (normalized.startsWith("08")) {
    normalized = `62${normalized.slice(1)}`;
  } else if (normalized.startsWith("8")) {
    normalized = `62${normalized}`;
  } else if (normalized.startsWith("6208")) {
    normalized = `62${normalized.slice(3)}`;
  }

  // Indonesian mobile numbers: 628 + 7 to 12 digits => total 10 to 15 digits
  if (!/^628[0-9]{7,12}$/.test(normalized)) {
    return {
      valid: false,
      normalized,
      error:
        "Format nomor WhatsApp tidak valid. Gunakan nomor seluler Indonesia (contoh: 0812xxxx atau 62812xxxx).",
    };
  }

  return { valid: true, normalized };
}

export function formatWaMeNumber(raw: string | null | undefined, fallback: string): string {
  const check = normalizeWhatsappId(raw || "");
  if (check.valid) return check.normalized;
  const fallbackCheck = normalizeWhatsappId(fallback);
  if (fallbackCheck.valid) return fallbackCheck.normalized;
  return (fallback || "").replace(/[^0-9]/g, "");
}

export function sanitizeNextPath(nextParam: string | null | undefined): string | null {
  if (!nextParam) return null;
  const trimmed = nextParam.trim();
  if (!trimmed.startsWith("/")) return null;
  if (trimmed.startsWith("//") || trimmed.startsWith("/\\")) return null;
  if (/[\r\n\0]/.test(trimmed)) return null;
  if (trimmed.length > 200) return null;
  return trimmed;
}

export function getDefaultHomeForRole(role: string | null | undefined): string {
  if (
    role === "COMPANY_MAIN" ||
    role === "ADMIN_MEMBER" ||
    role === "CONSULTANT" ||
    role === "DEVELOPER"
  ) {
    return "/corporate";
  }
  return "/dashboard";
}

export interface GoogleTokenInfoClaims {
  sub?: string;
  email?: string;
  email_verified?: boolean | string;
  name?: string;
  aud?: string;
  iss?: string;
  exp?: string | number;
}

export function validateGoogleTokenClaims(
  claims: GoogleTokenInfoClaims,
  expectedClientId: string | undefined,
  nowSeconds = Math.floor(Date.now() / 1000)
): { ok: true; email: string; sub: string; name: string } | { ok: false; error: string } {
  if (!expectedClientId) {
    return { ok: false, error: "Login Google belum dikonfigurasi di server." };
  }
  if (!claims.aud || claims.aud !== expectedClientId) {
    return { ok: false, error: "Google Client ID tidak cocok." };
  }
  if (
    claims.iss !== "accounts.google.com" &&
    claims.iss !== "https://accounts.google.com"
  ) {
    return { ok: false, error: "Penerbit token Google tidak valid." };
  }
  const expNum = Number(claims.exp);
  if (!Number.isFinite(expNum) || expNum <= nowSeconds) {
    return { ok: false, error: "Token Google sudah kedaluwarsa." };
  }
  const emailVerified =
    claims.email_verified === true || claims.email_verified === "true";
  if (!emailVerified) {
    return { ok: false, error: "Email Google Anda belum terverifikasi." };
  }
  if (!claims.email || !claims.sub) {
    return { ok: false, error: "Data akun Google tidak lengkap." };
  }
  return {
    ok: true,
    email: claims.email.trim().toLowerCase(),
    sub: claims.sub.trim(),
    name: (claims.name || "").trim(),
  };
}

export function buildStarterCopy(starterCount: number): {
  headline: string;
  subline: string;
} {
  if (starterCount <= 0) {
    return {
      headline: "Daftar gratis & pelajari panduan komunitas",
      subline:
        "Katalog eBook starter sedang disiapkan admin. Anda tetap dapat mendaftar dan melihat struktur siklus secara transparan.",
    };
  }
  if (starterCount === 1) {
    return {
      headline: "Daftar gratis, langsung baca 1 eBook Starter 30 hari",
      subline:
        "Akses 1 judul eBook Starter pilihan selama 30 hari sebelum aktivasi Tahap 1.",
    };
  }
  return {
    headline: `Daftar gratis, langsung baca ${starterCount} eBook Starter 30 hari`,
    subline: `Akses ${starterCount} judul eBook Starter pilihan selama 30 hari sebelum aktivasi Tahap 1.`,
  };
}
