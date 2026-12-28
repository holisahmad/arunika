import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  canImpersonateTarget,
  canTargetMemberControl,
  maskWaNumber,
  sanitizeSettingsForRole,
  validateSettingUpdate,
} from "../src/lib/corporate-helpers.ts";

test("maskWaNumber masks middle digits safely", () => {
  assert.equal(maskWaNumber("6281234567890"), "6281••••890");
  assert.equal(maskWaNumber("08123"), "08123");
});

test("validateSettingUpdate validates freeze flags, percentages, and app name", () => {
  assert.deepEqual(validateSettingUpdate("FREEZE_WD", "true"), {
    ok: true,
    normalized: "true",
  });
  assert.equal(validateSettingUpdate("FREEZE_WD", "yes").ok, false);
  assert.equal(validateSettingUpdate("WD_FEE_PERCENT", "10").ok, true);
  assert.equal(validateSettingUpdate("WD_FEE_PERCENT", "75").ok, false);
  assert.equal(validateSettingUpdate("WD_COMPANY_SHARE_PERCENT", "80").ok, true);
  assert.equal(validateSettingUpdate("WD_COMPANY_SHARE_PERCENT", "105").ok, false);
  assert.equal(validateSettingUpdate("APP_NAME", "ARUNIKA").ok, true);
  assert.equal(validateSettingUpdate("APP_NAME", "A").ok, false);
  assert.equal(validateSettingUpdate("UNKNOWN_KEY", "x").ok, false);
});

test("canTargetMemberControl & canImpersonateTarget block privileged/self/suspended targets", () => {
  assert.equal(canTargetMemberControl("MEMBER", "u2", "u1").ok, true);
  assert.equal(canTargetMemberControl("CONSULTANT", "u2", "u1").ok, true);
  assert.equal(canTargetMemberControl("MEMBER", "u1", "u1").ok, false);
  assert.equal(canTargetMemberControl("DEVELOPER", "u2", "u1").ok, false);
  assert.equal(canTargetMemberControl("COMPANY_MAIN", "u2", "u1").ok, false);
  assert.equal(canTargetMemberControl("ADMIN_MEMBER", "u2", "u1").ok, false);

  assert.equal(canImpersonateTarget("MEMBER", "u2", "u1", false).ok, true);
  assert.equal(canImpersonateTarget("MEMBER", "u2", "u1", true).ok, false);
  assert.equal(canImpersonateTarget("ADMIN_MEMBER", "u2", "u1", false).ok, false);
  assert.equal(canImpersonateTarget("DEVELOPER", "u2", "u1", false).ok, false);
});

test("sanitizeSettingsForRole isolates developer settings from ADMIN_MEMBER and COMPANY_MAIN", () => {
  const sample = [
    { key: "FREEZE_WD", value: "false" },
    { key: "WD_FEE_PERCENT", value: "10" },
    { key: "WD_DEVELOPER_SHARE_PERCENT", value: "20" },
    { key: "COMPANY_BANK_ACCOUNT", value: "1234567890" },
  ];

  assert.equal(sanitizeSettingsForRole("COMPANY_MAIN", sample).length, 0);
  const adminSettings = sanitizeSettingsForRole("ADMIN_MEMBER", sample);
  assert.deepEqual(
    adminSettings.map((s) => s.key),
    ["FREEZE_WD"]
  );
  assert.equal(sanitizeSettingsForRole("DEVELOPER", sample).length, 4);
});

test("Phase 7 security invariants: self-review blocked, impersonate blocked, masked members & role separation", () => {
  const depRev = fs.readFileSync(
    path.resolve("src/app/api/deposits/[id]/review/route.ts"),
    "utf8"
  );
  assert.ok(depRev.includes("auth.session.impersonatorId"));
  assert.ok(depRev.includes("depCheck.userId === auth.session.userId"));
  assert.ok(depRev.includes("FOR UPDATE"));

  const wdRev = fs.readFileSync(
    path.resolve("src/app/api/withdrawals/[id]/review/route.ts"),
    "utf8"
  );
  assert.ok(wdRev.includes("auth.session.impersonatorId"));
  assert.ok(wdRev.includes("wd.userId === auth.session.userId"));

  const memSrc = fs.readFileSync(
    path.resolve("src/app/api/admin/members/route.ts"),
    "utf8"
  );
  assert.ok(memSrc.includes("maskWaNumber"));
  assert.ok(memSrc.includes("maskAccountNumber"));
  assert.ok(memSrc.includes("nextCursor"));
});
