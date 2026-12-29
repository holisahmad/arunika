# Laporan Audit Dokumentasi, Status Project, & Gerbang Deploy — Arunika

- **Tanggal**: 30 Desember 2026
- **Kondisi Kode Nyata Terakhir**: `18` halaman (`page.tsx`), `53` API route (`route.ts`), `32` berkas test (`119/119` test lolos), `npm run typecheck` lolos, `npm run build` (`49/49` rute Next.js) lolos, baseline `prisma/migrations/0001_baseline/migration.sql` sinkron (`0` drift).

---

## 1. Perbandingan Dokumen vs Kondisi Nyata

| Dokumen | Kondisi Saat Ini | Kesenjangan / Ketidaksesuaian |
| :--- | :--- | :--- |
| `README.md` | Menyebut `88/88` test; indeks dokumentasi memakai tautan absolut `file:///d:/project-code/www/arunika/...`; belum merinci fitur pasca-upgrade (Gateway Xendit, Member Promosi, Indikator Kas, Privasi Ekspor/Anonimisasi, Tugas Admin, Backup Otomatis, Pusat Notifikasi). | Angka test usang (`88` vs `119`), tautan indeks rusak di GitHub/mesin lain, daftar modul & skrip backup belum lengkap. |
| `PROJECT_STATUS.md` | Terakhir diperbarui 29 Desember; masih menulis `88/88` test; belum mencantumkan Gateway Xendit, Maker-Checker & Anti-Fraud, Member Promosi + Worker, Indikator Peringatan Kas, Hak Privasi, Tugas Admin, Otomasi Backup, Pusat Notifikasi, serta audit/perbaikan 30 Desember. | Status proyek tertinggal dari implementasi terbaru. |
| `docs/ARUNIKA-STATUS-VERIFIKASI.md` | Terakhir diperbarui 29 Desember; memuat Fase 1–7, Next 16.5.3, Zod 4.6.7, `/api/health`, baseline migrasi. Belum merangkum modul operasional & audit terbaru (30 Desember). | Perlu pembaruan ringkas fase pasca-Fase 7. |
| `.env.example` | Memuat 13 variabel (DB, `JWT_SECRET`, `APP_NAME/TAGLINE/URL`, Google Client ID, Xendit). Masih memuat `PAYMENT_GATEWAY_PROVIDER` yang tidak dibaca kode. | Belum mendokumentasikan `APP_URL`, `PAYMENT_GATEWAY_ALLOW_MOCK`, variabel email (`EMAIL_NOTIFICATIONS_ENABLED`, `EMAIL_PROVIDER`, `EMAIL_FROM`, `RESEND_API_KEY`), maupun variabel backup (`BACKUP_ENCRYPTION_KEY`, `BACKUP_DIR`, `BACKUP_OFFSERVER_DIR`, `BACKUP_STORAGE_DIR`, `BACKUP_RETENTION_DAYS`, `BACKUP_DISK_WARN_PCT`, `BACKUP_ALERT_WEBHOOK_URL`, `HEALTH_CHECK_URL`). |
| `docs/ARUNIKA-GERBANG-DEPLOY.md` | Sudah memuat single-instance, `migrate deploy`, `storage/`, `GET /api/health`, rollback, dan bagian aktivasi Xendit + ceklis `PAYMENT_GATEWAY_ALLOW_MOCK` & biaya bank `Rp5.000`. | Tabel keputusan masih menanyakan pembuatan *maker-checker* (padahal sudah jadi >= `Rp2.000.000`); ceklis deploy belum mencakup SOP **Snapshot Kas Bank Riil**, **Worker Member Promosi**, **Email Adapter**, dan skrip `scripts/backup-arunika.mjs`. |
| `docs/PANDUAN-ISIAN-KEPUTUSAN-DEPLOY.md` | Masih berisi isian kosong untuk domain, VPS, DB, rekening/QRIS resmi, 4 akun korporat, 2 eBook starter, izin bagikan eBook, Google Login, email/OTP, monitoring, dan jadwal go-live. Bagian 8 masih menanyakan apakah perlu membuat *maker-checker*. | Bagian 8 usang (*maker-checker* sudah aktif >= `Rp2.000.000`); seluruh isian operasional masih menunggu keputusan Cak Holis sebelum go-live. |

---

## 2. Daftar Temuan (Kritis / Mayor / Minor) & Rekomendasi

### Kritis
- **Tidak ada temuan Kritis.** Pemindaian 76 file dokumentasi (`README.md`, `PROJECT_STATUS.md`, `.env.example`, `docs/*.md`) mencatat **0 kebocoran secret produksi** dan tidak ada instruksi berbahaya (larangan `SEED_DEFAULT_PASSWORD`, `PAYMENT_GATEWAY_ALLOW_MOCK`, dan restore destruktif pasca-transaksi uang sudah tertulis jelas).

### Mayor (3 Temuan)
1. **Variabel Environment Operasional (`Email`, `Backup`, `APP_URL`, `PAYMENT_GATEWAY_ALLOW_MOCK`) Belum Tercantum di `.env.example` & `ARUNIKA-GERBANG-DEPLOY.md`**
   - **Bukti**: Pemindaian `src/` dan `scripts/` menemukan `35` nama variabel `process.env.*`, sementara `.env.example` baru mendokumentasikan `12` variabel aktif plus `1` variabel usang (`PAYMENT_GATEWAY_PROVIDER`).
   - **Dampak**: Saat deploy ke server produksi, operator berisiko melewatkan `APP_URL`, `BACKUP_ENCRYPTION_KEY`, atau flag email/mock gateway.
   - **Rekomendasi**: Sinkronkan `.env.example` dan blok environment di `docs/ARUNIKA-GERBANG-DEPLOY.md` untuk seluruh variabel runtime/backup/email tanpa nilai secret.
2. **Dokumen Status & Gerbang Deploy Tertinggal dari Fitur Nyata (`88/88` vs `119/119` Test & Maker-Checker Sudah Ada)**
   - **Bukti**: `README.md` & `PROJECT_STATUS.md` masih menulis `88/88` test; `PANDUAN-ISIAN-KEPUTUSAN-DEPLOY.md` & `ARUNIKA-GERBANG-DEPLOY.md` masih menanyakan perlu/tidaknya membuat *maker-checker* padahal sudah aktif di sistem (`>= Rp2.000.000`); ceklis deploy belum mencakup SOP **Snapshot Kas Bank Riil**, **Worker Member Promosi**, **Email Adapter**, dan `scripts/backup-arunika.mjs`.
   - **Dampak**: Pengambil keputusan dan operator deploy bisa salah mengira fitur penting belum dibangun atau melewatkan SOP pasca-deploy.
   - **Rekomendasi**: Perbarui `PROJECT_STATUS.md`, `README.md`, `docs/ARUNIKA-GERBANG-DEPLOY.md`, dan `docs/PANDUAN-ISIAN-KEPUTUSAN-DEPLOY.md` secara serempak.
3. **10 Kelompok Keputusan Produksi di `PANDUAN-ISIAN-KEPUTUSAN-DEPLOY.md` Masih Kosong**
   - **Bukti**: Domain final, VPS, PostgreSQL produksi, rekening/QRIS resmi perusahaan, 4 akun korporat produksi, 2 judul eBook starter aktif, daftar eBook berhak bagikan (sebelumnya 0 judul diizinkan), Google Login, pilihan email/OTP, dan jadwal go-live belum terisi.
   - **Dampak**: Proses deploy produksi belum dapat dijalankan sampai keputusan ini diisi Cak Holis.
   - **Rekomendasi**: Isi `docs/PANDUAN-ISIAN-KEPUTUSAN-DEPLOY.md` sebagai gerbang final sebelum setup server.

### Minor (2 Temuan)
4. **Tautan Indeks Dokumentasi di `README.md` Memakai Path Absolut Windows (`file:///d:/project-code/www/arunika/...`)**
   - **Bukti**: `README.md` baris `121–128` menggunakan `file:///d:/...` yang tidak berfungsi di GitHub maupun sistem non-Windows.
   - **Rekomendasi**: Ubah menjadi tautan relatif repositori (`./PROJECT_STATUS.md`, `./docs/...`).
5. **Skrip Otomasi Backup Belum Memiliki Shortcut di `package.json`**
   - **Bukti**: `scripts/backup-arunika.mjs` sudah siap pakai, namun belum ada entri seperti `"backup:run"` atau `"backup:dry-run"` di `package.json`.
   - **Rekomendasi**: Opsional, tambahkan shortcut atau cantumkan perintah `node --env-file=.env scripts/backup-arunika.mjs` di `README.md` dan `docs/ARUNIKA-GERBANG-DEPLOY.md`.

---

## 3. Rekomendasi Sinkronisasi Dokumentasi Paling Berdampak
1. Sinkronkan `.env.example` (hapus `PAYMENT_GATEWAY_PROVIDER`, tambahkan variabel `BACKUP_*`, `EMAIL_*`, `APP_URL`, `PAYMENT_GATEWAY_ALLOW_MOCK`).
2. Perbarui `docs/ARUNIKA-GERBANG-DEPLOY.md` & `docs/PANDUAN-ISIAN-KEPUTUSAN-DEPLOY.md` (tandai *maker-checker* sudah aktif, tambah ceklis Snapshot Kas, Worker Promosi, Email Adapter, dan `scripts/backup-arunika.mjs`).
3. Perbarui angka (`119/119` test, `18` halaman, `53` API route) dan modul terbaru di `PROJECT_STATUS.md` & `README.md`, sekaligus ubah tautan absolut `file:///d:/...` di `README.md` menjadi path relatif.
