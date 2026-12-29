# ARUNIKA — Platform Komunitas Jaringan 3-Tahap

> **Repositori:** https://github.com/holisahmad/arunika  
> **Status Proyek:** Fase 1–7, Gateway Xendit, Maker-Checker & Anti-Fraud, Member Promosi Worker, Indikator Kas, Privasi/Anonimisasi, Dashboard Tugas Admin, Otomasi Backup, Pusat Notifikasi, serta Audit Skala/Visual/Ketentuan Selesai (Pra-Deploy)  
> **Arsitektur:** Next.js 16.5.3 (App Router · Turbopack · 49 rute build: 18 halaman & 53 API route) · React 19 · TypeScript · Zod 4.6.7 · Prisma ORM 6 · PostgreSQL 17 · Tailwind CSS

---

## Ringkasan Arsitektur, Role, & Aturan Bisnis

1. **Sistem Jaringan FIFO 3-Tahap (5-Simpul)**
   - Penempatan slot pada pohon jaringan mengikuti urutan waktu konfirmasi pembayaran (**FIFO global**), maksimal 5 child per parent, tanpa slot ganda.
   - **Deposit Awal / Re-aktivasi**: Rp500.000 (pendaftaran) + Rp50.000 (aktivasi) + kode unik 3 digit (`100–999`) yang diterbitkan server secara stabil per siklus.
   - **Bonus Referral Langsung**: Rp100.000 per referral langsung yang membayar Tahap 1 (dapat ditarik kapan saja; tidak otomatis mengisi slot FIFO).
   - **Penarikan Dana (WD) & Biaya 10%**: Biaya admin 10% dipotong dari pengajuan gross, dibagi antara Perusahaan & Developer (default 80% / 20%, tersinkron `= 100%`). Minimum WD member Rp10.000 dan Konsultan Rp50.000. Rekening tujuan wajib dikunci (**Bank Lock**) sebelum WD.

2. **5 Role RBAC Server-Side**
   - `COMPANY_MAIN`: Dashboard eksekutif, pemasukan perusahaan (komponen Rp500.000), ringkasan WD, sebaran kota; tidak melihat kode unik, biaya aktivasi, atau metrik/persen developer.
   - `ADMIN_MEMBER`: Visibilitas operasional + verifikasi deposit/WD, ruang chat admin, impersonate beraudit, kontrol freeze/maintenance, kelola eBook, dan buka kunci rekening dengan verifikasi ketat.
   - `CONSULTANT`: Akses member + saldo & riwayat dana aktivasi Rp50.000 (minimum WD Rp50.000).
   - `DEVELOPER`: Super admin, metrik developer lengkap, audit log, suspend user/member, dan pengaturan sistem inti.
   - `MEMBER`: Dashboard, jaringan FIFO, deposit, dompet & WD, profil/keamanan/Bank Lock, perpustakaan eBook, dan pusat bantuan.

3. **Modul Utama yang Sudah Terimplementasi**
   - **Publik & Auth (Fase 1)**: Landing & `/r/[username]` dengan statistik jujur & eBook starter dinamis, `/login`, `/register` (normalisasi WA `628...`, cek username, validasi referral), Google OAuth dengan alur lengkapi profil, `/ketentuan` versi `2026-12-01`, JWT *fail-closed* di production, dan invalidasi sesi `sessionVersion`.
   - **Dashboard & Jaringan (Fase 2)**: Payload ringkas ter-masking, 8 status siklus `CycleStatus`, notifikasi deterministik tanpa bocor catatan internal/tiket `CLOSED`, `LiveActivityToast` khusus member.
   - **Deposit & Dompet/WD (Fase 3)**: Tagihan kode unik server (`/api/deposits/invoice`), anti-race `FOR UPDATE`, bukti WebP privat, penegakan Bank Lock & hold atomik `WD_HOLD`, ledger mutasi asli dari `LedgerTransaction`.
   - **Profil, Keamanan, & Lock Rekening (Fase 4)**: `PATCH /api/profile` (kota & WA ternormalisasi), buat/ubah password dengan invalidasi sesi perangkat lain, blokir aksi sensitif saat impersonate, validasi bank/e-wallet Indonesia + row lock transaksi.
   - **Perpustakaan eBook & Reader (Fase 5)**: 2 eBook Starter gratis 30 hari untuk akun non-aktif, kuota fase 20/30/50 permanen setelah aktif/reset, halaman reader full-page WebP ber-watermark korporat + overlay `@username`, jalur PDF stream ditutup (`403`) untuk member, kelola & ranking admin di `/corporate/ebooks`.
   - **Help & Ruang Chat Admin (Fase 6)**: Satu workflow tiket terpadu (`/help`), otorisasi lampiran chat per tiket non-internal, dan ruang chat admin 3-kolom di `/corporate/chat` (inbox, percakapan + catatan internal + template cepat + shortcut keyboard, konteks member tersamar).
   - **Panel Korporat, Keuangan, & Marketing**: Pemisahan payload/settings per role, anti-race review deposit/WD, **Maker-Checker** WD `>= Rp2.000.000` (dua pemeriksa berbeda), **Anti-Fraud** (blokir duplikat WA/rekening lintas akun & hash bukti SHA-256), kontrol freeze/suspend/unlock beraudit + cooldown WD 24 jam, **Panel Keuangan** (`/corporate/finance`) dengan **Indikator Peringatan Kas** (snapshot kas bank riil & rekonsiliasi Seimbang `Rp0`), **Dashboard Tugas Terpadu** (`/corporate/tasks`), **Member Promosi Perusahaan** (`/corporate/promo`, kuota kumulatif 10% + auto-split `<=25` + worker DB heartbeat), **Payment Gateway Xendit** (`QRIS` / `VA` / `Disbursement` + biaya bank bawaan `Rp5.000` + Saldo Pengembang gabungan), **Materi Presentasi** (`/marketing`), **Bagikan Pratinjau Terbatas** (`/preview/[token]`), **Hak Privasi** (ekspor JSON mandiri & anonimisasi aman ledger/FIFO), **Pusat Notifikasi Sinkron DB** (`lastNotifSeenAt`, opt-out, adapter email opsional), **Otomasi Backup Terenkripsi** (`scripts/backup-arunika.mjs`), serta **Monitoring Kesehatan** (`GET /api/health`).

---

## Cara Setup Lokal

### Prasyarat
- Node.js 20+ dan npm
- PostgreSQL 17 (atau sesuaikan `DATABASE_URL` & `DIRECT_DATABASE_URL` di `.env`)

### Langkah Setup
1. **Clone & install dependency**
   ```bash
   git clone https://github.com/holisahmad/arunika.git
   cd arunika
   npm install
   ```
2. **Konfigurasi Environment Variable**
   Salin `.env.example` menjadi `.env` lalu isi nilainya (jangan pernah commit `.env`):
   - `DATABASE_URL` & `DIRECT_DATABASE_URL`: koneksi PostgreSQL lokal/target.
   - `JWT_SECRET`: string acak minimal 32 karakter (64+ karakter sangat disarankan; wajib di production).
   - `NEXT_PUBLIC_APP_NAME`: nama aplikasi terpusat (default `ARUNIKA`).
   - `NEXT_PUBLIC_APP_TAGLINE`: tagline aplikasi.
   - `NEXT_PUBLIC_APP_URL`: URL asal aplikasi (mis. `http://localhost:3000` di lokal atau URL domain produksi untuk metadata OG).
   - `NEXT_PUBLIC_GOOGLE_CLIENT_ID`: *(opsional)* Google OAuth Client ID jika mengaktifkan tombol Masuk dengan Google.
3. **Database Lokal & Skema Prisma**
   ```bash
   npm run db:start   # jika memakai cluster lokal .postgres_data di Windows
   npx prisma db push
   npx prisma generate
   ```
4. **Seed & Simulasi Lokal (Password via Environment Variable)**
   Skrip lokal tidak menyimpan password hardcoded. Set environment variable sebelum menjalankan skrip:
   - `SEED_DEFAULT_PASSWORD` untuk `node scripts/seed.mjs` (akun awal lokal).
   - `SIM_MEMBER_PASSWORD` untuk `node scripts/simulate-operations.mjs`.
   - `TEST_MEMBER_PASSWORD` dan `TEST_CORP_PASSWORD` untuk `node scripts/test-e2e-blackbox.mjs`.
5. **Jalankan Pengembangan / Verifikasi / Backup**
   ```bash
   npm run dev            # development server
   npm run typecheck      # tsc --noEmit
   npm test               # 119/119 unit & integration tests (32 berkas)
   npm run build          # production build (Next.js 16.5.3 Turbopack · 49 rute)
   npm run backup:dry-run # cek kesiapan backup lokal & kapasitas disk
   ```

---

## Aset Besar & Storage yang Di-Ignore Git

Folder berikut sengaja di-ignore di `.gitignore` agar repositori tetap ringan dan aman dari kebocoran data pengguna/hak cipta:
- `.env`, `.env.*` (selain `.env.example`), serta file kunci/sertifikat.
- `node_modules/`, `.next/`, `out/`, `build/`, `.vercel/`, dan log.
- `.postgres_data/`, file dump/database lokal (`*.db`, `*.sqlite`, `*.sql`).
- `storage/` (upload bukti deposit, lampiran chat, QRIS, PDF mentah, dan halaman WebP eBook hasil generate).
- `docs/ebook/` (PDF & cover sumber) dan `docs/mockup/` (gambar desain referensi) serta arsip `.zip`.

**Cara menyiapkan aset eBook secara terpisah di lingkungan baru:**
- Letakkan PDF dan cover sumber ke folder lokal `docs/ebook/` (atau unggah langsung satu per satu lewat halaman admin `/corporate/ebooks` setelah login sebagai `ADMIN_MEMBER` / `DEVELOPER`).
- Jika mengimpor secara batch dari `docs/ebook/`:
  ```bash
  npm run ebooks:import
  npm run ebooks:generate-pages
  ```

---

## Ceklis Sebelum Deploy & Hal Belum Terverifikasi

1. **Pemeriksaan Visual Browser Langsung (`414px` & `1440px`)**: Belum dijalankan langsung di browser untuk seluruh halaman dan setiap role (`COMPANY_MAIN`, `ADMIN_MEMBER`, `CONSULTANT`, `DEVELOPER`, `MEMBER`). Wajib dicek manual sebelum rilis.
2. **Google OAuth Live di Domain Produksi**: Validasi klaim token (`aud`, `iss`, `exp`, `email_verified`) sudah lolos unit test, namun login Google end-to-end dengan token asli di domain produksi belum diuji.
3. **Lupa Password (Email/OTP)**: Jalur lupa password saat ini mengarah ke `/help?q=keamanan` (bantuan Admin); belum ada integrasi SMTP/OTP mandiri.
4. **Reservasi Kode Unik Multi-Instance**: Reservasi kode unik deposit menggunakan cache in-memory Node (TTL 6 jam); aman untuk single-instance, perlu Redis/tabel DB bila dijalankan di arsitektur multi-instance/serverless.
5. **Katalog Starter Aktif (1–2 Judul)**: Pastikan minimal 1–2 eBook berstatus aktif dan ditandai `Starter` di `/corporate/ebooks` karena `GET /api/ebooks` bersifat read-only.
6. **Akun & Konfigurasi Produksi**: Buat akun admin/perusahaan/developer produksi yang baru (jangan memakai akun uji/seed lokal), set `JWT_SECRET` kuat, dan atur rekening bank serta QRIS resmi perusahaan di `/corporate` (karena fallback hardcoded sudah dihapus).
7. **Migrasi Database, Backup/Restore `pg_dump`, & Backfill Saat Deploy**:
   - Baseline skema tersedia di `prisma/migrations/0001_baseline/`. Pada database produksi baru: jalankan `npx prisma migrate deploy`. Pada database yang sebelumnya disinkronkan lewat `db push`: tandai baseline dulu dengan `npx prisma migrate resolve --applied 0001_baseline`, lalu jalankan `npx prisma migrate deploy`.
   - **Backup sebelum deploy/migrasi**:
     ```bash
     pg_dump "$DATABASE_URL" --format=custom --no-owner --no-acl -f "backup-arunika-$(date +%Y%m%d-%H%M%S).dump"
     ```
   - **Restore / Rollback bila terjadi kegagalan migrasi**:
     ```bash
     pg_restore --clean --if-exists --no-owner --no-acl -d "$DATABASE_URL" backup-arunika-YYYYMMDD-HHMMSS.dump
     ```
   - Setelah skema `Saldo Pengembang` diterapkan pertama kali, jalankan `npm run db:generate && npm run db:backfill-developer` satu kali secara idempoten.
8. **Health Check Uptime**: Arahkan monitor uptime ke `GET /api/health` (mengembalikan `200` saat koneksi PostgreSQL sehat, `503` saat terputus, tanpa membocorkan secret/data user).

---

## Indeks Dokumentasi Teknis

1. [PROJECT_STATUS.md](./PROJECT_STATUS.md) — Status seluruh fase proyek & hasil verifikasi
2. [docs/ARUNIKA-STATUS-VERIFIKASI.md](./docs/ARUNIKA-STATUS-VERIFIKASI.md) — Catatan verifikasi akhir & kesiapan pra-deploy
3. [docs/ARUNIKA-GERBANG-DEPLOY.md](./docs/ARUNIKA-GERBANG-DEPLOY.md) — Gerbang go/no-go & urutan deploy produksi
4. [docs/EBOOK-IDM-ANALYSIS.md](./docs/EBOOK-IDM-ANALYSIS.md) — Arsitektur konversi WebP watermark korporat & operasional eBook
5. [docs/01-PRD-REQUIREMENTS.md](./docs/01-PRD-REQUIREMENTS.md) — PRD & RBAC 5 Role
6. [docs/02-BUSINESS-LOGIC-ENGINE.md](./docs/02-BUSINESS-LOGIC-ENGINE.md) — Aturan matematis FIFO 5-slot, WD 10%, & Auto-Reset
7. [docs/03-DATABASE-SCHEMA.md](./docs/03-DATABASE-SCHEMA.md) — Desain skema PostgreSQL
8. [docs/04-SECURITY-AND-ANTIDDOS.md](./docs/04-SECURITY-AND-ANTIDDOS.md) — Standar keamanan berlapis
9. [AGENTS.md](./AGENTS.md) — Pedoman engineering wajib
