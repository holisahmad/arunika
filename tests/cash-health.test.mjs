import assert from "node:assert/strict";
import test from "node:test";
import {
  evaluateCashCoverageRatio,
  evaluatePromoQueueShare,
  evaluateSnapshotFreshness,
  parseRealBankSnapshot,
} from "../src/lib/cash-health.ts";

test("evaluateCashCoverageRatio mengklasifikasikan Aman >= 1.15x, Waspada 1.05x-<1.15x, Kritis < 1.05x", () => {
  assert.equal(evaluateCashCoverageRatio(null, 1_000_000).level, "BELUM_ADA");
  assert.equal(evaluateCashCoverageRatio(500_000, 0).level, "AMAN");

  const safe = evaluateCashCoverageRatio(1_150_000, 1_000_000);
  assert.equal(safe.level, "AMAN");
  assert.equal(safe.ratioLabel, "1.15x");

  const warn = evaluateCashCoverageRatio(1_050_000, 1_000_000);
  assert.equal(warn.level, "WASPADA");
  assert.equal(warn.ratioLabel, "1.05x");

  const critical = evaluateCashCoverageRatio(1_040_000, 1_000_000);
  assert.equal(critical.level, "KRITIS");
  assert.equal(critical.ratioLabel, "1.04x");
});

test("evaluateSnapshotFreshness mendeteksi snapshot belum ada, segar, dan basi (> 24 jam)", () => {
  const now = Date.parse("2026-12-29T12:00:00.000Z");
  assert.equal(evaluateSnapshotFreshness(null, 24, now).isStale, true);

  const fresh = evaluateSnapshotFreshness("2026-12-29T10:00:00.000Z", 24, now);
  assert.equal(fresh.isStale, false);
  assert.equal(fresh.ageHours, 2);

  const stale = evaluateSnapshotFreshness("2026-12-28T06:00:00.000Z", 24, now);
  assert.equal(stale.isStale, true);
  assert.equal(stale.ageHours, 30);
});

test("evaluatePromoQueueShare menandai peringatan pada porsi promosi >= 30%", () => {
  const ok = evaluatePromoQueueShare(2, 10);
  assert.equal(ok.sharePct, 20);
  assert.equal(ok.isWarning, false);

  const warn = evaluatePromoQueueShare(3, 10);
  assert.equal(warn.sharePct, 30);
  assert.equal(warn.isWarning, true);
});

test("parseRealBankSnapshot memvalidasi JSON dengan aman", () => {
  assert.equal(parseRealBankSnapshot(null), null);
  assert.equal(parseRealBankSnapshot("{bad"), null);
  const parsed = parseRealBankSnapshot(
    JSON.stringify({
      amount: 150000000,
      note: "Cek mutasi BCA",
      updatedAt: "2026-12-29T12:00:00.000Z",
      updatedByUsername: "dev",
    })
  );
  assert.equal(parsed?.amount, 150000000);
  assert.equal(parsed?.updatedByUsername, "dev");
});
