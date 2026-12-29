import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import test from "node:test";
import {
  PROMO_MAX_ACCOUNTS_PER_BATCH,
  PROMO_MAX_PROGRAM_ACCOUNTS,
  PROMO_MAX_BUDGET_RATIO,
  computePromoPerAccountCost,
  simulatePromoBudget,
  generateNaturalPromoIdentity,
  formatPromoBatchStatusLabel,
  formatPromoWorkerStatusLabel,
  splitPromoIntoSubBatches,
} from "../src/lib/promo-helpers.ts";
import { LEDGER_BUCKET_LABELS } from "../src/lib/ui-labels.ts";
import {
  LARGE_WD_THRESHOLD,
  evaluateWithdrawalApprovalStep,
} from "../src/lib/anti-fraud.ts";

test("Batas anggaran promosi kumulatif maksimal 10% kas bebas setelah cadangan WD", () => {
  assert.equal(PROMO_MAX_BUDGET_RATIO, 0.1);
  const perAccount = computePromoPerAccountCost(5000);
  assert.equal(perAccount, 555999);

  const simOk = simulatePromoBudget({
    companyFreeCash: 20_000_000,
    wdReserve: 2_000_000,
    activePromoUsed: 0,
    depositBankFee: 5000,
    requestedCount: 3,
  });
  assert.equal(simOk.freeCashAfterReserve, 18_000_000);
  assert.equal(simOk.budgetLimit10Pct, 1_800_000);
  assert.equal(simOk.maxRecommendedAccounts, 3);
  assert.equal(simOk.withinBudget, true);

  const simOver = simulatePromoBudget({
    companyFreeCash: 20_000_000,
    wdReserve: 2_000_000,
    activePromoUsed: 1_200_000,
    depositBankFee: 5000,
    requestedCount: 2,
  });
  assert.equal(simOver.remainingBudget, 600_000);
  assert.equal(simOver.maxRecommendedAccounts, 1);
  assert.equal(simOver.withinBudget, false);
});

test("Generator identitas akun promosi menghasilkan nama Indonesia natural dan variatif", () => {
  const seenUsernames = new Set();
  const seenNames = new Set();
  for (let i = 0; i < 20; i++) {
    const id = generateNaturalPromoIdentity(i);
    assert.ok(id.fullName.length >= 6);
    assert.ok(!/user\d+|promo|dummy|test/i.test(id.fullName));
    assert.ok(!/user\d+|promo|dummy|test/i.test(id.username));
    assert.ok(id.email.endsWith("@promo.arunika.internal"));
    assert.ok(id.waNumber.startsWith("62800"));
    assert.ok(id.city.length >= 3);
    seenUsernames.add(id.username);
    seenNames.add(id.fullName);
  }
  assert.equal(seenUsernames.size, 20);
  assert.ok(seenNames.size >= 15);
});

test("Label status batch promosi dan bucket ledger PROMO_RETURN berbahasa Indonesia", () => {
  assert.equal(
    formatPromoBatchStatusLabel("PENDING_SECOND_APPROVAL"),
    "Menunggu persetujuan kedua"
  );
  assert.equal(formatPromoBatchStatusLabel("ACTIVE"), "Aktif");
  assert.equal(
    LEDGER_BUCKET_LABELS.PROMO_RETURN,
    "Pengembalian Program Promosi"
  );
});

test("Penarikan batch promosi >= Rp2.000.000 wajib maker-checker dua orang berbeda", () => {
  assert.equal(LARGE_WD_THRESHOLD, 2_000_000);
  const sameActor = evaluateWithdrawalApprovalStep({
    grossAmount: 2_000_000,
    ownerId: "dev-1",
    actorId: "dev-1",
    firstCheckedById: "dev-1",
  });
  assert.equal(sameActor.ok, false);

  const secondActor = evaluateWithdrawalApprovalStep({
    grossAmount: 2_000_000,
    ownerId: "dev-1",
    actorId: "admin-2",
    firstCheckedById: "dev-1",
  });
  assert.equal(secondActor.ok, true);
  if (secondActor.ok) {
    assert.equal(secondActor.step, "FINAL_APPROVE");
  }
});

test("Auto-split memecah total >25 menjadi sub-batch <=25 dan label worker berbahasa Indonesia", () => {
  assert.equal(PROMO_MAX_ACCOUNTS_PER_BATCH, 25);
  assert.equal(PROMO_MAX_PROGRAM_ACCOUNTS, 200);
  assert.deepEqual(splitPromoIntoSubBatches(100), [25, 25, 25, 25]);
  assert.deepEqual(splitPromoIntoSubBatches(60), [25, 25, 10]);
  assert.equal(formatPromoWorkerStatusLabel("QUEUED", "ACTIVE"), "Dalam antrean");
  assert.equal(formatPromoWorkerStatusLabel("RUNNING", "ACTIVE"), "Sedang berjalan");
  assert.equal(formatPromoWorkerStatusLabel("FAILED", "ACTIVE"), "Sebagian gagal");
  assert.equal(formatPromoWorkerStatusLabel("DONE", "ACTIVE"), "Selesai");
  assert.equal(formatPromoWorkerStatusLabel("CANCELLED", "CANCELLED"), "Dibatalkan");

  const svc = fs.readFileSync(
    path.join(process.cwd(), "src/lib/promo-service.ts"),
    "utf8"
  );
  assert.ok(svc.includes("pg_advisory_xact_lock"));
  assert.ok(svc.includes("pg_try_advisory_lock"));
  assert.ok(svc.includes("cancelPromoProgram"));
  assert.ok(svc.includes("PROMO_WORKER_STALE_MS"));
  assert.ok(svc.includes("recoverStaleRunningBatches"));
  assert.ok(svc.includes("workerHeartbeatAt"));

  const apiRoute = fs.readFileSync(
    path.join(process.cwd(), "src/app/api/corporate/promo/route.ts"),
    "utf8"
  );
  assert.ok(apiRoute.includes("summaryOnly"));
  assert.ok(apiRoute.includes("processPromoWorkerQueue({ maxSubBatches: 1 })"));
});
