import { CycleStatus, UserRole } from "@prisma/client";
import { getFromCache, invalidateCache, setIntoCache } from "./cache";
import { calculateDepositBreakdown } from "./matrix-math";
import { maskAccountNumber } from "./dashboard-helpers";

const INVOICE_TTL_MS = 6 * 60 * 60 * 1000; // 6 jam

export interface DepositInvoice {
  cycleNumber: number;
  baseAmount: number;
  activationFee: number;
  uniqueCode: number;
  totalAmount: number;
  expiresAt: string;
}

export function isDepositEligible(params: {
  role: UserRole | string;
  isSuspended: boolean;
  hasPendingDeposit: boolean;
  cycleStatus?: CycleStatus | string | null;
}): { eligible: boolean; reason?: string } {
  if (params.isSuspended) {
    return { eligible: false, reason: "Akun Anda sedang disuspend." };
  }
  if (params.role !== UserRole.MEMBER) {
    return {
      eligible: false,
      reason: "Hanya akun Member yang dapat mengajukan deposit aktivasi.",
    };
  }
  if (params.hasPendingDeposit) {
    return {
      eligible: false,
      reason: "Anda masih memiliki pengajuan deposit yang menunggu verifikasi.",
    };
  }
  if (
    params.cycleStatus &&
    params.cycleStatus !== CycleStatus.REGISTERED_UNPAID &&
    params.cycleStatus !== CycleStatus.RESET_AWAITING_DEPOSIT
  ) {
    return {
      eligible: false,
      reason: "Siklus Anda saat ini sudah aktif di antrean FIFO.",
    };
  }
  return { eligible: true };
}

function deterministicSeedCode(userId: string, cycleNumber: number): number {
  let hash = cycleNumber * 131;
  for (let i = 0; i < userId.length; i++) {
    hash = (hash * 31 + userId.charCodeAt(i)) % 900;
  }
  return 100 + (Math.abs(hash) % 900); // 100..999
}

function invoiceCacheKey(userId: string, cycleNumber: number) {
  return `deposit_invoice:${userId}:${cycleNumber}`;
}

export function getOrReserveDepositInvoice(
  userId: string,
  cycleNumber: number,
  activePendingCodes: Set<number>
): DepositInvoice {
  const key = invoiceCacheKey(userId, cycleNumber);
  const existing = getFromCache<DepositInvoice>(key);
  if (
    existing &&
    !activePendingCodes.has(existing.uniqueCode) &&
    new Date(existing.expiresAt).getTime() > Date.now()
  ) {
    return existing;
  }

  let candidate = deterministicSeedCode(userId, cycleNumber);
  for (let offset = 0; offset < 900; offset++) {
    const code = 100 + ((candidate - 100 + offset) % 900);
    if (!activePendingCodes.has(code)) {
      candidate = code;
      break;
    }
  }

  const breakdown = calculateDepositBreakdown(candidate);
  const invoice: DepositInvoice = {
    cycleNumber,
    baseAmount: breakdown.baseAmount,
    activationFee: breakdown.activationFee,
    uniqueCode: breakdown.uniqueCode,
    totalAmount: breakdown.totalAmount,
    expiresAt: new Date(Date.now() + INVOICE_TTL_MS).toISOString(),
  };

  setIntoCache(key, invoice, INVOICE_TTL_MS);
  return invoice;
}

export function getReservedDepositInvoice(
  userId: string,
  cycleNumber: number
): DepositInvoice | null {
  return getFromCache<DepositInvoice>(invoiceCacheKey(userId, cycleNumber));
}

export function clearReservedDepositInvoice(userId: string, cycleNumber: number) {
  invalidateCache(invoiceCacheKey(userId, cycleNumber));
}

export function maskBankSnapshot(bankSnapshotJson?: string | null): string {
  if (!bankSnapshotJson) return "—";
  try {
    const parsed = JSON.parse(bankSnapshotJson) as {
      bankName?: string;
      accountNumber?: string;
    };
    const bank = parsed.bankName || "Bank";
    const masked = parsed.accountNumber
      ? maskAccountNumber(parsed.accountNumber)
      : "••••";
    return `${bank} ${masked}`;
  } catch {
    return "Rekening terdaftar";
  }
}

export function formatLedgerBucketLabel(bucket: string): string {
  const map: Record<string, string> = {
    REFERRAL_BALANCE: "Saldo Referral",
    CYCLE_WITHDRAWABLE: "Saldo Siklus (Siap WD)",
    LOCKED_STAGE: "Saldo Terkunci",
    CONSULTANT_BALANCE: "Saldo Konsultan",
    COMPANY_POOL: "Dana Perusahaan",
    UNIQUE_CODE_POOL: "Kode Unik",
    DEVELOPER_FEE: "Biaya Developer",
  };
  return map[bucket] || bucket;
}
