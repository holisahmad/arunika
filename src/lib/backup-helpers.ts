import crypto from "node:crypto";

export const BACKUP_DISK_WARN_PCT = 80;
export const BACKUP_DEFAULT_RETENTION_DAYS = 7;

const ENC_MAGIC = Buffer.from("ARNENC1", "ascii");

export function evaluateDiskUsagePercent(
  usedBytes: number,
  totalBytes: number,
  warnThresholdPct = BACKUP_DISK_WARN_PCT
): {
  usedPct: number;
  isWarning: boolean;
  statusLabel: string;
} {
  if (!Number.isFinite(totalBytes) || totalBytes <= 0) {
    return { usedPct: 0, isWarning: false, statusLabel: "Tidak diketahui" };
  }
  const safeUsed = Math.max(0, Math.min(totalBytes, usedBytes));
  const usedPct = Math.round((safeUsed / totalBytes) * 100);
  const isWarning = usedPct >= warnThresholdPct;
  return {
    usedPct,
    isWarning,
    statusLabel: isWarning
      ? `Peringatan kapasitas disk (${usedPct}% >= ${warnThresholdPct}%)`
      : `Kapasitas disk aman (${usedPct}%)`,
  };
}

export function computeSha256Hex(data: Buffer): string {
  return crypto.createHash("sha256").update(data).digest("hex");
}

export function verifySha256Hex(data: Buffer, expectedHex: string): boolean {
  const actual = computeSha256Hex(data);
  if (actual.length !== expectedHex.length) return false;
  return crypto.timingSafeEqual(
    Buffer.from(actual, "hex"),
    Buffer.from(expectedHex, "hex")
  );
}

export function encryptAes256Gcm(plain: Buffer, passphrase: string): Buffer {
  if (!passphrase || passphrase.length < 16) {
    throw new Error(
      "Kunci enkripsi backup (BACKUP_ENCRYPTION_KEY) minimal 16 karakter."
    );
  }
  const salt = crypto.randomBytes(16);
  const iv = crypto.randomBytes(12);
  const key = crypto.scryptSync(passphrase, salt, 32);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(plain), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([ENC_MAGIC, salt, iv, tag, encrypted]);
}

export function decryptAes256Gcm(payload: Buffer, passphrase: string): Buffer {
  if (!passphrase || passphrase.length < 16) {
    throw new Error("Kunci dekripsi backup minimal 16 karakter.");
  }
  const minLen = ENC_MAGIC.length + 16 + 12 + 16;
  if (payload.length < minLen) {
    throw new Error("Format berkas backup terenkripsi tidak valid.");
  }
  const magic = payload.subarray(0, ENC_MAGIC.length);
  if (!magic.equals(ENC_MAGIC)) {
    throw new Error("Header berkas backup terenkripsi tidak dikenali.");
  }
  let offset = ENC_MAGIC.length;
  const salt = payload.subarray(offset, offset + 16);
  offset += 16;
  const iv = payload.subarray(offset, offset + 12);
  offset += 12;
  const tag = payload.subarray(offset, offset + 16);
  offset += 16;
  const ciphertext = payload.subarray(offset);

  const key = crypto.scryptSync(passphrase, salt, 32);
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
}

export function selectExpiredBackups(
  entries: Array<{ id: string; createdAtMs: number }>,
  retentionDays = BACKUP_DEFAULT_RETENTION_DAYS,
  nowMs = Date.now()
): string[] {
  if (entries.length <= 1) return [];
  const sorted = [...entries].sort((a, b) => b.createdAtMs - a.createdAtMs);
  const cutoff = nowMs - Math.max(1, retentionDays) * 86_400_000;
  // Selalu pertahankan minimal 1 backup terbaru yang valid
  return sorted
    .slice(1)
    .filter((e) => e.createdAtMs < cutoff)
    .map((e) => e.id);
}

export function formatMaintenanceAnnouncementId(params: {
  reason: string;
  estimatedMinutes: number;
}): string {
  return [
    `[Informasi Pemeliharaan Sistem]`,
    `Saat ini platform sedang menjalani pemeliharaan terjadwal (${params.reason}).`,
    `Perkiraan waktu pemulihan: ±${params.estimatedMinutes} menit.`,
    `Seluruh saldo dompet, riwayat transaksi, dan posisi antrean FIFO Anda tetap aman dan tidak berubah.`,
    `Terima kasih atas kesabaran Anda.`,
  ].join(" ");
}
