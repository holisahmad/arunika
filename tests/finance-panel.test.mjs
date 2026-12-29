import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  buildFinanceCsv,
  canAccessFinancePanel,
  canApproveFinanceQueue,
  classifyQueueAgeBucket,
  computeFinanceReconciliation,
  isLargeFinanceAmount,
  resolveFinancePeriodRange,
} from "../src/lib/finance-helpers.ts";

test("canAccessFinancePanel and canApproveFinanceQueue enforce role boundaries", () => {
  assert.equal(canAccessFinancePanel("COMPANY_MAIN"), true);
  assert.equal(canAccessFinancePanel("ADMIN_MEMBER"), true);
  assert.equal(canAccessFinancePanel("DEVELOPER"), true);
  assert.equal(canAccessFinancePanel("CONSULTANT"), false);
  assert.equal(canAccessFinancePanel("MEMBER"), false);

  assert.equal(canApproveFinanceQueue("COMPANY_MAIN"), false);
  assert.equal(canApproveFinanceQueue("ADMIN_MEMBER"), true);
  assert.equal(canApproveFinanceQueue("DEVELOPER"), true);
});

test("resolveFinancePeriodRange resolves today, 7d, 30d, all, and custom ranges", () => {
  const now = new Date("2026-12-29T12:00:00.000Z");
  const today = resolveFinancePeriodRange("today", null, null, now);
  assert.ok(today.start && today.end);
  assert.equal(today.label, "Hari ini");

  const d7 = resolveFinancePeriodRange("7d", null, null, now);
  assert.ok(d7.start && d7.end && d7.start < d7.end);

  const all = resolveFinancePeriodRange("all", null, null, now);
  assert.equal(all.start, null);
  assert.equal(all.end, null);

  const custom = resolveFinancePeriodRange("custom", "2026-12-01", "2026-12-29", now);
  assert.ok(custom.start && custom.end);
  assert.equal(custom.label, "2026-12-01 s.d. 2026-12-29");
});

test("classifyQueueAgeBucket and isLargeFinanceAmount categorize queue priorities accurately", () => {
  const now = new Date("2026-12-29T12:00:00.000Z");
  assert.equal(classifyQueueAgeBucket(new Date("2026-12-29T11:30:00.000Z"), now).bucket, "lt1h");
  assert.equal(classifyQueueAgeBucket(new Date("2026-12-29T09:00:00.000Z"), now).bucket, "1to6h");
  assert.equal(classifyQueueAgeBucket(new Date("2026-12-29T00:00:00.000Z"), now).bucket, "6to24h");
  const stale = classifyQueueAgeBucket(new Date("2026-12-28T06:00:00.000Z"), now);
  assert.equal(stale.bucket, "gt24h");
  assert.equal(stale.isStale, true);

  assert.equal(isLargeFinanceAmount("DEPOSIT", 600000), true);
  assert.equal(isLargeFinanceAmount("DEPOSIT", 550123), false);
  assert.equal(isLargeFinanceAmount("WITHDRAWAL", 1000000), true);
  assert.equal(isLargeFinanceAmount("WITHDRAWAL", 100000), false);
});

test("computeFinanceReconciliation detects balanced vs mismatched ledgers", () => {
  const balanced = computeFinanceReconciliation({
    depositApprovedTotal: 550321,
    depositBaseTotal: 500000,
    depositActivationTotal: 50000,
    depositUniqueCodeTotal: 321,
    wdApprovedGross: 100000,
    wdApprovedFee: 10000,
    wdApprovedNet: 90000,
    wdCompanySharePct: 80,
    walletSumTotal: 450000,
    ledgerNetSumTotal: 450000,
    negativeWalletCount: 0,
  });
  assert.equal(balanced.isBalanced, true);
  assert.equal(balanced.statusLabel, "Seimbang");
  assert.equal(balanced.companyWdFeeShare, 8000);
  assert.equal(balanced.developerWdFeeShare, 2000);

  const mismatched = computeFinanceReconciliation({
    depositApprovedTotal: 550321,
    depositBaseTotal: 500000,
    depositActivationTotal: 50000,
    depositUniqueCodeTotal: 321,
    wdApprovedGross: 100000,
    wdApprovedFee: 10000,
    wdApprovedNet: 90000,
    wdCompanySharePct: 80,
    walletSumTotal: 460000,
    ledgerNetSumTotal: 450000,
    negativeWalletCount: 0,
  });
  assert.equal(mismatched.isBalanced, false);
  assert.equal(mismatched.statusLabel, "Selisih");
  assert.equal(mismatched.walletVsLedgerDiff, 10000);
});

test("buildFinanceCsv isolates developer columns and neutralizes CSV formula injection", () => {
  const rows = [
    {
      kind: "DEPOSIT",
      id: "dep-1",
      createdAt: "2026-12-29T05:00:00.000Z",
      username: "budi",
      fullName: "=cmd|' /C calc'!A0",
      city: "Surabaya",
      status: "APPROVED",
      sourceOrMethod: "TRANSFER_MANUAL",
      grossAmount: 500000,
      feeAmount: 0,
      netAmount: 500000,
      baseAmount: 500000,
      activationFee: 50000,
      uniqueCode: 321,
    },
  ];

  const companyCsv = buildFinanceCsv(rows, "COMPANY_MAIN");
  assert.equal(companyCsv.includes("Komponen Aktivasi"), false);
  assert.equal(companyCsv.includes("Kode Unik"), false);
  assert.ok(companyCsv.includes("'=cmd|"));

  const devCsv = buildFinanceCsv(rows, "DEVELOPER");
  assert.ok(devCsv.includes("Komponen Aktivasi"));
  assert.ok(devCsv.includes("Kode Unik"));
});

test("API /api/corporate/finance enforces role access and guards developer metrics", () => {
  const src = fs.readFileSync(
    path.join(process.cwd(), "src/app/api/corporate/finance/route.ts"),
    "utf8"
  );
  assert.match(src, /UserRole\.COMPANY_MAIN/);
  assert.match(src, /UserRole\.ADMIN_MEMBER/);
  assert.match(src, /UserRole\.DEVELOPER/);
  assert.match(src, /isDeveloper\s*\?/);
  assert.match(src, /take:\s*300/);
  assert.match(src, /pendingQueueMeta/);
});

test("Scale & reader invariants: async ebook page read and directory @prefix search", () => {
  const readerSrc = fs.readFileSync(
    path.join(process.cwd(), "src/app/api/ebooks/[id]/pages/[page]/route.ts"),
    "utf8"
  );
  assert.match(readerSrc, /fs\.promises\.readFile/);
  assert.equal(readerSrc.includes("readFileSync"), false);
  assert.match(readerSrc, /if-none-match/);

  const membersSrc = fs.readFileSync(
    path.join(process.cwd(), "src/app/api/admin/members/route.ts"),
    "utf8"
  );
  assert.match(membersSrc, /startsWith\("@"\)/);
  assert.match(membersSrc, /slice\(0,\s*64\)/);
});
