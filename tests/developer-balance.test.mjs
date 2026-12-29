import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { computeWalletSummary } from "../src/lib/dashboard-helpers.ts";
import { computeDeveloperBackfillDelta } from "../src/lib/developer-balance-backfill.ts";
import {
  MATRIX_CONSTANTS,
  calculateWithdrawalBreakdown,
} from "../src/lib/matrix-math.ts";
import {
  formatLedgerBucketLabel,
  formatWithdrawalSourceLabel,
} from "../src/lib/ui-labels.ts";

test("computeWalletSummary exposes developerBalance only to DEVELOPER role", () => {
  const wallet = {
    cycleWithdrawableBalance: 100_000,
    referralBalance: 50_000,
    lockedStageBalance: 1_000_000,
    consultantBalance: 200_000,
    developerBalance: 77_194,
  };

  const dev = computeWalletSummary(wallet, "DEVELOPER");
  assert.equal(dev.isDeveloper, true);
  assert.equal(dev.developerBal, 77_194);
  assert.equal(dev.readyWdTotal, 100_000 + 50_000 + 77_194);

  for (const role of ["MEMBER", "CONSULTANT", "ADMIN_MEMBER", "COMPANY_MAIN"]) {
    const res = computeWalletSummary(wallet, role);
    assert.equal(res.isDeveloper, false);
    assert.equal(res.developerBal, 0);
  }
});

test("Saldo Pengembang labels and 0% fee withdrawal breakdown work accurately", () => {
  assert.equal(formatWithdrawalSourceLabel("DEVELOPER"), "Saldo Pengembang");
  assert.equal(formatLedgerBucketLabel("DEVELOPER_BALANCE"), "Saldo Pengembang");

  const breakdown = calculateWithdrawalBreakdown(50_000, 0);
  assert.deepEqual(breakdown, {
    grossAmount: 50_000,
    feePercent: 0,
    feeAmount: 0,
    bankFee: 0,
    netAmount: 50_000,
    companyFeeShare: 0,
    developerFeeShare: 0,
  });
  assert.equal(MATRIX_CONSTANTS.MEMBER_MIN_WD, 10_000);
});

test("computeDeveloperBackfillDelta is idempotent and reconciles without double-counting", () => {
  const firstRun = computeDeveloperBackfillDelta({
    alreadyBackfilled: false,
    uniqueCodeTotal: 47_194,
    devFeeShareTotal: 30_000,
    approvedDeveloperWdTotal: 0,
    pendingDeveloperWdTotal: 0,
    currentDeveloperBalance: 0,
  });
  assert.deepEqual(firstRun, {
    shouldApply: true,
    expectedAvailableBalance: 77_194,
    delta: 77_194,
  });

  // Bila ada deposit/WD baru sebelum backfill dijalankan ulang, delta tetap selisih yang belum masuk
  const withExisting = computeDeveloperBackfillDelta({
    alreadyBackfilled: false,
    uniqueCodeTotal: 50_000,
    devFeeShareTotal: 30_000,
    approvedDeveloperWdTotal: 10_000,
    pendingDeveloperWdTotal: 5_000,
    currentDeveloperBalance: 2_806,
  });
  assert.deepEqual(withExisting, {
    shouldApply: true,
    expectedAvailableBalance: 65_000,
    delta: 62_194,
  });

  // Run kedua: idempoten, tidak menambah saldo lagi
  const secondRun = computeDeveloperBackfillDelta({
    alreadyBackfilled: true,
    uniqueCodeTotal: 47_194,
    devFeeShareTotal: 30_000,
    approvedDeveloperWdTotal: 0,
    pendingDeveloperWdTotal: 0,
    currentDeveloperBalance: 77_194,
  });
  assert.deepEqual(secondRun, {
    shouldApply: false,
    expectedAvailableBalance: 77_194,
    delta: 0,
  });
});

test("Wallet, Matrix Engine, and Dashboard API enforce atomic Saldo Pengembang rules", () => {
  const walletSrc = fs.readFileSync(
    path.resolve("src/lib/wallet-service.ts"),
    "utf8"
  );
  assert.ok(walletSrc.includes("WithdrawalSource.DEVELOPER"));
  assert.ok(walletSrc.includes("user.role !== UserRole.DEVELOPER"));
  assert.ok(walletSrc.includes("LedgerBucket.DEVELOPER_BALANCE"));
  assert.ok(walletSrc.includes("developerBalance: { decrement: grossAmount }"));
  assert.ok(walletSrc.includes("developerBalance: { increment: wd.grossAmount }"));
  assert.ok(walletSrc.includes("developerBalance: { increment: devShare }"));

  const matrixSrc = fs.readFileSync(
    path.resolve("src/lib/matrix-engine.ts"),
    "utf8"
  );
  assert.ok(matrixSrc.includes("developerBalance: { increment: devCreditTotal }"));

  const dashSrc = fs.readFileSync(
    path.resolve("src/app/api/member/dashboard/route.ts"),
    "utf8"
  );
  assert.ok(dashSrc.includes("isDeveloper ? { developerBalance: wallet.developerBalance } : {}"));
  assert.ok(dashSrc.includes("if (isDeveloper)"));

  const corpOverviewSrc = fs.readFileSync(
    path.resolve("src/app/api/corporate/overview/route.ts"),
    "utf8"
  );
  assert.ok(corpOverviewSrc.includes('in: ["UNIQUE_CODE_POOL", "DEVELOPER_FEE", "DEVELOPER_BANK_FEE"]'));
  assert.ok(corpOverviewSrc.includes("totalUniqueCode + developerWdFeeLedger + developerBankFeeIncome"));
});
