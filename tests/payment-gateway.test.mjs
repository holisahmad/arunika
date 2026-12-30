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
  resolveSelectedGatewayProvider,
  verifyWebhookTokenConstantTime,
} from "../src/lib/payment-gateway.ts";
import {
  atcGatewayAdapter,
  getAtcReadiness,
  mapAtcDepositStatus,
  mapAtcDisbursementStatus,
} from "../src/lib/payment-gateway-atc.ts";
import { buildFinanceCsv } from "../src/lib/finance-helpers.ts";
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

test("ATC adapter framework stays fail-closed until docs & credentials ready and isolates CSV providers", async () => {
  const prevProvider = process.env.PAYMENT_GATEWAY_PROVIDER;
  const prevReady = process.env.ATC_ENDPOINTS_READY;
  try {
    delete process.env.PAYMENT_GATEWAY_PROVIDER;
    assert.equal(resolveSelectedGatewayProvider(), null);

    process.env.PAYMENT_GATEWAY_PROVIDER = "atc";
    process.env.ATC_ENDPOINTS_READY = "false";
    assert.equal(resolveSelectedGatewayProvider(), "atc");
    const readiness = getAtcReadiness();
    assert.equal(readiness.ready, false);

    // ATC tidak boleh membuat transaksi palsu saat belum siap
    await assert.rejects(
      () =>
        atcGatewayAdapter.createQrisCharge({
          externalId: "DEP-ATC-TEST-1",
          amount: 555000,
          expiresAt: new Date(Date.now() + 3600_000),
        }),
      /belum aktif/i
    );
    const disbRes = await atcGatewayAdapter.createDisbursement({
      externalId: "WD-ATC-TEST-1",
      bankName: "BCA",
      accountNumber: "1234567890",
      accountHolderName: "Uji",
      amount: 100000,
      description: "Test",
    });
    assert.equal(disbRes.ok, false);

    // Mapping status tidak dikenal wajib tidak mengaktifkan deposit / menyelesaikan WD
    assert.equal(mapAtcDepositStatus("UNKNOWN_XYZ"), "PENDING");
    assert.equal(mapAtcDepositStatus("PAID"), "PAID");
    assert.equal(mapAtcDisbursementStatus("UNKNOWN_XYZ"), "PROCESSING");
    assert.equal(mapAtcDisbursementStatus("COMPLETED"), "COMPLETED");

    // Webhook ATC fail-closed saat belum siap
    assert.equal(
      atcGatewayAdapter.verifyWebhook({
        headers: new Headers({ "x-atc-signature": "any" }),
        rawBody: '{"status":"PAID"}',
      }),
      false
    );

    const atcWebhookSrc = fs.readFileSync(
      path.resolve("src/app/api/webhooks/atc/route.ts"),
      "utf8"
    );
    assert.match(atcWebhookSrc, /verifyWebhook/);
    assert.match(atcWebhookSrc, /status:\s*503/);
    assert.match(atcWebhookSrc, /status:\s*401/);

    // CSV keuangan memisahkan provider tanpa membocorkan kolom Developer ke COMPANY_MAIN
    const csvComp = buildFinanceCsv(
      [
        {
          kind: "DEPOSIT",
          id: "d-atc",
          createdAt: "2026-12-30T00:00:00.000Z",
          username: "uji",
          fullName: "Uji",
          city: "Jakarta",
          status: "APPROVED",
          sourceOrMethod: "QRIS_AUTO",
          provider: "atc",
          grossAmount: 500000,
          feeAmount: 0,
          netAmount: 500000,
        },
      ],
      "COMPANY_MAIN"
    );
    assert.ok(csvComp.includes("Provider"));
    assert.ok(csvComp.includes("ATC via SIP"));
    assert.equal(csvComp.includes("Komponen Aktivasi"), false);
  } finally {
    if (prevProvider === undefined) delete process.env.PAYMENT_GATEWAY_PROVIDER;
    else process.env.PAYMENT_GATEWAY_PROVIDER = prevProvider;
    if (prevReady === undefined) delete process.env.ATC_ENDPOINTS_READY;
    else process.env.ATC_ENDPOINTS_READY = prevReady;
  }
});
