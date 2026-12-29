# Laporan Audit Regresi & Keamanan 65 Perubahan Lokal — Arunika

- **Tanggal**: 30 Desember 2026
- **Baseline Commit**: `be13ed2`
- **Total Pending Changes**: 65 file (`21` modified + `44` untracked: dokumen audit/implementasi, 10 screenshot PNG bukti audit sebelumnya, skrip backup, endpoint baru, helper, dan 5 berkas unit test baru).

---

## 1. Ringkasan Hasil Verifikasi

| Pemeriksaan | Hasil | Bukti / Catatan |
| :--- | :--- | :--- |
| **Kebersihan File & `.gitignore`** | **LULUS** | Tidak ada `.env`, storage upload, `.postgres_data`, `backups/`, atau cache `.next` dalam daftar 65 file. `.gitignore` sudah menambahkan `/backups/`. |
| **Secret Scan (65 file teks)** | **LULUS** | `0` temuan pola secret/kredensial/private key. |
| **Typecheck (`tsc --noEmit`)** | **LULUS** | Exit code `0`. |
| **Unit & Integration Tests (`npm test`)** | **LULUS** | `118/118` test lolos (`0` gagal, `0` dilewati). |
| **Production Build (`npm run build`)** | **LULUS** | Kompilasi & generate `49/49` halaman sukses (exit code `0`). |
| **E2E Smoke Lintas Role (`arunika_audit_65`)** | **LULUS** | `E2E_SMOKE_ALL_PASSED`: `/api/health` (`200`), guest `401` pada semua endpoint baru, member `export` tanpa `passwordHash`, `notif read` & `opt-out`, member diblokir `403` di `/api/corporate/*`, `anonymize-request` menolak kata salah & menerima `ANONIMKAN`, `COMPANY_MAIN` terisolasi dari `walletVsLedgerDiff` / `developerWalletBalance` & ditolak `403` saat `POST` snapshot kas, `ADMIN_MEMBER` sukses simpan snapshot kas, invoice deposit `Rp555.772`, dan rekonsiliasi `DEVELOPER` **Seimbang (`walletVsLedgerDiff: 0`, `wdMathDiff: 0`, `depositComponentDiff: 0`, `negativeWalletCount: 0`)**. |
| **Backup Script Dry-Run** | **LULUS** | `node scripts/backup-arunika.mjs --dry-run` berjalan bersih (`diskUsedPct: 6`, `diskWarning: false`). |
| **Baseline Migration Sync (`0001_baseline` vs `schema.prisma`)** | **TEMUAN MAYOR** | `prisma migrate diff` pada database kosong `arunika_audit_65` mendeteksi 3 drift pada tabel `PromoBatch`: 2 indeks dan 1 foreign key (`parentBatchId`) ada di `schema.prisma` tetapi belum ada di `0001_baseline/migration.sql`. |
| **Visual Spot-Check Chrome (`414x896` & `1440x900`)** | **BELUM TERVERIFIKASI** | Koneksi MCP `chrome_devtools` gagal (`DevToolsActivePort` tidak ditemukan / remote debugging Chrome tidak aktif). |

---

## 2. Daftar Temuan (Kritis / Mayor / Minor) & Rekomendasi

### Kritis
- **Tidak ada temuan Kritis.** Seluruh endpoint baru (`/api/profile/export`, `/api/profile/anonymize-request`, `/api/corporate/tasks`, `/api/corporate/finance`, `/api/notifications/read`, `/api/admin/controls` `ADMIN_ANONYMIZE_USER`) menegakkan autentikasi sesi, pemblokiran `Mode Bantuan` (`impersonatorId`) pada mutasi/ekspor sensitif, isolasi role (`COMPANY_MAIN` tidak menerima metrik Developer), dan rekonsiliasi saldo tetap `Rp0`.

### Mayor (1 Temuan)
1. **Drift `prisma/migrations/0001_baseline/migration.sql` terhadap `prisma/schema.prisma` pada `PromoBatch`**
   - **Bukti**: `prisma migrate diff --from-url <arunika_audit_65> --to-schema-datamodel prisma/schema.prisma --exit-code` mengembalikan exit code `1` dengan selisih:
     - `[+] Added index on columns (parentBatchId, subBatchIndex)`
     - `[+] Added index on columns (workerStatus, createdAt)`
     - `[+] Added foreign key on columns (parentBatchId)`
   - **Dampak**: Deploy dari database kosong yang hanya mengandalkan `0001_baseline/migration.sql` (tanpa `db push`) akan kehilangan dua indeks performa worker `PromoBatch` dan constraint foreign key `parentBatchId`.
   - **Rekomendasi**: Sinkronkan `prisma/migrations/0001_baseline/migration.sql` (tambahkan 2 `CREATE INDEX` dan `ADD CONSTRAINT PromoBatch_parentBatchId_fkey`) sebelum rilis/deploy, atau sertakan sebagai perbaikan kecil sebelum commit final.

### Minor (2 Temuan)
2. **Quoting Argumen `Compress-Archive` di Windows pada `scripts/backup-arunika.mjs`**
   - **Lokasi**: `scripts/backup-arunika.mjs` baris 141 (`Compress-Archive -Path '${cfg.storageDir}\\*' ...`).
   - **Dampak**: Meskipun `spawn` memakai `shell: false`, nilai `storageDir` atau `zipPath` dari environment/CLI disisipkan ke string `-Command` PowerShell dengan kutip tunggal. Jika path mengandung karakter `'`, PowerShell command bisa gagal atau pecah.
   - **Rekomendasi**: Oper path melalui environment variable PowerShell (`$env:SRC`, `$env:DST`) atau validasi path absolut tanpa tanda kutip agar lebih tahan terhadap karakter khusus path.
3. **10 Berkas Screenshot PNG Audit Sebelumnya Ikut dalam Pending Changes**
   - **Lokasi**: `docs/audit-operasional-admin-2026-12-30/*.png` (6 file) dan `docs/audit-privasi-retensi-data-2026-12-29/*.png` (4 file).
   - **Dampak**: Tidak berbahaya secara keamanan (sudah di-audit bebas secret), namun menambah ukuran riwayat git jika tidak sengaja ingin diarsipkan.
   - **Rekomendasi**: Jika memang diniatkan sebagai bukti audit resmi seperti pola commit Arunika sebelumnya, boleh ikut di-commit; jika ingin repo lebih ramping, dapat dipindahkan/dikeluarkan sebelum staging.

---

## 3. Putusan Kesiapan Commit

- **Putusan**: **SIAP COMMIT DENGAN CATATAN (1 Perbaikan Mayor Disarankan Sebelum Push/Deploy)**
- **Alasan**:
  - Keamanan aplikasi, otorisasi, isolasi role, secret scan, typecheck, `118/118` unit test, `next build`, dan E2E smoke database terisolasi (termasuk rekonsiliasi `Rp0`) seluruhnya **lolos tanpa cacat fungsional**.
  - Satu-satunya temuan **Mayor** adalah drift `0001_baseline/migration.sql` pada indeks/FK `PromoBatch` (bukan regresi fitur baru, melainkan peninggalan baseline sebelumnya) yang sebaiknya disinkronkan sebelum deploy produksi.
  - Verifikasi visual Chrome (`414x896` & `1440x900`) belum dapat dijalankan karena remote debugging Chrome sedang nonaktif.
