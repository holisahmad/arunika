import assert from "node:assert/strict";
import test from "node:test";
import {
  BACKUP_DISK_WARN_PCT,
  computeSha256Hex,
  decryptAes256Gcm,
  encryptAes256Gcm,
  evaluateDiskUsagePercent,
  formatMaintenanceAnnouncementId,
  selectExpiredBackups,
  verifySha256Hex,
} from "../src/lib/backup-helpers.ts";

test("Enkripsi AES-256-GCM dan checksum SHA-256 menjaga integritas backup", () => {
  const secret = "kunci-backup-uji-yang-kuat-32-byte";
  const plain = Buffer.from("-- SQL DUMP ARUNIKA --\nSELECT 1;", "utf8");
  const sha = computeSha256Hex(plain);
  assert.equal(verifySha256Hex(plain, sha), true);

  const enc = encryptAes256Gcm(plain, secret);
  assert.notEqual(enc.toString("utf8").includes("SQL DUMP"), true);
  const dec = decryptAes256Gcm(enc, secret);
  assert.equal(verifySha256Hex(dec, sha), true);

  // Manipulasi 1 byte ciphertext wajib gagal authTag
  const tampered = Buffer.from(enc);
  tampered[tampered.length - 1] ^= 0xff;
  assert.throws(() => decryptAes256Gcm(tampered, secret));
});

test("evaluateDiskUsagePercent memperingatkan saat >= 80% dan retensi menyisakan minimal 1 backup", () => {
  assert.equal(BACKUP_DISK_WARN_PCT, 80);
  const safe = evaluateDiskUsagePercent(70, 100);
  assert.equal(safe.isWarning, false);
  const warn = evaluateDiskUsagePercent(82, 100);
  assert.equal(warn.isWarning, true);

  const now = Date.parse("2026-12-30T00:00:00.000Z");
  const expired = selectExpiredBackups(
    [
      { id: "snap-new", createdAtMs: now - 10 * 86_400_000 }, // paling baru -> dipertahankan walau > 7 hari
      { id: "snap-old", createdAtMs: now - 20 * 86_400_000 },
    ],
    7,
    now
  );
  assert.deepEqual(expired, ["snap-old"]);

  const msg = formatMaintenanceAnnouncementId({
    reason: "pembaruan keamanan database",
    estimatedMinutes: 15,
  });
  assert.ok(msg.includes("Informasi Pemeliharaan Sistem"));
  assert.ok(msg.includes("15 menit"));
});
