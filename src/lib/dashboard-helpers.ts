/**
 * Pure helper functions for Member Dashboard, Cycle Status, Wallet Summary,
 * Activity Timeline, and Masking.
 */

export const CYCLE_STATUS_OPTIONS = [
  { key: "REGISTERED_UNPAID", label: "Terdaftar Belum Bayar" },
  { key: "STAGE_1_ACTIVE", label: "Tahap 1 Aktif" },
  { key: "STAGE_1_QUALIFIED", label: "Tahap 1 Lolos" },
  { key: "STAGE_2_ACTIVE", label: "Tahap 2 Aktif" },
  { key: "STAGE_2_QUALIFIED", label: "Tahap 2 Lolos" },
  { key: "STAGE_3_ACTIVE", label: "Tahap 3 Aktif" },
  { key: "STAGE_3_COMPLETED", label: "Tahap 3 Selesai" },
  { key: "RESET_AWAITING_DEPOSIT", label: "Reset Menunggu Deposit Ulang" },
] as const;

const CYCLE_STATUS_MAP: Record<string, string> = Object.fromEntries(
  CYCLE_STATUS_OPTIONS.map((o) => [o.key, o.label])
);

export function formatCycleStatusId(status?: string | null): string {
  return (status && CYCLE_STATUS_MAP[status]) || "Terdaftar Belum Bayar";
}

export function getEbookQuotaForStage(stage: number): number {
  if (stage >= 3) return 50;
  if (stage === 2) return 30;
  return 20;
}

export function maskAccountNumber(raw: string | null | undefined): string {
  const clean = (raw || "").trim();
  if (!clean) return "";
  if (clean.length <= 4) return clean;
  return `•••• ${clean.slice(-4)}`;
}

export function computeWalletSummary(
  wallet: {
    cycleWithdrawableBalance?: number;
    referralBalance?: number;
    lockedStageBalance?: number;
    consultantBalance?: number;
  } | null | undefined,
  role: string
) {
  const cycleWd = wallet?.cycleWithdrawableBalance ?? 0;
  const refBal = wallet?.referralBalance ?? 0;
  const lockedBal = wallet?.lockedStageBalance ?? 0;
  const isConsultant = role === "CONSULTANT";
  const consultantBal = isConsultant ? wallet?.consultantBalance ?? 0 : 0;
  const readyWdTotal = cycleWd + refBal + consultantBal;
  const totalBal = readyWdTotal + lockedBal;

  return {
    cycleWd,
    refBal,
    lockedBal,
    consultantBal,
    isConsultant,
    readyWdTotal,
    totalBal,
  };
}

export interface ActivityRecordInput {
  deposits: Array<{ id: string; status: string; createdAt: string }>;
  withdrawals: Array<{ id: string; status: string; createdAt?: string }>;
}

export function mergeAndSortActivities(input: ActivityRecordInput, limit = 4) {
  const items: Array<{ id: string; title: string; createdAt: string; ts: number }> = [];

  for (const d of input.deposits) {
    const title =
      d.status === "APPROVED"
        ? "Deposit Tahap 1 disetujui"
        : d.status === "REJECTED"
        ? "Deposit ditolak admin"
        : "Deposit menunggu verifikasi";
    const ts = new Date(d.createdAt).getTime() || 0;
    items.push({ id: `dep-${d.id}`, title, createdAt: d.createdAt, ts });
  }

  for (const w of input.withdrawals) {
    const title =
      w.status === "APPROVED"
        ? "Penarikan dana selesai"
        : w.status === "REJECTED"
        ? "Pengajuan WD ditolak"
        : "WD dalam antrean verifikasi";
    const createdAt = w.createdAt || new Date(0).toISOString();
    const ts = w.createdAt ? new Date(w.createdAt).getTime() || 0 : 0;
    items.push({ id: `wd-${w.id}`, title, createdAt, ts });
  }

  items.sort((a, b) => b.ts - a.ts);
  return items.slice(0, limit);
}

export function isWithinRecentDays(
  isoDate: string,
  maxDays = 30,
  nowMs = Date.now()
): boolean {
  const ts = new Date(isoDate).getTime();
  if (!Number.isFinite(ts)) return false;
  return nowMs - ts <= maxDays * 86_400_000;
}
