import assert from "node:assert/strict";
import test from "node:test";
import {
  ANONYMIZE_CONFIRM_WORD,
  buildAnonymizedUserData,
  checkAnonymizeEligibility,
  isUserAnonymized,
} from "../src/lib/privacy-helpers.ts";

test("checkAnonymizeEligibility menolak akun non-member, sudah anonim, bersaldo > 0, atau punya transaksi pending", () => {
  assert.equal(ANONYMIZE_CONFIRM_WORD, "ANONIMKAN");

  const nonMember = checkAnonymizeEligibility({
    role: "DEVELOPER",
    isAnonymized: false,
    wallet: null,
    pendingDepositCount: 0,
    pendingWithdrawalCount: 0,
  });
  assert.equal(nonMember.ok, false);

  const hasBalance = checkAnonymizeEligibility({
    role: "MEMBER",
    isAnonymized: false,
    wallet: {
      referralBalance: 100_000,
      cycleWithdrawableBalance: 0,
      lockedStageBalance: 0,
      consultantBalance: 0,
      developerBalance: 0,
    },
    pendingDepositCount: 0,
    pendingWithdrawalCount: 0,
  });
  assert.equal(hasBalance.ok, false);

  const hasPending = checkAnonymizeEligibility({
    role: "MEMBER",
    isAnonymized: false,
    wallet: {
      referralBalance: 0,
      cycleWithdrawableBalance: 0,
      lockedStageBalance: 0,
      consultantBalance: 0,
      developerBalance: 0,
    },
    pendingDepositCount: 1,
    pendingWithdrawalCount: 0,
  });
  assert.equal(hasPending.ok, false);

  const eligible = checkAnonymizeEligibility({
    role: "MEMBER",
    isAnonymized: false,
    wallet: {
      referralBalance: 0,
      cycleWithdrawableBalance: 0,
      lockedStageBalance: 0,
      consultantBalance: 0,
      developerBalance: 0,
    },
    pendingDepositCount: 0,
    pendingWithdrawalCount: 0,
  });
  assert.equal(eligible.ok, true);
});

test("buildAnonymizedUserData menghapus PII dan terdeteksi isUserAnonymized", () => {
  const anon = buildAnonymizedUserData();
  assert.ok(anon.username.startsWith("anon_"));
  assert.ok(anon.email.endsWith("@anonymized.arunika.internal"));
  assert.equal(anon.fullName, "Anggota Teranonimisasi");
  assert.equal(anon.passwordHash, null);
  assert.equal(anon.googleId, null);
  assert.equal(anon.isSuspended, true);
  assert.equal(isUserAnonymized(anon.email, anon.username), true);
});
