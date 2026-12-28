import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  CYCLE_STATUS_OPTIONS,
  computeWalletSummary,
  formatCycleStatusId,
  isWithinRecentDays,
  maskAccountNumber,
  mergeAndSortActivities,
} from "../src/lib/dashboard-helpers.ts";

test("CYCLE_STATUS_OPTIONS and formatCycleStatusId cover all 8 Prisma CycleStatus enum values", () => {
  const expectedKeys = [
    "REGISTERED_UNPAID",
    "STAGE_1_ACTIVE",
    "STAGE_1_QUALIFIED",
    "STAGE_2_ACTIVE",
    "STAGE_2_QUALIFIED",
    "STAGE_3_ACTIVE",
    "STAGE_3_COMPLETED",
    "RESET_AWAITING_DEPOSIT",
  ];
  assert.deepEqual(
    CYCLE_STATUS_OPTIONS.map((o) => o.key),
    expectedKeys
  );
  for (const key of expectedKeys) {
    const label = formatCycleStatusId(key);
    assert.ok(label.length > 0);
    assert.notEqual(label, key);
  }
  assert.equal(formatCycleStatusId("STAGE_3_COMPLETED"), "Siklus Tahap 3 Selesai");
});

test("computeWalletSummary includes consultantBalance only for CONSULTANT", () => {
  const wallet = {
    cycleWithdrawableBalance: 1_000_000,
    referralBalance: 200_000,
    lockedStageBalance: 1_000_000,
    consultantBalance: 500_000,
  };

  const member = computeWalletSummary(wallet, "MEMBER");
  assert.equal(member.isConsultant, false);
  assert.equal(member.consultantBal, 0);
  assert.equal(member.readyWdTotal, 1_200_000);
  assert.equal(member.totalBal, 2_200_000);

  const consultant = computeWalletSummary(wallet, "CONSULTANT");
  assert.equal(consultant.isConsultant, true);
  assert.equal(consultant.consultantBal, 500_000);
  assert.equal(consultant.readyWdTotal, 1_700_000);
  assert.equal(consultant.totalBal, 2_700_000);
});

test("mergeAndSortActivities merges deposits and withdrawals in descending chronological order", () => {
  const acts = mergeAndSortActivities(
    {
      deposits: [
        { id: "d1", status: "APPROVED", createdAt: "2026-12-10T10:00:00.000Z" },
        { id: "d2", status: "PENDING", createdAt: "2026-12-20T10:00:00.000Z" },
      ],
      withdrawals: [
        { id: "w1", status: "APPROVED", createdAt: "2026-12-15T10:00:00.000Z" },
      ],
    },
    4
  );
  assert.deepEqual(
    acts.map((a) => a.id),
    ["dep-d2", "wd-w1", "dep-d1"]
  );
});

test("maskAccountNumber hides full account digits and isWithinRecentDays checks 30-day window", () => {
  assert.equal(maskAccountNumber("8290123456"), "•••• 3456");
  assert.equal(maskAccountNumber("1234"), "1234");
  const now = new Date("2026-12-28T12:00:00.000Z").getTime();
  assert.equal(isWithinRecentDays("2026-12-20T12:00:00.000Z", 30, now), true);
  assert.equal(isWithinRecentDays("2026-10-01T12:00:00.000Z", 30, now), false);
});

test("Dashboard payload excludes sensitive proofImageUrl/bankSnapshotJson and notifications isolate internal notes & CLOSED tickets", () => {
  const dashSrc = fs.readFileSync(
    path.resolve("src/app/api/member/dashboard/route.ts"),
    "utf8"
  );
  assert.equal(dashSrc.includes("proofImageUrl"), false);
  assert.ok(dashSrc.includes("maskedBankLabel: maskBankSnapshot"));
  assert.ok(dashSrc.includes("maskAccountNumber"));

  const notifSrc = fs.readFileSync(
    path.resolve("src/app/api/notifications/route.ts"),
    "utf8"
  );
  assert.ok(notifSrc.includes("isInternal: false"));
  assert.ok(notifSrc.includes("CLOSED"));
});
