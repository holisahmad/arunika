/**
 * Pure helper functions for Member Dashboard, Cycle Status, Wallet Summary,
 * Activity Timeline, and Masking.
 */

import {
  CYCLE_STATUS_OPTIONS,
  formatCycleStatusLabel,
} from "./ui-labels";

export { CYCLE_STATUS_OPTIONS };

export function formatCycleStatusId(status?: string | null): string {
  return formatCycleStatusLabel(status);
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
    developerBalance?: number;
  } | null | undefined,
  role: string
) {
  const cycleWd = wallet?.cycleWithdrawableBalance ?? 0;
  const refBal = wallet?.referralBalance ?? 0;
  const lockedBal = wallet?.lockedStageBalance ?? 0;
  const isConsultant = role === "CONSULTANT";
  const isDeveloper = role === "DEVELOPER";
  const consultantBal = isConsultant ? wallet?.consultantBalance ?? 0 : 0;
  const developerBal = isDeveloper ? wallet?.developerBalance ?? 0 : 0;
  const readyWdTotal = cycleWd + refBal + consultantBal + developerBal;
  const totalBal = readyWdTotal + lockedBal;

  return {
    cycleWd,
    refBal,
    lockedBal,
    consultantBal,
    developerBal,
    isConsultant,
    isDeveloper,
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
