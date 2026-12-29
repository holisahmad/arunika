import crypto from "node:crypto";

export const PREVIEW_MAX_PAGES = 15;
export const PREVIEW_MAX_PERCENT = 0.15;
export const PREVIEW_EXPIRY_DAYS = 7;

/**
 * Hitung batas halaman pratinjau publik:
 * maksimal 15 halaman pertama atau 15% isi, pilih yang lebih kecil,
 * minimal 1 halaman bila eBook mempunyai halaman.
 */
export function computePreviewMaxPages(totalPages: number): number {
  if (!Number.isFinite(totalPages) || totalPages < 1) return 0;
  const byPercent = Math.floor(totalPages * PREVIEW_MAX_PERCENT);
  return Math.max(1, Math.min(PREVIEW_MAX_PAGES, byPercent));
}

export function generatePreviewToken(): string {
  return crypto.randomBytes(24).toString("base64url");
}

export function hashPreviewToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken.trim()).digest("hex");
}

export function computePreviewExpiryDate(now = new Date()): Date {
  return new Date(now.getTime() + PREVIEW_EXPIRY_DAYS * 86_400_000);
}

export function isPreviewLinkActive(
  link: { revokedAt: Date | null; expiresAt: Date },
  now = new Date()
): boolean {
  if (link.revokedAt) return false;
  return link.expiresAt.getTime() > now.getTime();
}

export function getRemainingPreviewDays(
  expiresAt: Date | string,
  now = new Date()
): number {
  const expMs =
    expiresAt instanceof Date ? expiresAt.getTime() : new Date(expiresAt).getTime();
  if (!Number.isFinite(expMs)) return 0;
  return Math.max(0, Math.ceil((expMs - now.getTime()) / 86_400_000));
}

export function userCanShareEbook(params: {
  isAdmin: boolean;
  ebookIsActive: boolean;
  ebookIsShareable: boolean;
  isActiveMember: boolean;
  hasAllocation: boolean;
  isStarter: boolean;
  isStarterActive: boolean;
  pageCount: number;
}): { allowed: boolean; reason?: string } {
  if (!params.ebookIsActive || params.pageCount < 1) {
    return {
      allowed: false,
      reason: "eBook sedang tidak aktif atau halaman belum tersedia.",
    };
  }
  if (!params.ebookIsShareable) {
    return {
      allowed: false,
      reason: "Admin belum mengizinkan eBook ini untuk dibagikan.",
    };
  }
  if (params.isAdmin) {
    return { allowed: true };
  }
  if (params.isActiveMember) {
    return params.hasAllocation
      ? { allowed: true }
      : {
          allowed: false,
          reason: "eBook ini belum termasuk dalam alokasi fase Anda.",
        };
  }
  if (!params.isStarter) {
    return {
      allowed: false,
      reason: "Hanya eBook Starter yang dapat diakses sebelum aktivasi Tahap 1.",
    };
  }
  if (!params.isStarterActive) {
    return {
      allowed: false,
      reason: "Masa akses eBook Starter 30 hari telah berakhir.",
    };
  }
  return { allowed: true };
}
