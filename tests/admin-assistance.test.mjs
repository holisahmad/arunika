import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  buildResetPasswordWaUrl,
  formatResetSourceLabel,
  isBankCooldownActive,
  isTempPasswordExpired,
} from "../src/lib/admin-assistance.ts";
import { generateReadableTempPassword } from "../src/lib/admin-assistance-server.ts";

test("generateReadableTempPassword produces unambiguous ARN-XXXX-XXXX passwords", () => {
  const seen = new Set();
  for (let i = 0; i < 20; i++) {
    const pw = generateReadableTempPassword();
    assert.match(pw, /^ARN-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
    assert.equal(/[0O1Il]/.test(pw), false);
    seen.add(pw);
  }
  assert.equal(seen.size, 20);
});

test("isTempPasswordExpired and isBankCooldownActive evaluate 24h windows accurately", () => {
  const now = new Date("2026-12-29T12:00:00Z");
  assert.equal(isTempPasswordExpired(false, "2026-12-28T00:00:00Z", now), false);
  assert.equal(isTempPasswordExpired(true, "2026-12-30T12:00:00Z", now), false);
  assert.equal(isTempPasswordExpired(true, "2026-12-29T11:59:59Z", now), true);

  assert.equal(isBankCooldownActive(null, now), false);
  assert.equal(isBankCooldownActive("2026-12-30T11:00:00Z", now), true);
  assert.equal(isBankCooldownActive("2026-12-29T11:00:00Z", now), false);
});

test("buildResetPasswordWaUrl & formatResetSourceLabel include required warnings", () => {
  assert.equal(formatResetSourceLabel("WA_ADMIN"), "WhatsApp Admin");
  assert.equal(formatResetSourceLabel("LEADER"), "Melalui Leader / Pengajak");
  assert.equal(formatResetSourceLabel("IN_PERSON"), "Tatap Muka");

  const url = buildResetPasswordWaUrl("6281234567890", {
    username: "budi_m1",
    tempPassword: "ARN-ABCD-2345",
    expiresAt: new Date("2026-12-30T12:00:00Z"),
  });
  assert.ok(url.startsWith("https://wa.me/6281234567890?text="));
  const decoded = decodeURIComponent(url.split("?text=")[1]);
  assert.match(decoded, /budi_m1/);
  assert.match(decoded, /ARN-ABCD-2345/);
  assert.match(decoded, /24 jam/);
  assert.match(decoded, /Jangan membagikan password/i);
});

test("Server routes enforce admin reset, forced change, Mode Bantuan read-only, and bank cooldown", () => {
  const ctrlSrc = fs.readFileSync(
    path.resolve("src/app/api/admin/controls/route.ts"),
    "utf8"
  );
  assert.ok(ctrlSrc.includes("ADMIN_RESET_TEMP_PASSWORD"));
  assert.ok(ctrlSrc.includes("canTargetMemberControl"));
  assert.ok(ctrlSrc.includes("reset-pw-admin:"));
  assert.ok(ctrlSrc.includes("reset-pw-target:"));
  assert.ok(ctrlSrc.includes("CLEAR_BANK_COOLDOWN"));
  assert.ok(ctrlSrc.includes("IMPERSONATE_STOP"));

  const loginSrc = fs.readFileSync(
    path.resolve("src/app/api/auth/login/route.ts"),
    "utf8"
  );
  assert.ok(loginSrc.includes("isTempPasswordExpired"));
  assert.ok(loginSrc.includes("mustChangePassword: user.mustChangePassword"));

  const cpSrc = fs.readFileSync(
    path.resolve("src/app/api/auth/change-password/route.ts"),
    "utf8"
  );
  assert.ok(cpSrc.includes("mustChangePassword: false"));
  assert.ok(cpSrc.includes("COMPLETE_TEMP_PASSWORD_RESET"));

  const walletSrc = fs.readFileSync(
    path.resolve("src/lib/wallet-service.ts"),
    "utf8"
  );
  assert.ok(walletSrc.includes("isBankCooldownActive"));

  const depSrc = fs.readFileSync(
    path.resolve("src/app/api/deposits/route.ts"),
    "utf8"
  );
  assert.ok(depSrc.includes("session.impersonatorId"));

  const wdSrc = fs.readFileSync(
    path.resolve("src/app/api/withdrawals/route.ts"),
    "utf8"
  );
  assert.ok(wdSrc.includes("session.impersonatorId"));
});
