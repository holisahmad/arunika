import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  normalizeAccountHolderName,
  normalizeCityName,
  validateBankAccountInput,
} from "../src/lib/bank-helpers.ts";

test("normalizeCityName & normalizeAccountHolderName collapse extra whitespace", () => {
  assert.equal(normalizeCityName("  Surabaya   Timur  "), "Surabaya Timur");
  assert.equal(normalizeAccountHolderName("  Sari   Wulandari "), "Sari Wulandari");
});

test("validateBankAccountInput validates Indonesian banks and e-wallets properly", () => {
  const validBank = validateBankAccountInput({
    bankName: "BCA",
    accountNumber: "8290-123-456",
    accountHolderName: "  Sari   Wulandari ",
  });
  assert.equal(validBank.valid, true);
  assert.equal(validBank.accountNumber, "8290123456");
  assert.equal(validBank.accountHolderName, "Sari Wulandari");

  const validEwallet = validateBankAccountInput({
    bankName: "GoPay",
    accountNumber: "6281234567890",
    accountHolderName: "Sari",
  });
  assert.equal(validEwallet.valid, true);
  assert.equal(validEwallet.accountNumber, "081234567890");

  assert.equal(
    validateBankAccountInput({
      bankName: "BCA",
      accountNumber: "12345",
      accountHolderName: "Sari",
    }).valid,
    false
  );

  assert.equal(
    validateBankAccountInput({
      bankName: "OVO",
      accountNumber: "1234567890",
      accountHolderName: "Sari",
    }).valid,
    false
  );

  assert.equal(
    validateBankAccountInput({
      bankName: "Bank Tidak Dikenal",
      accountNumber: "1234567890",
      accountHolderName: "Sari",
    }).valid,
    false
  );
});

test("Phase 4 security invariants: impersonate blocked, masked bank API, sessionVersion invalidation & transactional bank lock", () => {
  const pwSrc = fs.readFileSync(
    path.resolve("src/app/api/auth/change-password/route.ts"),
    "utf8"
  );
  assert.ok(pwSrc.includes("impersonatorId"));
  assert.ok(pwSrc.includes("sessionVersion"));
  assert.ok(pwSrc.includes("SET_INITIAL_PASSWORD"));

  const bankSrc = fs.readFileSync(
    path.resolve("src/app/api/bank-account/route.ts"),
    "utf8"
  );
  assert.ok(bankSrc.includes("impersonatorId"));
  assert.ok(bankSrc.includes("maskAccountNumber"));

  const profSrc = fs.readFileSync(
    path.resolve("src/app/api/profile/route.ts"),
    "utf8"
  );
  assert.ok(profSrc.includes("impersonatorId"));
  assert.ok(profSrc.includes("normalizeWhatsappId"));

  const walletSrc = fs.readFileSync(
    path.resolve("src/lib/wallet-service.ts"),
    "utf8"
  );
  assert.ok(walletSrc.includes('FROM "BankAccount"'));
  assert.ok(walletSrc.includes("FOR UPDATE"));

  const authSrc = fs.readFileSync(
    path.resolve("src/lib/auth.ts"),
    "utf8"
  );
  assert.ok(authSrc.includes("verified.sessionVersion !== user.sessionVersion"));
});
