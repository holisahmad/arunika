import { formatCycleStatusLabel, formatRoleLabel, formatWithdrawalSourceLabel } from "./ui-labels";

export type FinancePeriod = "today" | "7d" | "30d" | "all" | "custom";
export type QueueAgeBucket = "lt1h" | "1to6h" | "6to24h" | "gt24h";

export function canAccessFinancePanel(role?: string | null): boolean {
  return (
    role === "COMPANY_MAIN" ||
    role === "ADMIN_MEMBER" ||
    role === "DEVELOPER"
  );
}

export function canApproveFinanceQueue(role?: string | null): boolean {
  return role === "ADMIN_MEMBER" || role === "DEVELOPER";
}

export function resolveFinancePeriodRange(
  period: FinancePeriod,
  fromStr?: string | null,
  toStr?: string | null,
  now = new Date()
): { start: Date | null; end: Date | null; label: string } {
  const endOfToday = new Date(now);
  endOfToday.setHours(23, 59, 59, 999);

  if (period === "today") {
    const start = new Date(now);
    start.setHours(0, 0, 0, 0);
    return { start, end: endOfToday, label: "Hari ini" };
  }
  if (period === "7d") {
    const start = new Date(now);
    start.setDate(start.getDate() - 6);
    start.setHours(0, 0, 0, 0);
    return { start, end: endOfToday, label: "7 hari terakhir" };
  }
  if (period === "30d") {
    const start = new Date(now);
    start.setDate(start.getDate() - 29);
    start.setHours(0, 0, 0, 0);
    return { start, end: endOfToday, label: "30 hari terakhir" };
  }
  if (period === "custom" && fromStr && toStr) {
    const start = new Date(`${fromStr}T00:00:00`);
    const end = new Date(`${toStr}T23:59:59.999`);
    if (Number.isFinite(start.getTime()) && Number.isFinite(end.getTime()) && start <= end) {
      return { start, end, label: `${fromStr} s.d. ${toStr}` };
    }
  }
  return { start: null, end: null, label: "Sepanjang waktu" };
}

export function classifyQueueAgeBucket(
  createdAt: Date | string,
  now = new Date()
): {
  bucket: QueueAgeBucket;
  label: string;
  hours: number;
  isStale: boolean;
} {
  const createdMs =
    createdAt instanceof Date ? createdAt.getTime() : new Date(createdAt).getTime();
  const diffMs = Math.max(0, now.getTime() - (Number.isFinite(createdMs) ? createdMs : now.getTime()));
  const hours = diffMs / 3_600_000;

  if (hours < 1) {
    return { bucket: "lt1h", label: "< 1 jam", hours, isStale: false };
  }
  if (hours < 6) {
    return { bucket: "1to6h", label: "1–6 jam", hours, isStale: false };
  }
  if (hours < 24) {
    return { bucket: "6to24h", label: "6–24 jam", hours, isStale: false };
  }
  return { bucket: "gt24h", label: "> 24 jam", hours, isStale: true };
}

export function isLargeFinanceAmount(
  kind: "DEPOSIT" | "WITHDRAWAL",
  amount: number
): boolean {
  if (kind === "WITHDRAWAL") return amount >= 1_000_000;
  return amount >= 600_000;
}

export interface ReconciliationInput {
  depositApprovedTotal: number;
  depositBaseTotal: number;
  depositActivationTotal: number;
  depositBankFeeTotal?: number;
  depositUniqueCodeTotal: number;
  wdApprovedGross: number;
  wdApprovedFee: number;
  wdApprovedBankFee?: number;
  wdApprovedNet: number;
  wdCompanySharePct: number;
  walletSumTotal: number;
  ledgerNetSumTotal: number;
  negativeWalletCount: number;
}

export interface ReconciliationResult {
  depositComponentDiff: number;
  wdMathDiff: number;
  walletVsLedgerDiff: number;
  companyWdFeeShare: number;
  developerWdFeeShare: number;
  isBalanced: boolean;
  statusLabel: "Seimbang" | "Selisih";
  negativeWalletCount: number;
}

export function computeFinanceReconciliation(
  input: ReconciliationInput
): ReconciliationResult {
  const depositComponentDiff =
    input.depositApprovedTotal -
    (input.depositBaseTotal +
      input.depositActivationTotal +
      (input.depositBankFeeTotal ?? 0) +
      input.depositUniqueCodeTotal);

  const wdMathDiff =
    input.wdApprovedGross -
    (input.wdApprovedFee +
      (input.wdApprovedBankFee ?? 0) +
      input.wdApprovedNet);

  const walletVsLedgerDiff = input.walletSumTotal - input.ledgerNetSumTotal;

  const companyWdFeeShare = Math.round(
    (input.wdApprovedFee * input.wdCompanySharePct) / 100
  );
  const developerWdFeeShare = input.wdApprovedFee - companyWdFeeShare;

  const isBalanced =
    depositComponentDiff === 0 &&
    wdMathDiff === 0 &&
    walletVsLedgerDiff === 0 &&
    input.negativeWalletCount === 0;

  return {
    depositComponentDiff,
    wdMathDiff,
    walletVsLedgerDiff,
    companyWdFeeShare,
    developerWdFeeShare,
    isBalanced,
    statusLabel: isBalanced ? "Seimbang" : "Selisih",
    negativeWalletCount: input.negativeWalletCount,
  };
}

function escapeCsvCell(val: unknown): string {
  let str = val === null || val === undefined ? "" : String(val);
  // Mitigate CSV formula injection
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export interface FinanceCsvRow {
  kind: "DEPOSIT" | "WITHDRAWAL";
  id: string;
  createdAt: string;
  username: string;
  fullName: string;
  city: string;
  status: string;
  sourceOrMethod: string;
  provider?: string | null;
  grossAmount: number;
  feeAmount: number;
  netAmount: number;
  baseAmount?: number;
  activationFee?: number;
  uniqueCode?: number;
  maskedBankLabel?: string;
}

export function buildFinanceCsv(
  rows: FinanceCsvRow[],
  role: string
): string {
  const isDeveloper = role === "DEVELOPER";
  const headers = [
    "Jenis",
    "ID Transaksi",
    "Tanggal",
    "Username",
    "Nama",
    "Kota",
    "Status",
    "Metode/Sumber",
    "Provider",
    "Nominal Kotor",
    "Biaya Admin",
    "Nominal Bersih",
    "Tujuan Tersamar",
    ...(isDeveloper
      ? ["Komponen Perusahaan", "Komponen Aktivasi", "Kode Unik"]
      : []),
  ];

  const lines = [headers.map(escapeCsvCell).join(",")];
  for (const r of rows) {
    const statusId =
      r.status === "APPROVED"
        ? "Disetujui"
        : r.status === "REJECTED"
        ? "Ditolak"
        : "Menunggu";
    const srcLabel =
      r.kind === "WITHDRAWAL"
        ? formatWithdrawalSourceLabel(r.sourceOrMethod)
        : r.sourceOrMethod === "QRIS"
        ? "QRIS"
        : "Transfer Bank";
    const providerLabel =
      (r.provider || "").toLowerCase() === "xendit"
        ? "Xendit"
        : (r.provider || "").toLowerCase() === "atc"
        ? "ATC via SIP"
        : (r.provider || "").toLowerCase() === "mock"
        ? "Simulasi Lokal"
        : "Transfer Manual";
    const cells: unknown[] = [
      r.kind === "DEPOSIT" ? "Deposit" : "Penarikan (WD)",
      r.id,
      r.createdAt,
      `@${r.username}`,
      r.fullName,
      r.city,
      statusId,
      srcLabel,
      providerLabel,
      r.grossAmount,
      r.feeAmount,
      r.netAmount,
      r.maskedBankLabel || "-",
    ];
    if (isDeveloper) {
      cells.push(
        r.baseAmount ?? 0,
        r.activationFee ?? 0,
        r.uniqueCode ?? 0
      );
    }
    lines.push(cells.map(escapeCsvCell).join(","));
  }
  return lines.join("\r\n");
}

export function sanitizeFinanceRoleLabel(role: string): string {
  return formatRoleLabel(role);
}

export function sanitizeFinanceCycleLabel(status: string): string {
  return formatCycleStatusLabel(status);
}
