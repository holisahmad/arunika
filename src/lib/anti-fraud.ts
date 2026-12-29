import crypto from "node:crypto";

/** Ambang WD gross yang mewajibkan dua pemeriksa berbeda (maker-checker). */
export const LARGE_WD_THRESHOLD = 2_000_000;

/** Batas umur akun (hari) yang dianggap akun baru untuk sinyal WD besar. */
export const NEW_ACCOUNT_DAYS = 7;

export type RiskSignalKey =
  | "DUPLICATE_WA"
  | "DUPLICATE_BANK"
  | "REUSED_PROOF"
  | "LARGE_WD_DUAL"
  | "NEW_ACCOUNT_LARGE_WD";

export interface RiskSignalBadge {
  key: RiskSignalKey;
  label: string;
  tone: "warning" | "danger";
}

export function normalizeBankAccountDigits(raw: string): string {
  return raw.replace(/\D+/g, "");
}

export function computeProofSha256(buf: Buffer): string {
  return crypto.createHash("sha256").update(buf).digest("hex");
}

export function requiresMakerChecker(grossAmount: number): boolean {
  return grossAmount >= LARGE_WD_THRESHOLD;
}

export type ApprovalStepDecision =
  | { ok: true; step: "FIRST_CHECK" | "FINAL_APPROVE" }
  | { ok: false; error: string };

/**
 * Menentukan langkah persetujuan WD:
 * - Pemilik WD dilarang menyetujui WD sendiri.
 * - WD < Rp2.000.000 langsung FINAL_APPROVE oleh 1 pemeriksa.
 * - WD >= Rp2.000.000 wajib 2 orang berbeda: pemeriksa pertama -> FIRST_CHECK,
 *   pemeriksa kedua yang berbeda -> FINAL_APPROVE.
 */
export function evaluateWithdrawalApprovalStep(params: {
  grossAmount: number;
  ownerId: string;
  actorId: string;
  firstCheckedById: string | null;
}): ApprovalStepDecision {
  const { grossAmount, ownerId, actorId, firstCheckedById } = params;

  if (ownerId === actorId) {
    return { ok: false, error: "Tidak dapat menyetujui pengajuan WD akun sendiri." };
  }

  if (!requiresMakerChecker(grossAmount)) {
    return { ok: true, step: "FINAL_APPROVE" };
  }

  if (!firstCheckedById) {
    return { ok: true, step: "FIRST_CHECK" };
  }

  if (firstCheckedById === actorId) {
    return {
      ok: false,
      error:
        "WD nominal besar wajib persetujuan kedua dari admin atau pengembang yang berbeda dari pemeriksa pertama.",
    };
  }

  return { ok: true, step: "FINAL_APPROVE" };
}

export function buildRiskSignals(params: {
  duplicateWa?: boolean;
  duplicateBank?: boolean;
  reusedProof?: boolean;
  requiresSecondApproval?: boolean;
  newAccountLargeWd?: boolean;
}): RiskSignalBadge[] {
  const signals: RiskSignalBadge[] = [];
  if (params.reusedProof) {
    signals.push({
      key: "REUSED_PROOF",
      label: "Bukti pernah dipakai",
      tone: "danger",
    });
  }
  if (params.duplicateWa) {
    signals.push({
      key: "DUPLICATE_WA",
      label: "WA duplikat",
      tone: "warning",
    });
  }
  if (params.duplicateBank) {
    signals.push({
      key: "DUPLICATE_BANK",
      label: "Rekening duplikat",
      tone: "warning",
    });
  }
  if (params.requiresSecondApproval) {
    signals.push({
      key: "LARGE_WD_DUAL",
      label: "Butuh persetujuan kedua",
      tone: "warning",
    });
  }
  if (params.newAccountLargeWd) {
    signals.push({
      key: "NEW_ACCOUNT_LARGE_WD",
      label: "Akun baru · WD besar",
      tone: "danger",
    });
  }
  return signals;
}

export function isNewAccountWithinDays(
  createdAt: Date,
  days = NEW_ACCOUNT_DAYS,
  nowMs = Date.now()
): boolean {
  return nowMs - createdAt.getTime() <= days * 24 * 60 * 60 * 1000;
}
