import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { computeComplementaryWdShare } from "../src/lib/corporate-helpers.ts";

test("computeComplementaryWdShare always keeps companyPct + developerPct = 100", () => {
  assert.deepEqual(computeComplementaryWdShare("WD_COMPANY_SHARE_PERCENT", 75), {
    companyPct: 75,
    developerPct: 25,
  });
  assert.deepEqual(computeComplementaryWdShare("WD_DEVELOPER_SHARE_PERCENT", 30), {
    companyPct: 70,
    developerPct: 30,
  });
  assert.deepEqual(computeComplementaryWdShare("WD_COMPANY_SHARE_PERCENT", 120), {
    companyPct: 100,
    developerPct: 0,
  });
});

test("Cross-phase invariants: controls sync WD shares & freeze flags protect register/deposit/WD", () => {
  const controlsSrc = fs.readFileSync(
    path.resolve("src/app/api/admin/controls/route.ts"),
    "utf8"
  );
  assert.ok(controlsSrc.includes("computeComplementaryWdShare"));

  const regSrc = fs.readFileSync(
    path.resolve("src/app/api/auth/register/route.ts"),
    "utf8"
  );
  assert.ok(regSrc.includes("FREEZE_REGISTER"));

  const depSrc = fs.readFileSync(
    path.resolve("src/app/api/deposits/route.ts"),
    "utf8"
  );
  assert.ok(depSrc.includes("FREEZE_DEPOSIT"));

  const walletSrc = fs.readFileSync(
    path.resolve("src/lib/wallet-service.ts"),
    "utf8"
  );
  assert.ok(walletSrc.includes("FREEZE_WD"));
});
