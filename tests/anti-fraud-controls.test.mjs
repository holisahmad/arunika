import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  LARGE_WD_THRESHOLD,
  buildRiskSignals,
  computeProofSha256,
  evaluateWithdrawalApprovalStep,
  isNewAccountWithinDays,
  normalizeBankAccountDigits,
  requiresMakerChecker,
} from "../src/lib/anti-fraud.ts";

test("normalizeBankAccountDigits and computeProofSha256 work consistently", () => {
  assert.equal(normalizeBankAccountDigits("1234-5678 90"), "1234567890");
  const h1 = computeProofSha256(Buffer.from("same-image-bytes"));
  const h2 = computeProofSha256(Buffer.from("same-image-bytes"));
  const h3 = computeProofSha256(Buffer.from("other-image-bytes"));
  assert.equal(h1.length, 64);
  assert.equal(h1, h2);
  assert.notEqual(h1, h3);
});

test("evaluateWithdrawalApprovalStep enforces 2-person maker-checker at Rp2.000.000+", () => {
  assert.equal(LARGE_WD_THRESHOLD, 2_000_000);
  assert.equal(requiresMakerChecker(1_999_000), false);
  assert.equal(requiresMakerChecker(2_000_000), true);

  // Pemilik WD ditolak
  assert.deepEqual(
    evaluateWithdrawalApprovalStep({
      grossAmount: 500_000,
      ownerId: "u1",
      actorId: "u1",
      firstCheckedById: null,
    }),
    { ok: false, error: "Tidak dapat menyetujui pengajuan WD akun sendiri." }
  );

  // Di bawah 2 juta langsung final
  assert.deepEqual(
    evaluateWithdrawalApprovalStep({
      grossAmount: 1_500_000,
      ownerId: "u1",
      actorId: "admin1",
      firstCheckedById: null,
    }),
    { ok: true, step: "FINAL_APPROVE" }
  );

  // >= 2 juta pertama kali -> FIRST_CHECK
  assert.deepEqual(
    evaluateWithdrawalApprovalStep({
      grossAmount: 2_000_000,
      ownerId: "u1",
      actorId: "admin1",
      firstCheckedById: null,
    }),
    { ok: true, step: "FIRST_CHECK" }
  );

  // >= 2 juta orang yang sama tidak bisa final
  const sameChecker = evaluateWithdrawalApprovalStep({
    grossAmount: 2_000_000,
    ownerId: "u1",
    actorId: "admin1",
    firstCheckedById: "admin1",
  });
  assert.equal(sameChecker.ok, false);

  // >= 2 juta orang berbeda -> FINAL_APPROVE
  assert.deepEqual(
    evaluateWithdrawalApprovalStep({
      grossAmount: 2_000_000,
      ownerId: "u1",
      actorId: "dev1",
      firstCheckedById: "admin1",
    }),
    { ok: true, step: "FINAL_APPROVE" }
  );
});

test("buildRiskSignals & isNewAccountWithinDays produce Indonesian badges", () => {
  const badges = buildRiskSignals({
    reusedProof: true,
    duplicateWa: true,
    duplicateBank: true,
    requiresSecondApproval: true,
    newAccountLargeWd: true,
  });
  assert.equal(badges.length, 5);
  assert.ok(badges.every((b) => b.label.length > 0 && !/[A-Z_]{4,}/.test(b.label)));
  assert.equal(isNewAccountWithinDays(new Date(Date.now() - 2 * 86400000), 7), true);
  assert.equal(isNewAccountWithinDays(new Date(Date.now() - 10 * 86400000), 7), false);
});

test("Security invariants: duplicate WA/bank/proof guards & impersonate Secure cookie exist", () => {
  const regSrc = fs.readFileSync(path.resolve("src/app/api/auth/register/route.ts"), "utf8");
  const googleSrc = fs.readFileSync(path.resolve("src/app/api/auth/google/route.ts"), "utf8");
  const profSrc = fs.readFileSync(path.resolve("src/app/api/profile/route.ts"), "utf8");
  const depSrc = fs.readFileSync(path.resolve("src/app/api/deposits/route.ts"), "utf8");
  const walletSrc = fs.readFileSync(path.resolve("src/lib/wallet-service.ts"), "utf8");
  const ctrlSrc = fs.readFileSync(path.resolve("src/app/api/admin/controls/route.ts"), "utf8");

  assert.match(regSrc, /waNumber:\s*waCheck\.normalized/);
  assert.match(googleSrc, /waNumber:\s*waCheck\.normalized/);
  assert.match(profSrc, /waNumber:\s*waCheck\.normalized/);
  assert.match(depSrc, /computeProofSha256/);
  assert.match(depSrc, /proofHash/);
  assert.match(walletSrc, /normalizeBankAccountDigits/);
  assert.match(walletSrc, /evaluateWithdrawalApprovalStep/);

  const impStartIdx = ctrlSrc.indexOf('data.action === "IMPERSONATE_START"');
  assert.ok(impStartIdx > 0);
  const impBlock = ctrlSrc.slice(impStartIdx, impStartIdx + 1800);
  assert.match(impBlock, /secure:\s*process\.env\.NODE_ENV === "production"/);
});
