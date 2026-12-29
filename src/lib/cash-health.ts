export const REAL_BANK_CASH_SNAPSHOT_KEY = "REAL_BANK_CASH_SNAPSHOT";
export const CASH_COVERAGE_SAFE_MIN = 1.15;
export const CASH_COVERAGE_WARN_MIN = 1.05;
export const SNAPSHOT_STALE_HOURS = 24;
export const PROMO_QUEUE_WARN_PCT = 30;

export type CashHealthLevel = "AMAN" | "WASPADA" | "KRITIS" | "BELUM_ADA";

export interface RealBankSnapshot {
  amount: number;
  note: string | null;
  updatedAt: string;
  updatedByUsername: string | null;
}

export function parseRealBankSnapshot(
  raw: string | null | undefined
): RealBankSnapshot | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<RealBankSnapshot>;
    if (
      typeof parsed.amount !== "number" ||
      !Number.isFinite(parsed.amount) ||
      parsed.amount < 0 ||
      typeof parsed.updatedAt !== "string"
    ) {
      return null;
    }
    return {
      amount: Math.round(parsed.amount),
      note: typeof parsed.note === "string" && parsed.note.trim() ? parsed.note.trim() : null,
      updatedAt: parsed.updatedAt,
      updatedByUsername:
        typeof parsed.updatedByUsername === "string" ? parsed.updatedByUsername : null,
    };
  } catch {
    return null;
  }
}

export function evaluateCashCoverageRatio(
  realBankCash: number | null,
  withdrawableLiability: number
): {
  level: CashHealthLevel;
  statusLabel: string;
  ratio: number | null;
  ratioLabel: string;
} {
  if (realBankCash === null || !Number.isFinite(realBankCash)) {
    return {
      level: "BELUM_ADA",
      statusLabel: "Belum ada snapshot",
      ratio: null,
      ratioLabel: "-",
    };
  }
  const safeCash = Math.max(0, realBankCash);
  const safeLiability = Math.max(0, withdrawableLiability);
  if (safeLiability === 0) {
    return {
      level: "AMAN",
      statusLabel: "Aman",
      ratio: null,
      ratioLabel: "Tanpa kewajiban",
    };
  }
  const ratio = safeCash / safeLiability;
  const ratioLabel = `${ratio.toFixed(2)}x`;
  if (ratio >= CASH_COVERAGE_SAFE_MIN) {
    return { level: "AMAN", statusLabel: "Aman", ratio, ratioLabel };
  }
  if (ratio >= CASH_COVERAGE_WARN_MIN) {
    return { level: "WASPADA", statusLabel: "Waspada", ratio, ratioLabel };
  }
  return { level: "KRITIS", statusLabel: "Kritis", ratio, ratioLabel };
}

export function evaluateSnapshotFreshness(
  updatedAtIso: string | null,
  maxAgeHours = SNAPSHOT_STALE_HOURS,
  nowMs = Date.now()
): {
  isStale: boolean;
  ageHours: number | null;
  label: string;
} {
  if (!updatedAtIso) {
    return {
      isStale: true,
      ageHours: null,
      label: "Belum ada snapshot kas bank riil",
    };
  }
  const ts = new Date(updatedAtIso).getTime();
  if (!Number.isFinite(ts)) {
    return {
      isStale: true,
      ageHours: null,
      label: "Waktu snapshot tidak valid",
    };
  }
  const ageHours = Math.max(0, (nowMs - ts) / 3_600_000);
  const roundedHours = Math.floor(ageHours);
  if (ageHours > maxAgeHours) {
    return {
      isStale: true,
      ageHours: roundedHours,
      label: `Basi (${roundedHours} jam lalu, perbarui setiap <= ${maxAgeHours} jam)`,
    };
  }
  return {
    isStale: false,
    ageHours: roundedHours,
    label: roundedHours < 1 ? "Baru diperbarui (< 1 jam)" : `Segar (${roundedHours} jam lalu)`,
  };
}

export function evaluatePromoQueueShare(
  promoOpenSlots: number,
  totalOpenSlots: number
): {
  promoOpenSlots: number;
  totalOpenSlots: number;
  sharePct: number;
  isWarning: boolean;
  statusLabel: string;
} {
  const safeTotal = Math.max(0, Math.floor(totalOpenSlots));
  const safePromo = Math.max(0, Math.min(safeTotal, Math.floor(promoOpenSlots)));
  const sharePct = safeTotal > 0 ? Math.round((safePromo / safeTotal) * 100) : 0;
  const isWarning = sharePct >= PROMO_QUEUE_WARN_PCT;
  return {
    promoOpenSlots: safePromo,
    totalOpenSlots: safeTotal,
    sharePct,
    isWarning,
    statusLabel: isWarning
      ? "Peringatan (>= 30%)"
      : "Aman (< 30%)",
  };
}
