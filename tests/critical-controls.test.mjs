import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  CRITICAL_CONFIRM_WORD,
  GLOBAL_FREEZE_KEYS,
  formatControlActionLabel,
  formatControlStatusLabel,
  formatControlSuccessToast,
  formatMemberControlSuccessToast,
  getCriticalControlMeta,
  getMemberControlMeta,
  requiresConfirmWordForControl,
  validateCriticalConfirmWord,
  validateCriticalReason,
} from "../src/lib/critical-controls.ts";

test("validateCriticalReason rejects empty/short/too-long reasons and trims valid input", () => {
  assert.equal(validateCriticalReason(undefined).ok, false);
  assert.equal(validateCriticalReason("").ok, false);
  assert.equal(validateCriticalReason("   ").ok, false);
  assert.equal(validateCriticalReason("abc").ok, false);
  assert.equal(validateCriticalReason("a".repeat(301)).ok, false);

  const valid = validateCriticalReason("  Gangguan mutasi bank BCA sementara  ");
  assert.deepEqual(valid, {
    ok: true,
    reason: "Gangguan mutasi bank BCA sementara",
  });
});

test("validateCriticalConfirmWord requires exact BEKUKAN keyword", () => {
  assert.equal(validateCriticalConfirmWord(undefined).ok, false);
  assert.equal(validateCriticalConfirmWord("").ok, false);
  assert.equal(validateCriticalConfirmWord("bekukan").ok, false);
  assert.equal(validateCriticalConfirmWord("SETUJU").ok, false);
  assert.equal(validateCriticalConfirmWord(" BEKUKAN ").ok, true);
  assert.equal(validateCriticalConfirmWord(CRITICAL_CONFIRM_WORD).ok, true);
});

test("requiresConfirmWordForControl only triggers on global maintenance or suspend-all activation", () => {
  assert.equal(
    requiresConfirmWordForControl("TOGGLE_SETTING", {
      key: "FREEZE_ALL",
      value: "true",
    }),
    true
  );
  assert.equal(
    requiresConfirmWordForControl("TOGGLE_SETTING", {
      key: "FREEZE_ALL",
      value: "false",
    }),
    false
  );
  assert.equal(
    requiresConfirmWordForControl("TOGGLE_SETTING", {
      key: "FREEZE_WD",
      value: "true",
    }),
    false
  );
  assert.equal(
    requiresConfirmWordForControl("SUSPEND_ALL_MEMBERS", { suspended: true }),
    true
  );
  assert.equal(
    requiresConfirmWordForControl("SUSPEND_ALL_MEMBERS", { suspended: false }),
    false
  );
  assert.equal(requiresConfirmWordForControl("FREEZE_USER_WD", {}), false);
  assert.equal(requiresConfirmWordForControl("SUSPEND_USER", {}), false);
});

test("Critical control status, action, and toast labels use natural Indonesian without raw keys", () => {
  for (const key of GLOBAL_FREEZE_KEYS) {
    assert.equal(formatControlStatusLabel(key, false), "Normal");
    const activeStatus = formatControlStatusLabel(key, true);
    assert.ok(activeStatus === "Dibekukan" || activeStatus === "Aktif");

    const activateToast = formatControlSuccessToast(key, true);
    const reopenToast = formatControlSuccessToast(key, false);
    for (const msg of [activateToast, reopenToast]) {
      assert.doesNotMatch(msg, /FREEZE_|true|false/);
      assert.ok(msg.length > 15);
    }
  }

  assert.equal(formatControlActionLabel("FREEZE_WD", false), "Bekukan");
  assert.equal(formatControlActionLabel("FREEZE_WD", true), "Buka Kembali");
  assert.equal(formatControlActionLabel("FREEZE_ALL", false), "Aktifkan");
  assert.equal(formatControlActionLabel("FREEZE_ALL", true), "Matikan");

  const memberFreezeToast = formatMemberControlSuccessToast(
    "FREEZE_USER_WD",
    true,
    "holis"
  );
  assert.match(memberFreezeToast, /@holis/);
  assert.doesNotMatch(memberFreezeToast, /FREEZE_|true|false/);
});

test("getCriticalControlMeta & getMemberControlMeta provide concrete impact details", () => {
  const freezeAllOn = getCriticalControlMeta("FREEZE_ALL", true);
  assert.equal(freezeAllOn.variant, "danger");
  assert.equal(freezeAllOn.requireConfirmWord, true);
  assert.ok(freezeAllOn.impactDetails.target.length > 5);
  assert.ok(freezeAllOn.impactDetails.stopped.length > 5);
  assert.ok(freezeAllOn.impactDetails.inFlight.length > 5);

  const freezeAllOff = getCriticalControlMeta("FREEZE_ALL", false);
  assert.equal(freezeAllOff.variant, "primary");
  assert.equal(freezeAllOff.requireConfirmWord, false);

  const memberWdFreeze = getMemberControlMeta("FREEZE_USER_WD", true, "budi");
  assert.equal(memberWdFreeze.variant, "danger");
  assert.match(memberWdFreeze.impactDetails.target, /@budi/);
});

test("API /api/admin/controls enforces reason, confirmWord, role guard, and audit metadata", () => {
  const routeSrc = fs.readFileSync(
    path.resolve("src/app/api/admin/controls/route.ts"),
    "utf8"
  );
  assert.ok(routeSrc.includes("validateCriticalReason"));
  assert.ok(routeSrc.includes("validateCriticalConfirmWord"));
  assert.ok(routeSrc.includes("requiresConfirmWordForControl"));
  assert.ok(routeSrc.includes("oldValue:"));
  assert.ok(routeSrc.includes("newValue:"));
  assert.ok(routeSrc.includes("reason: reasonCheck.reason"));
  assert.ok(routeSrc.includes("UserRole.DEVELOPER"));
  assert.ok(routeSrc.includes("canTargetMemberControl"));
});
