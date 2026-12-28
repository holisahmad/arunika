import test from "node:test";
import assert from "node:assert/strict";
import {
  MATRIX_CONSTANTS,
  calculateDepositBreakdown,
  calculateWithdrawalBreakdown,
} from "../src/lib/matrix-math.ts";

test("calculateDepositBreakdown splits 500k + 50k + uniqueCode accurately", () => {
  const res = calculateDepositBreakdown(666);
  assert.equal(res.baseAmount, 500_000);
  assert.equal(res.activationFee, 50_000);
  assert.equal(res.uniqueCode, 666);
  assert.equal(res.directReferralBonus, 100_000);
  assert.equal(res.netStage1Pool, 400_000);
  assert.equal(res.totalAmount, 550_666);
});

test("calculateDepositBreakdown rejects out-of-range uniqueCode", () => {
  assert.throws(() => calculateDepositBreakdown(0));
  assert.throws(() => calculateDepositBreakdown(1000));
  assert.throws(() => calculateDepositBreakdown(12.5));
});

test("calculateWithdrawalBreakdown applies 10% fee and 80/20 company-dev share accurately", () => {
  const wd1 = calculateWithdrawalBreakdown(1_000_000);
  assert.equal(wd1.feePercent, 10);
  assert.equal(wd1.feeAmount, 100_000);
  assert.equal(wd1.netAmount, 900_000);
  assert.equal(wd1.companyFeeShare, 80_000);
  assert.equal(wd1.developerFeeShare, 20_000);

  const wd2 = calculateWithdrawalBreakdown(12_500_000);
  assert.equal(wd2.feeAmount, 1_250_000);
  assert.equal(wd2.netAmount, 11_250_000);
  assert.equal(wd2.companyFeeShare, 1_000_000);
  assert.equal(wd2.developerFeeShare, 250_000);
});

test("MATRIX_CONSTANTS stage rewards & eBook quotas match specification", () => {
  assert.equal(MATRIX_CONSTANTS.STAGE_REWARDS[1].total, 2_000_000);
  assert.equal(MATRIX_CONSTANTS.STAGE_REWARDS[1].withdrawable, 1_000_000);
  assert.equal(MATRIX_CONSTANTS.STAGE_REWARDS[1].locked, 1_000_000);
  assert.equal(MATRIX_CONSTANTS.STAGE_REWARDS[1].minReferrals, 1);

  assert.equal(MATRIX_CONSTANTS.STAGE_REWARDS[2].total, 5_000_000);
  assert.equal(MATRIX_CONSTANTS.STAGE_REWARDS[2].withdrawable, 2_500_000);
  assert.equal(MATRIX_CONSTANTS.STAGE_REWARDS[2].locked, 2_500_000);
  assert.equal(MATRIX_CONSTANTS.STAGE_REWARDS[2].minReferrals, 2);

  assert.equal(MATRIX_CONSTANTS.STAGE_REWARDS[3].total, 12_500_000);
  assert.equal(MATRIX_CONSTANTS.STAGE_REWARDS[3].withdrawable, 12_500_000);
  assert.equal(MATRIX_CONSTANTS.STAGE_REWARDS[3].locked, 0);
  assert.equal(MATRIX_CONSTANTS.STAGE_REWARDS[3].minReferrals, 5);

  assert.equal(MATRIX_CONSTANTS.EBOOK_QUOTA_BY_PHASE[1], 20);
  assert.equal(MATRIX_CONSTANTS.EBOOK_QUOTA_BY_PHASE[2], 30);
  assert.equal(MATRIX_CONSTANTS.EBOOK_QUOTA_BY_PHASE[3], 50);
});
