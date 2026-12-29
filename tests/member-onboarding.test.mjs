import test from "node:test";
import assert from "node:assert/strict";
import {
  buildMemberJourneySummary,
  buildOnboardingChecklist,
  mergeMemberActivities,
} from "../src/lib/member-onboarding.ts";

test("buildOnboardingChecklist tracks relevant steps and marks allCompleted when finished", () => {
  const fresh = buildOnboardingChecklist({
    city: "",
    waNumber: "",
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

  assert.equal(fresh.totalCount, 6);
  assert.equal(fresh.completedCount, 0);
  assert.equal(fresh.allCompleted, false);

  const completed = buildOnboardingChecklist({
    city: "Surabaya",
    waNumber: "6281234567890",
    hasLockedBank: true,
    hasReadEbook: true,
    cycleNumber: 1,
    cycleStatus: "STAGE_1_ACTIVE",
    currentStage: 1,
    filledSlots: 2,
    hasPendingDeposit: false,
    hasRejectedDeposit: false,
    paidReferralCount: 1,
    totalReferralCount: 1,
    hasSharedReferral: false, // inferred true from paidReferralCount >= 1
    readyWdTotal: 100000,
    isWdFrozen: false,
  });

  assert.equal(completed.completedCount, 6);
  assert.equal(completed.allCompleted, true);
});

test("buildMemberJourneySummary answers where am I, what happened, and next step accurately", () => {
  const unpaid = buildMemberJourneySummary({
    city: "Bandung",
    waNumber: "628111222333",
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
  assert.match(unpaid.whereAmI, /Belum Aktivasi/);
  assert.equal(unpaid.nextStep.actionType, "deposit");

  const pending = buildMemberJourneySummary({
    city: "Bandung",
    waNumber: "628111222333",
    hasLockedBank: false,
    hasReadEbook: false,
    cycleNumber: 1,
    cycleStatus: "REGISTERED_UNPAID",
    currentStage: 0,
    filledSlots: 0,
    hasPendingDeposit: true,
    hasRejectedDeposit: false,
    paidReferralCount: 0,
    totalReferralCount: 0,
    hasSharedReferral: false,
    readyWdTotal: 0,
    isWdFrozen: false,
  });
  assert.match(pending.whereAmI, /Menunggu Verifikasi/);
  assert.equal(pending.nextStep.actionType, "deposit");

  const readyWd = buildMemberJourneySummary({
    city: "Bandung",
    waNumber: "628111222333",
    hasLockedBank: true,
    hasReadEbook: true,
    cycleNumber: 1,
    cycleStatus: "STAGE_1_ACTIVE",
    currentStage: 1,
    filledSlots: 3,
    hasPendingDeposit: false,
    hasRejectedDeposit: false,
    paidReferralCount: 1,
    totalReferralCount: 1,
    hasSharedReferral: true,
    readyWdTotal: 150000,
    isWdFrozen: false,
  });
  assert.equal(readyWd.nextStep.actionType, "wallet");
});

test("mergeMemberActivities merges all sources and sorts strictly newest-first", () => {
  const merged = mergeMemberActivities(
    {
      deposits: [
        {
          id: "d1",
          status: "APPROVED",
          totalAmount: 550123,
          createdAt: "2026-12-28T08:00:00.000Z",
        },
      ],
      withdrawals: [
        {
          id: "w1",
          status: "PENDING",
          grossAmount: 100000,
          createdAt: "2026-12-29T09:00:00.000Z",
        },
      ],
      ledgerEntries: [
        {
          id: "l1",
          amount: 100000,
          description: "Bonus referral langsung",
          createdAt: "2026-12-29T10:00:00.000Z",
        },
        {
          id: "l2",
          amount: -100000,
          description: "Hold WD",
          createdAt: "2026-12-29T11:00:00.000Z",
        },
      ],
      readLogs: [
        {
          ebookId: "e1",
          title: "Panduan Dasar",
          lastPageReached: 5,
          totalPages: 20,
          lastReadAt: "2026-12-29T12:00:00.000Z",
        },
      ],
    },
    10
  );

  // Negative ledger entry (-100000) is excluded, remaining 4 sorted newest first:
  assert.equal(merged.length, 4);
  assert.equal(merged[0].category, "ebook");
  assert.equal(merged[1].category, "ledger");
  assert.equal(merged[2].category, "withdrawal");
  assert.equal(merged[3].category, "deposit");
});
