import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import {
  getWaVerificationLabel,
  hasFinalReferralUsername,
} from "../src/lib/auth-helpers.ts";
import { buildOnboardingChecklist } from "../src/lib/member-onboarding.ts";

test("hasFinalReferralUsername membedakan akun manual, legacy password, dan Google-only", () => {
  // Akun dengan manualLoginId aktif selalu punya username final
  assert.equal(
    hasFinalReferralUsername({
      manualLoginId: "sari@myfifoglobal.com",
      hasPassword: true,
      hasGoogle: true,
    }),
    true
  );
  // Google-only tanpa manualLoginId dan tanpa password tidak punya username final
  assert.equal(
    hasFinalReferralUsername({
      manualLoginId: null,
      hasPassword: false,
      hasGoogle: true,
    }),
    false
  );
  assert.equal(
    hasFinalReferralUsername({
      manualLoginId: null,
      passwordHash: null,
      googleId: "google-sub-123",
    }),
    false
  );
  // Akun legacy password (belum backfill manualLoginId) tetap punya link referral kompatibel
  assert.equal(
    hasFinalReferralUsername({
      manualLoginId: null,
      hasPassword: true,
      hasGoogle: false,
    }),
    true
  );
});

test("getWaVerificationLabel jujur soal status OTP WhatsApp", () => {
  assert.equal(
    getWaVerificationLabel("", null),
    "Nomor WhatsApp belum terisi"
  );
  assert.equal(
    getWaVerificationLabel("6281234567890", null),
    "Nomor WhatsApp terisi, belum terverifikasi OTP"
  );
  assert.equal(
    getWaVerificationLabel("6281234567890", "2027-01-01T10:00:00.000Z"),
    "Nomor WhatsApp terverifikasi OTP"
  );
});

test("buildOnboardingChecklist tidak mengklaim WA terverifikasi bila waVerifiedAt kosong", () => {
  const res = buildOnboardingChecklist({
    city: "Surabaya",
    waNumber: "6281234567890",
    waVerifiedAt: null,
    hasLockedBank: false,
    hasReadEbook: false,
    cycleNumber: 1,
    cycleStatus: "REGISTERED_UNPAID",
    currentStage: 0,
    filledSlots: 0,
    hasPendingDeposit: false,
    hasRejectedDeposit: false,
    paidReferralCount: 0,
    totalReferralCount: 0,
    hasSharedReferral: false,
    readyWdTotal: 0,
    isWdFrozen: false,
  });
  const profileItem = res.items.find((i) => i.id === "profile");
  assert.ok(profileItem);
  assert.equal(profileItem.done, true);
  assert.equal(
    profileItem.description,
    "Nomor WhatsApp terisi, belum terverifikasi OTP."
  );
});

test("Fase 4 invariants: /r/[username], marketing, dan profil menjaga privasi & username final", () => {
  const rPage = fs.readFileSync(
    path.resolve("src/app/r/[username]/page.tsx"),
    "utf8"
  );
  assert.match(rPage, /hasFinalReferralUsername/);
  assert.match(rPage, /accountType === "PROMO"/);
  assert.match(rPage, /user\.isSuspended/);
  assert.match(rPage, /BRAND_CONFIG\.name/);
  assert.equal(/\bemail:\s*true\b/.test(rPage), false);
  assert.equal(/\bgoogleEmail:\s*true\b/.test(rPage), false);

  const mktApi = fs.readFileSync(
    path.resolve("src/app/api/marketing/route.ts"),
    "utf8"
  );
  assert.match(mktApi, /hasFinalUsername/);
  assert.match(mktApi, /hasFinalReferralUsername/);

  const mktPage = fs.readFileSync(
    path.resolve("src/app/marketing/page.tsx"),
    "utf8"
  );
  assert.match(mktPage, /Link referral username belum dibuat/);
  assert.match(mktPage, /hasFinalUsername/);

  const profileTab = fs.readFileSync(
    path.resolve("src/components/dashboard/ProfileTab.tsx"),
    "utf8"
  );
  assert.match(profileTab, /Checklist kelengkapan profil/);
  assert.match(profileTab, /Link referral username belum dibuat/);
  assert.match(profileTab, /getWaVerificationLabel/);
});
