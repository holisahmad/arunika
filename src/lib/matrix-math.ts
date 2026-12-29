/**
 * Pure Mathematical Constants & Helpers for ARUNIKA 3-Stage 5-Member Matrix
 */
export const MATRIX_CONSTANTS = {
  STAGE_1_BASE_FEE: 500_000,
  ACTIVATION_FEE: 50_000,
  DIRECT_REFERRAL_BONUS: 100_000,
  MAX_CHILDREN_PER_SLOT: 5,
  WD_FEE_PERCENT: 10,
  MEMBER_MIN_WD: 10_000,
  CONSULTANT_MIN_WD: 50_000,
  WD_STEP: 1_000,
  STAGE_REWARDS: {
    1: { total: 2_000_000, withdrawable: 1_000_000, locked: 1_000_000, minReferrals: 1 },
    2: { total: 5_000_000, withdrawable: 2_500_000, locked: 2_500_000, minReferrals: 2 },
    3: { total: 12_500_000, withdrawable: 12_500_000, locked: 0, minReferrals: 5 },
  },
  EBOOK_QUOTA_BY_PHASE: {
    1: 20,
    2: 30,
    3: 50,
  },
} as const;

export function calculateDepositBreakdown(uniqueCode: number) {
  if (!Number.isInteger(uniqueCode) || uniqueCode < 1 || uniqueCode > 999) {
    throw new Error("Kode unik harus bilangan bulat antara 1 sampai 999.");
  }
  const baseAmount = MATRIX_CONSTANTS.STAGE_1_BASE_FEE;
  const activationFee = MATRIX_CONSTANTS.ACTIVATION_FEE;
  const directReferralBonus = MATRIX_CONSTANTS.DIRECT_REFERRAL_BONUS;
  const netStage1Pool = baseAmount - directReferralBonus;
  const totalAmount = baseAmount + activationFee + uniqueCode;

  return {
    baseAmount,
    activationFee,
    uniqueCode,
    directReferralBonus,
    netStage1Pool,
    totalAmount,
  };
}

export function calculateWithdrawalBreakdown(
  grossAmount: number,
  feePercent: number = MATRIX_CONSTANTS.WD_FEE_PERCENT,
  companySharePercent = 80
) {
  if (!Number.isInteger(grossAmount) || grossAmount <= 0) {
    throw new Error("Nominal penarikan harus bilangan bulat positif.");
  }
  const feeAmount = Math.round((grossAmount * feePercent) / 100);
  const netAmount = grossAmount - feeAmount;
  const companyFeeShare = Math.round((feeAmount * companySharePercent) / 100);
  const developerFeeShare = feeAmount - companyFeeShare;
  return {
    grossAmount,
    feePercent,
    feeAmount,
    netAmount,
    companyFeeShare,
    developerFeeShare,
  };
}
