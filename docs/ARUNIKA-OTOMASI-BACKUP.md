# Otomasi Backup, Enkripsi, & Pemulihan — Arunika

Dokumen ini menjelaskan pengoperasian skrip backup terenkripsi [backup-arunika.mjs](file:///d:/project-code/www/arunika/scripts/backup-arunika.mjs) berdasarkan rekomendasi [LAPORAN.md](file:///d:/project-code/www/arunika/docs/audit-backup-pemulihan-2026-12-30/LAPORAN.md).

## 1. Variabel Environment (Tanpa Secret di Repository)
- `DATABASE_URL`: koneksi PostgreSQL utama.
- `BACKUP_ENCRYPTION_KEY`: passphrase minimal 16 karakter (disarankan 32+ karakter acak, disimpan di vault/env server).
- `BACKUP_DIR`: direktori snapshot lokal (bawaan `backups/local`).
- `BACKUP_OFFSERVER_DIR`: target off-server mount/lokal atau folder sinkronisasi rclone/S3 (bawaan `backups/offserver`).
- `BACKUP_RETENTION_DAYS`: retensi harian (bawaan `7` hari; selalu menyisakan minimal 1 snapshot terbaru).
- `BACKUP_DISK_WARN_PCT`: ambang peringatan kapasitas disk (bawaan `80`%).
- `HEALTH_CHECK_URL`: opsional, mis. `https://domain-anda/api/health`.
- `BACKUP_ALERT_WEBHOOK_URL`: opsional, webhook Telegram/Slack/Discord bila backup atau `/api/health` gagal atau disk `>= 80%`.

## 2. Mode Dry-Run & Uji Lokal
```bash
node scripts/backup-arunika.mjs --dry-run
```

## 3. Penjadwalan Cron / Systemd (Linux VPS)
```cron
# Jalankan setiap hari pukul 02:15 WIB
15 2 * * * cd /opt/arunika && /usr/bin/node scripts/backup-arunika.mjs >> /var/log/arunika-backup.log 2>&1
```

## 4. Prosedur Restore & Verifikasi `Rp0`
1. Dekripsi `db.sql.enc` dan `storage.zip.enc` memakai `BACKUP_ENCRYPTION_KEY` (`decryptAes256Gcm`), lalu cocokan SHA-256 terhadap `manifest.json`.
2. Restore ke database target (`psql < db.sql`) dan ekstrak `storage.zip` ke folder `storage/`.
3. Jalankan server, cek `GET /api/health` (`200`), lalu periksa `/corporate/finance` untuk memastikan `walletVsLedgerDiff = Rp0`.

## 5. Template Pengumuman Gangguan Resmi ke Member
> **[Informasi Pemeliharaan Sistem]** Saat ini platform sedang menjalani pemeliharaan terjadwal. Perkiraan waktu pemulihan: ±15 menit. Seluruh saldo dompet, riwayat transaksi, dan posisi antrean FIFO Anda tetap aman dan tidak berubah. Terima kasih atas kesabaran Anda.
