import crypto from "node:crypto";
import { MATRIX_CONSTANTS } from "./matrix-math";
import { LARGE_WD_THRESHOLD } from "./anti-fraud";

export const PROMO_MAX_BUDGET_RATIO = 0.1; // 10% dari kas bebas setelah cadangan WD
export const PROMO_MAX_UNIQUE_CODE_ESTIMATE = 999;
export const PROMO_MAX_ACCOUNTS_PER_BATCH = 25;
export const PROMO_MAX_ACCOUNTS_PER_SUBBATCH = 25;
export const PROMO_MAX_PROGRAM_ACCOUNTS = 200;

export function splitPromoIntoSubBatches(
  totalAccounts: number,
  chunkSize = PROMO_MAX_ACCOUNTS_PER_SUBBATCH
): number[] {
  const safeTotal = Math.max(0, Math.floor(totalAccounts));
  const safeChunk = Math.max(1, Math.floor(chunkSize));
  const chunks: number[] = [];
  let remaining = safeTotal;
  while (remaining > 0) {
    const take = Math.min(remaining, safeChunk);
    chunks.push(take);
    remaining -= take;
  }
  return chunks;
}

const FIRST_NAMES = [
  "Adi", "Agung", "Ahmad", "Aisyah", "Andi", "Angga", "Anisa", "Arif", "Ayu", "Bagas",
  "Bayu", "Bima", "Budi", "Cahyo", "Citra", "Dani", "Dewi", "Dian", "Dimas", "Dina",
  "Eko", "Endah", "Fajar", "Farhan", "Fitri", "Galih", "Gita", "Hadi", "Hana", "Hendra",
  "Ilham", "Indah", "Indra", "Intan", "Irfan", "Joko", "Kartika", "Kurnia", "Lestari", "Lukman",
  "Maya", "Mega", "Nadia", "Nanda", "Nia", "Nugroho", "Nur", "Putra", "Putri", "Rahma",
  "Rama", "Rani", "Ratna", "Rendi", "Reza", "Rina", "Rini", "Rizky", "Rudi", "Sari",
  "Satria", "Sinta", "Sri", "Surya", "Taufik", "Teguh", "Tari", "Wahyu", "Wulan", "Yogi",
  "Yuda", "Yuni", "Zaki",
];

const LAST_NAMES = [
  "Pratama", "Saputra", "Wijaya", "Santoso", "Kusuma", "Hidayat", "Nugraha", "Permana",
  "Setiawan", "Wibowo", "Utama", "Purnama", "Suryanto", "Ramadhan", "Maulana", "Hakim",
  "Lestari", "Anggraini", "Handayani", "Puspita", "Sari", "Rahayu", "Fitriani", "Kurniawan",
  "Firmansyah", "Gunawan", "Susanto", "Budiman", "Hartono", "Prabowo", "Kencana", "Cahyono",
];

const PROMO_CITIES = [
  "Jakarta", "Surabaya", "Bandung", "Medan", "Semarang", "Yogyakarta",
  "Malang", "Makassar", "Palembang", "Denpasar", "Solo", "Bekasi",
];

export interface PromoBudgetSimulation {
  companyFreeCash: number;
  wdReserve: number;
  freeCashAfterReserve: number;
  budgetLimit10Pct: number;
  activePromoUsed: number;
  remainingBudget: number;
  perAccountCost: number;
  requestedCount: number;
  totalEstimatedCost: number;
  cashUsagePercent: number;
  maxRecommendedAccounts: number;
  withinBudget: boolean;
  requiresSecondApproval: boolean;
  potentialDirectReferralBonus: number;
  potentialStage1Pool: number;
  potentialMax3StageReward: number;
}

export function computePromoPerAccountCost(depositBankFee: number): number {
  const safeBankFee = Math.max(0, Math.round(depositBankFee));
  return (
    MATRIX_CONSTANTS.STAGE_1_BASE_FEE +
    MATRIX_CONSTANTS.ACTIVATION_FEE +
    safeBankFee +
    PROMO_MAX_UNIQUE_CODE_ESTIMATE
  );
}

export function simulatePromoBudget(params: {
  companyFreeCash: number;
  wdReserve: number;
  activePromoUsed: number;
  depositBankFee: number;
  requestedCount: number;
}): PromoBudgetSimulation {
  const companyFreeCash = Math.max(0, Math.round(params.companyFreeCash));
  const wdReserve = Math.max(0, Math.round(params.wdReserve));
  const activePromoUsed = Math.max(0, Math.round(params.activePromoUsed));
  const freeCashAfterReserve = Math.max(0, companyFreeCash - wdReserve);
  const budgetLimit10Pct = Math.floor(
    freeCashAfterReserve * PROMO_MAX_BUDGET_RATIO
  );
  const remainingBudget = Math.max(0, budgetLimit10Pct - activePromoUsed);
  const perAccountCost = computePromoPerAccountCost(params.depositBankFee);
  const requestedCount = Math.max(0, Math.floor(params.requestedCount));
  const totalEstimatedCost = requestedCount * perAccountCost;
  const maxRecommendedAccounts =
    perAccountCost > 0 ? Math.floor(remainingBudget / perAccountCost) : 0;
  const cashUsagePercent =
    freeCashAfterReserve > 0
      ? Number(((totalEstimatedCost / freeCashAfterReserve) * 100).toFixed(2))
      : 0;
  const withinBudget =
    requestedCount > 0 && totalEstimatedCost <= remainingBudget;
  const requiresSecondApproval = totalEstimatedCost >= LARGE_WD_THRESHOLD;

  return {
    companyFreeCash,
    wdReserve,
    freeCashAfterReserve,
    budgetLimit10Pct,
    activePromoUsed,
    remainingBudget,
    perAccountCost,
    requestedCount,
    totalEstimatedCost,
    cashUsagePercent,
    maxRecommendedAccounts,
    withinBudget,
    requiresSecondApproval,
    potentialDirectReferralBonus:
      requestedCount * MATRIX_CONSTANTS.DIRECT_REFERRAL_BONUS,
    potentialStage1Pool:
      requestedCount * MATRIX_CONSTANTS.STAGE_REWARDS[1].total,
    potentialMax3StageReward:
      requestedCount *
      (MATRIX_CONSTANTS.STAGE_REWARDS[1].withdrawable +
        MATRIX_CONSTANTS.STAGE_REWARDS[2].withdrawable +
        MATRIX_CONSTANTS.STAGE_REWARDS[3].withdrawable),
  };
}

export function generateNaturalPromoIdentity(indexSeed = 0): {
  fullName: string;
  username: string;
  email: string;
  waNumber: string;
  city: string;
  referralCode: string;
} {
  const fIdx =
    (crypto.randomInt(0, FIRST_NAMES.length) + indexSeed) % FIRST_NAMES.length;
  const lIdx =
    (crypto.randomInt(0, LAST_NAMES.length) + indexSeed) % LAST_NAMES.length;
  const cIdx = crypto.randomInt(0, PROMO_CITIES.length);
  const first = FIRST_NAMES[fIdx];
  const last = LAST_NAMES[lIdx];
  const fullName = `${first} ${last}`;
  const slug = `${first}_${last}`
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, "")
    .slice(0, 14);
  const hex = crypto.randomBytes(3).toString("hex");
  const username = `${slug}_${hex}`.slice(0, 24);
  const email = `${username}@promo.arunika.internal`;
  // Penanda WA internal unik (prefiks 62800 tidak dapat dihubungi di jaringan seluler RI)
  const waSuffix = String(crypto.randomInt(10_000_000, 99_999_999));
  const waNumber = `62800${waSuffix}`;
  const city = PROMO_CITIES[cIdx];
  const referralCode = `PR-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;

  return { fullName, username, email, waNumber, city, referralCode };
}

export function formatPromoBatchStatusLabel(status?: string | null): string {
  if (status === "PENDING_SECOND_APPROVAL") return "Menunggu persetujuan kedua";
  if (status === "ACTIVE") return "Aktif";
  if (status === "COMPLETED") return "Selesai";
  if (status === "CANCELLED") return "Dibatalkan";
  return "Status Batch";
}

export function formatPromoWorkerStatusLabel(
  workerStatus?: string | null,
  batchStatus?: string | null
): string {
  if (batchStatus === "CANCELLED" || workerStatus === "CANCELLED") {
    return "Dibatalkan";
  }
  if (batchStatus === "PENDING_SECOND_APPROVAL" || workerStatus === "PENDING_APPROVAL") {
    return "Menunggu persetujuan kedua";
  }
  if (workerStatus === "QUEUED") return "Dalam antrean";
  if (workerStatus === "RUNNING") return "Sedang berjalan";
  if (workerStatus === "FAILED") return "Sebagian gagal";
  if (workerStatus === "DONE") return "Selesai";
  return formatPromoBatchStatusLabel(batchStatus);
}
