import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  clearReservedDepositInvoice,
  formatLedgerBucketLabel,
  getOrReserveDepositInvoice,
  isDepositEligible,
  maskBankSnapshot,
} from "../src/lib/deposit-invoice.ts";
import {
  MATRIX_CONSTANTS,
  calculateWithdrawalBreakdown,
} from "../src/lib/matrix-math.ts";

test("getOrReserveDepositInvoice is stable per user+cycle and avoids active pending codes", () => {
  clearReservedDepositInvoice("user-a", 1);
  clearReservedDepositInvoice("user-b", 1);

  const first = getOrReserveDepositInvoice("user-a", 1, new Set());
  const second = getOrReserveDepositInvoice("user-a", 1, new Set());
  assert.equal(first.uniqueCode, second.uniqueCode);
  assert.equal(first.totalAmount, 550_000 + first.uniqueCode);
  assert.ok(first.uniqueCode >= 100 && first.uniqueCode <= 999);

  clearReservedDepositInvoice("user-a", 1);
  const avoided = getOrReserveDepositInvoice(
    "user-a",
    1,
    new Set([first.uniqueCode])
  );
  assert.notEqual(avoided.uniqueCode, first.uniqueCode);
  clearReservedDepositInvoice("user-a", 1);
});

test("isDepositEligible enforces MEMBER role, non-suspended, no pending, and unpaid/reset cycle only", () => {
  assert.equal(
    isDepositEligible({
      role: "MEMBER",
      isSuspended: false,
      hasPendingDeposit: false,
      cycleStatus: "REGISTERED_UNPAID",
    }).eligible,
    true
  );
  assert.equal(
    isDepositEligible({
      role: "MEMBER",
      isSuspended: false,
      hasPendingDeposit: false,
      cycleStatus: "RESET_AWAITING_DEPOSIT",
    }).eligible,
    true
  );
  assert.equal(
    isDepositEligible({
      role: "MEMBER",
      isSuspended: false,
      hasPendingDeposit: false,
      cycleStatus: "STAGE_1_ACTIVE",
    }).eligible,
    false
  );
  assert.equal(
    isDepositEligible({
      role: "MEMBER",
      isSuspended: false,
      hasPendingDeposit: true,
      cycleStatus: "REGISTERED_UNPAID",
    }).eligible,
    false
  );
  assert.equal(
    isDepositEligible({
      role: "ADMIN_MEMBER",
      isSuspended: false,
      hasPendingDeposit: false,
      cycleStatus: "REGISTERED_UNPAID",
    }).eligible,
    false
  );
  assert.equal(
    isDepositEligible({
      role: "MEMBER",
      isSuspended: true,
      hasPendingDeposit: false,
      cycleStatus: "REGISTERED_UNPAID",
    }).eligible,
    false
  );
});

test("maskBankSnapshot, formatLedgerBucketLabel, and WD constants match Phase 3 rules", () => {
  assert.equal(
    maskBankSnapshot(
      JSON.stringify({
        bankName: "BCA",
        accountNumber: "8290123456",
        accountHolderName: "Sari",
      })
    ),
    "BCA •••• 3456"
  );
  assert.equal(formatLedgerBucketLabel("REFERRAL_BALANCE"), "Saldo Referral");
  assert.equal(formatLedgerBucketLabel("LOCKED_STAGE"), "Saldo Terkunci");

  assert.equal(MATRIX_CONSTANTS.MEMBER_MIN_WD, 10_000);
  assert.equal(MATRIX_CONSTANTS.CONSULTANT_MIN_WD, 50_000);
  const wd = calculateWithdrawalBreakdown(100_000);
  assert.equal(wd.feeAmount, 10_000);
  assert.equal(wd.netAmount, 90_000);
});

test("Phase 3 security invariants: no hardcoded company fallback, strict proof path & bank lock check", () => {
  const paySrc = fs.readFileSync(
    path.resolve("src/app/api/company-payment/route.ts"),
    "utf8"
  );
  assert.equal(paySrc.includes("BRAND_CONFIG.companyBank"), false);
  assert.ok(paySrc.includes("maskAccountNumber"));

  const depSrc = fs.readFileSync(
    path.resolve("src/app/api/deposits/route.ts"),
    "utf8"
  );
  assert.ok(depSrc.includes("unlinkSync"));
  assert.ok(depSrc.includes("FOR UPDATE"));

  const proofSrc = fs.readFileSync(
    path.resolve("src/app/api/deposits/proof/[file]/route.ts"),
    "utf8"
  );
  assert.ok(proofSrc.includes("private, no-store"));

  const walletSrc = fs.readFileSync(
    path.resolve("src/lib/wallet-service.ts"),
    "utf8"
  );
  assert.ok(walletSrc.includes("isLocked"));
  assert.ok(walletSrc.includes("WD_HOLD"));
});
