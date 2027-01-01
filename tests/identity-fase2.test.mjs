import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  LOGIN_ID_DOMAIN,
  buildManualLoginId,
  isReservedUsername,
  validateManualUsername,
} from "../src/lib/auth-helpers.ts";

test("Fase 2 identitas login: buildManualLoginId dan larangan username peran resmi", () => {
  assert.equal(LOGIN_ID_DOMAIN, "myfifoglobal.com");
  assert.equal(buildManualLoginId("Budi_12"), "budi_12@myfifoglobal.com");

  for (const reserved of [
    "admin",
    "developer",
    "owner",
    "support",
    "finance",
    "system",
    "fifo",
    "fifoglobal",
    "myfifoglobal",
    "perusahaan",
    "konsultan",
  ]) {
    assert.equal(isReservedUsername(reserved), true, `${reserved} harus terlarang`);
    assert.equal(validateManualUsername(reserved).valid, false);
  }

  const ok = validateManualUsername("sari_wulandari");
  assert.equal(ok.valid, true);
  assert.equal(ok.normalized, "sari_wulandari");
  assert.equal(validateManualUsername("ab").valid, false);
});

test("Fase 2 identitas login: invariants login, register, Google no auto-link, dan linking eksplisit", () => {
  const loginSrc = fs.readFileSync(path.resolve("src/app/api/auth/login/route.ts"), "utf8");
  assert.match(loginSrc, /manualLoginId:\s*idLower/);
  assert.match(loginSrc, /username:\s*idLower/);
  assert.match(loginSrc, /email:\s*idLower/);

  const regSrc = fs.readFileSync(path.resolve("src/app/api/auth/register/route.ts"), "utf8");
  assert.match(regSrc, /validateManualUsername/);
  assert.match(regSrc, /buildManualLoginId/);
  assert.match(regSrc, /contactEmail:\s*email/);
  assert.match(regSrc, /manualLoginCreatedAt:\s*now/);

  const googleSrc = fs.readFileSync(path.resolve("src/app/api/auth/google/route.ts"), "utf8");
  assert.match(googleSrc, /GOOGLE_LINK_REQUIRED/);
  assert.match(googleSrc, /GOOGLE_LOGIN_MANAGEMENT/);
  assert.match(googleSrc, /manualLoginId:\s*null/);
  // Tidak boleh ada auto-link googleId dari byEmail lagi
  assert.equal(googleSrc.includes("byEmail"), false);

  const linkSrc = fs.readFileSync(path.resolve("src/app/api/auth/google/link/route.ts"), "utf8");
  assert.match(linkSrc, /session\.impersonatorId/);
  assert.match(linkSrc, /accountType === "PROMO"/);
  assert.match(linkSrc, /bcrypt\.compare/);
  assert.match(linkSrc, /GOOGLE_LINK_MANAGEMENT/);
  assert.match(linkSrc, /GOOGLE_LINK_MEMBER/);
  assert.equal(/metadata:[\s\S]*idToken/.test(linkSrc), false);
  assert.equal(/metadata:[\s\S]*currentPassword/.test(linkSrc), false);

  const seedSrc = fs.readFileSync(path.resolve("scripts/seed.mjs"), "utf8");
  assert.match(seedSrc, /myfifoglobal\.com/);
  assert.match(seedSrc, /manualLoginCreatedAt/);
});
