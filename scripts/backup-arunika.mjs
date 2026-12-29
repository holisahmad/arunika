#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { spawn } from "node:child_process";

const ENC_MAGIC = Buffer.from("ARNENC1", "ascii");

function parseArgs(argv) {
  const args = new Set(argv.slice(2));
  const getVal = (flag) => {
    const idx = argv.indexOf(flag);
    return idx >= 0 && argv[idx + 1] ? argv[idx + 1] : null;
  };
  return {
    dryRun: args.has("--dry-run") || process.env.BACKUP_DRY_RUN === "true",
    simulateFailChecksum: args.has("--simulate-fail-checksum"),
    simulateFailOffserver: args.has("--simulate-fail-offserver"),
    simulateDiskPct: getVal("--simulate-disk-pct") ? Number(getVal("--simulate-disk-pct")) : null,
    dbUrl: getVal("--db-url") || process.env.DATABASE_URL || "",
    storageDir: getVal("--storage-dir") || process.env.BACKUP_STORAGE_DIR || path.resolve("storage"),
    backupDir: getVal("--backup-dir") || process.env.BACKUP_DIR || path.resolve("backups/local"),
    offserverDir: getVal("--offserver-dir") || process.env.BACKUP_OFFSERVER_DIR || path.resolve("backups/offserver"),
    encryptionKey: process.env.BACKUP_ENCRYPTION_KEY || "",
    retentionDays: Math.max(1, Number(process.env.BACKUP_RETENTION_DAYS || 7)),
    diskWarnPct: Math.min(99, Math.max(50, Number(process.env.BACKUP_DISK_WARN_PCT || 80))),
    healthUrl: process.env.HEALTH_CHECK_URL || "",
    alertWebhookUrl: process.env.BACKUP_ALERT_WEBHOOK_URL || "",
  };
}

function computeSha256(buf) {
  return crypto.createHash("sha256").update(buf).digest("hex");
}

function encryptAes256Gcm(plain, passphrase) {
  if (!passphrase || passphrase.length < 16) {
    throw new Error("BACKUP_ENCRYPTION_KEY wajib diisi minimal 16 karakter.");
  }
  const salt = crypto.randomBytes(16);
  const iv = crypto.randomBytes(12);
  const key = crypto.scryptSync(passphrase, salt, 32);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(plain), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([ENC_MAGIC, salt, iv, tag, encrypted]);
}

function runCmd(cmd, args, extraEnv) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, {
      shell: false,
      stdio: ["ignore", "pipe", "pipe"],
      env: extraEnv ? { ...process.env, ...extraEnv } : process.env,
    });
    let out = "", err = "";
    child.stdout.on("data", (d) => (out += d.toString()));
    child.stderr.on("data", (d) => (err += d.toString()));
    child.on("close", (code) => (code === 0 ? resolve({ out, err }) : reject(new Error(`${cmd} exited ${code}: ${err || out}`))));
  });
}

async function sendAlert(webhookUrl, title, detail) {
  if (!webhookUrl) return;
  try {
    await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: `[ARUNIKA BACKUP ALERT] ${title}: ${detail}` }),
    });
  } catch {}
}

function cleanPsqlUrl(dbUrl) {
  const u = new URL(dbUrl);
  u.search = "";
  return u.toString();
}

function resolvePgDumpExe() {
  const winDefault = "D:\\apps\\PostgreSQL\\17\\bin\\pg_dump.exe";
  if (process.platform === "win32" && fs.existsSync(winDefault)) return winDefault;
  return "pg_dump";
}

async function main() {
  const cfg = parseArgs(process.argv);
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const snapshotsRoot = path.join(cfg.backupDir, "snapshots");
  const stagingDir = path.join(cfg.backupDir, `staging-${stamp}`);

  fs.mkdirSync(snapshotsRoot, { recursive: true });
  fs.mkdirSync(cfg.offserverDir, { recursive: true });

  // 1. Cek kapasitas disk
  const stats = fs.statfsSync(cfg.backupDir);
  const totalBytes = stats.blocks * stats.bsize;
  const freeBytes = stats.bavail * stats.bsize;
  const usedPct = cfg.simulateDiskPct !== null
    ? cfg.simulateDiskPct
    : totalBytes > 0
    ? Math.round(((totalBytes - freeBytes) / totalBytes) * 100)
    : 0;

  if (usedPct >= cfg.diskWarnPct) {
    await sendAlert(cfg.alertWebhookUrl, "Kapasitas Disk Tinggi", `Penggunaan disk ${usedPct}% (>= ${cfg.diskWarnPct}%).`);
    if (usedPct >= 98) {
      throw new Error(`Disk penuh (${usedPct}%): backup dibatalkan tanpa menghapus backup lama.`);
    }
  }

  // 2. Cek /api/health jika dikonfigurasi
  if (cfg.healthUrl) {
    const hRes = await fetch(cfg.healthUrl);
    if (!hRes.ok) {
      await sendAlert(cfg.alertWebhookUrl, "Health Check Gagal", `GET ${cfg.healthUrl} status ${hRes.status}`);
    }
  }

  if (cfg.dryRun) {
    console.log(JSON.stringify({
      mode: "dry-run",
      diskUsedPct: usedPct,
      diskWarning: usedPct >= cfg.diskWarnPct,
      backupDir: cfg.backupDir,
      offserverDir: cfg.offserverDir,
      hasDbUrl: Boolean(cfg.dbUrl),
      hasEncryptionKey: cfg.encryptionKey.length >= 16,
    }, null, 2));
    return;
  }

  if (!cfg.dbUrl) throw new Error("DATABASE_URL wajib tersedia untuk backup.");
  if (cfg.encryptionKey.length < 16) throw new Error("BACKUP_ENCRYPTION_KEY wajib diisi minimal 16 karakter.");

  fs.mkdirSync(stagingDir, { recursive: true });
  try {
    const rawSqlPath = path.join(stagingDir, "db.sql");
    await runCmd(resolvePgDumpExe(), ["-f", rawSqlPath, cleanPsqlUrl(cfg.dbUrl)]);

    const dbBuf = fs.readFileSync(rawSqlPath);
    const dbSha = computeSha256(dbBuf);
    const dbEnc = encryptAes256Gcm(dbBuf, cfg.encryptionKey);
    fs.writeFileSync(path.join(stagingDir, "db.sql.enc"), dbEnc);
    fs.rmSync(rawSqlPath, { force: true });

    let storageSha = null;
    let storageEncName = null;
    if (fs.existsSync(cfg.storageDir) && fs.readdirSync(cfg.storageDir).length > 0) {
      const zipPath = path.join(stagingDir, "storage.zip");
      if (process.platform === "win32") {
        await runCmd(
          "powershell.exe",
          [
            "-NoProfile",
            "-Command",
            "Get-ChildItem -LiteralPath $env:ARUNIKA_BACKUP_SRC -Force | Compress-Archive -DestinationPath $env:ARUNIKA_BACKUP_DST -Force",
          ],
          {
            ARUNIKA_BACKUP_SRC: cfg.storageDir,
            ARUNIKA_BACKUP_DST: zipPath,
          }
        );
      } else {
        await runCmd("tar", ["-czf", zipPath, "-C", cfg.storageDir, "."]);
      }
      const stBuf = fs.readFileSync(zipPath);
      storageSha = computeSha256(stBuf);
      storageEncName = "storage.zip.enc";
      fs.writeFileSync(path.join(stagingDir, storageEncName), encryptAes256Gcm(stBuf, cfg.encryptionKey));
      fs.rmSync(zipPath, { force: true });
    }

    if (cfg.simulateFailChecksum) {
      throw new Error("Verifikasi checksum gagal (simulasi) — backup lama tetap aman.");
    }

    const manifest = {
      id: stamp,
      createdAt: new Date().toISOString(),
      dbSha256: dbSha,
      storageSha256: storageSha,
      storageFile: storageEncName,
      diskUsedPct: usedPct,
    };
    fs.writeFileSync(path.join(stagingDir, "manifest.json"), JSON.stringify(manifest, null, 2));

    if (cfg.simulateFailOffserver) {
      throw new Error("Unggah off-server gagal (simulasi) — backup lama tetap aman.");
    }

    // Commit ke snapshots lokal + off-server
    const localSnapDir = path.join(snapshotsRoot, stamp);
    const offSnapDir = path.join(cfg.offserverDir, stamp);
    fs.cpSync(stagingDir, localSnapDir, { recursive: true });
    fs.cpSync(stagingDir, offSnapDir, { recursive: true });

    // Rotasi retensi (selalu sisakan minimal 1 snapshot terbaru)
    const allSnaps = fs.readdirSync(snapshotsRoot)
      .map((name) => {
        const p = path.join(snapshotsRoot, name, "manifest.json");
        if (!fs.existsSync(p)) return null;
        const m = JSON.parse(fs.readFileSync(p, "utf8"));
        return { id: name, createdAtMs: new Date(m.createdAt).getTime() };
      })
      .filter(Boolean)
      .sort((a, b) => b.createdAtMs - a.createdAtMs);

    const cutoff = Date.now() - cfg.retentionDays * 86_400_000;
    for (const old of allSnaps.slice(1)) {
      if (old.createdAtMs < cutoff) {
        fs.rmSync(path.join(snapshotsRoot, old.id), { recursive: true, force: true });
        fs.rmSync(path.join(cfg.offserverDir, old.id), { recursive: true, force: true });
      }
    }

    console.log(JSON.stringify({ ok: true, manifest }, null, 2));
  } catch (err) {
    await sendAlert(cfg.alertWebhookUrl, "Backup Gagal", err instanceof Error ? err.message : String(err));
    throw err;
  } finally {
    fs.rmSync(stagingDir, { recursive: true, force: true });
  }
}

main().catch((e) => {
  console.error(e.message || e);
  process.exit(1);
});
