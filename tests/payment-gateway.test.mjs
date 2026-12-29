import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  MATRIX_CONSTANTS,
  calculateDepositBreakdown,
  calculateWithdrawalBreakdown,
  shouldCreditDeveloperBankFee,
} from "../src/lib/matrix-math.ts";
import {
  mapToGatewayBankCode,
  verifyWebhookTokenConstantTime,
} from "../src/lib/payment-gateway.ts";
import { validateSettingUpdate } from "../src/lib/corporate-helpers.ts";
import { computeFinanceReconciliation } from "../src/lib/finance-helpers.ts";
import {
  formatGatewayStatusLabel,
  formatLedgerBucketLabel,
  formatPaymentMethodLabel,
} from "../src/lib/ui-labels.ts";

test("Deposit & WD breakdown include bank fee accurately", () => {
  assert.equal(MATRIX_CONSTANTS.DEFAULT_DEPOSIT_BANK_FEE, 5_000);
  assert.equal(MATRIX_CONSTANTS.DEFAULT_WD_BANK_FEE, 5_000);

  const dep = calculateDepositBreakdown(321, 5_000);
  assert.equal(dep.baseAmount, 500_000);
  assert.equal(dep.activationFee, 50_000);
  assert.equal(dep.bankFee, 5_000);
  assert.equal(dep.uniqueCode, 321);
  assert.equal(dep.totalAmount, 555_321);

  const wdMember = calculateWithdrawalBreakdown(1_000_000, 10, 80, 5_000);
  assert.equal(wdMember.feeAmount, 100_000);
  assert.equal(wdMember.bankFee, 5_000);
  assert.equal(wdMember.netAmount, 895_000);
  assert.equal(wdMember.companyFeeShare, 80_000);
  assert.equal(wdMember.developerFeeShare, 20_000);

  // WD Saldo Pengembang: fee admin 0%, bank fee tidak dikreditkan ulang ke Developer
  const wdDev = calculateWithdrawalBreakdown(100_000, 0, 80, 5_000);
  assert.equal(wdDev.feeAmount, 0);
  assert.equal(wdDev.netAmount, 95_000);
  assert.equal(shouldCreditDeveloperBankFee("MEMBER"), true);
  assert.equal(shouldCreditDeveloperBankFee("CYCLE"), true);
  assert.equal(shouldCreditDeveloperBankFee("CONSULTANT"), true);
  assert.equal(shouldCreditDeveloperBankFee("DEVELOPER"), false);
});

test("Webhook constant-time token verification & bank code mapping", () => {
  assert.equal(verifyWebhookTokenConstantTime("secret-123", "secret-123"), true);
  assert.equal(verifyWebhookTokenConstantTime("secret-124", "secret-123"), false);
  assert.equal(verifyWebhookTokenConstantTime("", "secret-123"), false);
  assert.equal(verifyWebhookTokenConstantTime(null, "secret-123"), false);

  assert.equal(mapToGatewayBankCode("Bank BCA"), "BCA");
  assert.equal(mapToGatewayBankCode("Mandiri"), "MANDIRI");
  assert.equal(mapToGatewayBankCode("GoPay"), "GOPAY");
});

test("validateSettingUpdate validates bank fees & gateway toggles", () => {
  assert.deepEqual(validateSettingUpdate("DEPOSIT_BANK_FEE", "5000"), {
    ok: true,
    normalized: "5000",
  });
  assert.equal(validateSettingUpdate("DEPOSIT_BANK_FEE", "-100").ok, false);
  assert.equal(validateSettingUpdate("WD_BANK_FEE", "5000").ok, true);
  assert.equal(validateSettingUpdate("GATEWAY_QRIS_ENABLED", "true").ok, true);
  assert.deepEqual(validateSettingUpdate("GATEWAY_VA_BANKS", "bca, bni, mandiri"), {
    ok: true,
    normalized: "BCA,BNI,MANDIRI",
  });
});

test("Reconciliation balances when depositBankFeeTotal & wdApprovedBankFee are included", () => {
  const rec = computeFinanceReconciliation({
    depositApprovedTotal: 555_321,
    depositBaseTotal: 500_000,
    depositActivationTotal: 50_000,
    depositBankFeeTotal: 5_000,
    depositUniqueCodeTotal: 321,
    wdApprovedGross: 1_000_000,
    wdApprovedFee: 100_000,
    wdApprovedBankFee: 5_000,
    wdApprovedNet: 895_000,
    wdCompanySharePct: 80,
    walletSumTotal: 1_000_000,
    ledgerNetSumTotal: 1_000_000,
    negativeWalletCount: 0,
  });
  assert.equal(rec.depositComponentDiff, 0);
  assert.equal(rec.wdMathDiff, 0);
  assert.equal(rec.isBalanced, true);
});

test("UI labels & gateway security invariants hold", () => {
  assert.equal(formatPaymentMethodLabel("QRIS_AUTO"), "QRIS Otomatis");
  assert.equal(formatPaymentMethodLabel("VA_AUTO"), "Virtual Account Otomatis");
  assert.equal(formatLedgerBucketLabel("DEVELOPER_BANK_FEE"), "Biaya Bank (Pengembang)");
  assert.equal(formatGatewayStatusLabel("PROCESSING", "WITHDRAWAL"), "Diproses gateway");

  const webhookSrc = fs.readFileSync(
    path.resolve("src/app/api/webhooks/xendit/route.ts"),
    "utf8"
  );
  assert.match(webhookSrc, /verifyWebhookTokenConstantTime/);
  assert.match(webhookSrc, /amountRaw !== deposit\.totalAmount/);

  const gwDepSrc = fs.readFileSync(
    path.resolve("src/app/api/deposits/gateway/route.ts"),
    "utf8"
  );
  assert.match(gwDepSrc, /isModuleFrozen\("FREEZE_DEPOSIT"\)/);
});
