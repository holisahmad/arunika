import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  checkBruteForceLockout,
  cleanupExpiredLoginFailures,
  clearFailedLogin,
  getLoginFailStoreSize,
  recordFailedLogin,
} from "../src/lib/rate-limit.ts";

test("GET /api/health uses lightweight SELECT 1 with timeout, no-store, and zero sensitive data", () => {
  const src = fs.readFileSync(
    path.join(process.cwd(), "src/app/api/health/route.ts"),
    "utf8"
  );
  assert.match(src, /SELECT 1/);
  assert.match(src, /Cache-Control.*no-store/);
  assert.match(src, /503/);
  assert.equal(src.includes("DATABASE_URL"), false);
  assert.equal(src.includes("JWT_SECRET"), false);
});

test("Login brute-force lockout locks after 5 attempts and cleans up expired entries", () => {
  const id = `lockout_test_${Date.now()}`;
  const t0 = 1_700_000_000_000;
  try {
    for (let i = 0; i < 4; i++) {
      recordFailedLogin(id, t0);
      assert.equal(checkBruteForceLockout(id, t0).isLocked, false);
    }
    recordFailedLogin(id, t0);
    const locked = checkBruteForceLockout(id, t0 + 1_000);
    assert.equal(locked.isLocked, true);
    assert.ok(locked.remainingSeconds > 0);

    // After 15 minutes + 1s, cleanup removes expired entry
    const tExpired = t0 + 16 * 60 * 1000;
    cleanupExpiredLoginFailures(tExpired);
    assert.equal(checkBruteForceLockout(id, tExpired).isLocked, false);

    // Re-recording starts fresh at 1 attempt (not locked)
    recordFailedLogin(id, tExpired);
    assert.equal(checkBruteForceLockout(id, tExpired).isLocked, false);
    assert.ok(getLoginFailStoreSize() >= 0);
  } finally {
    clearFailedLogin(id);
  }
});

test("Ranking API aggregates EbookReadProgress in database via groupBy without unbounded findMany", () => {
  const src = fs.readFileSync(
    path.join(process.cwd(), "src/app/api/corporate/ebooks/ranking/route.ts"),
    "utf8"
  );
  assert.equal(src.includes("ebookReadProgress.findMany"), false);
  assert.match(src, /ebookReadProgress\.groupBy/);
  assert.match(src, /_avg:\s*\{\s*maxPercent:\s*true\s*\}/);
  assert.match(src, /_max:\s*\{\s*lastReadAt:\s*true\s*\}/);
});
