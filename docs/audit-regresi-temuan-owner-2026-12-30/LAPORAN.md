# Laporan Audit Regresi 20 Pending Changes Perbaikan Temuan Owner & Kesiapan Presentasi/Deploy — Arunika

- **Tanggal**: 30 Desember 2026
- **Acuan**: `docs/ARUNIKA-AUDIT-REGRESI-TEMUAN-OWNER.md`
- **Status Putusan Kode**: **Lulus Regresi — Siap Commit** (0 temuan Kritis, 0 temuan Mayor pada kode; gerbang deploy produksi tetap **Siap Bersyarat** menunggu pengisian konfigurasi & keputusan go-live oleh Owner).

---

## 1. Ringkasan Eksekutif & Klasifikasi Temuan

| Tingkat | Jumlah | Ringkasan |
| --- | :---: | --- |
| **Kritis** | **0** | Tidak ada celah kebocoran rahasia, IDOR, inkonsistensi saldo/FIFO, maupun drift migrasi pada 20 perubahan lokal. |
| **Mayor** | **0** | Tidak ada bug fungsional atau regresi pada build, test, role isolation, maupun tampilan `414x896`/`1440x900`. *(Gerbang produksi yang memang sengaja belum diisi dicatat terpisah pada Bagian 5).* |
| **Minor** | **3** | (1) 3 pesan toast inline di `corporate/promo/page.tsx` dan beberapa tampilan angka di `DepositTab.tsx`/`WalletTab.tsx` masih memakai `.toLocaleString("id-ID")` pada nilai bertipe `number` alih-alih `formatRupiahSafe`; (2) pembersihan berkas bukti transfer lama di `storage/wd-proofs/` mengandalkan retensi arsip backup/SOP operasional; (3) status kerja memiliki 20 perubahan lokal menunggu perintah commit. |

---

## 2. Bukti Verifikasi Teknis & Keamanan

### A. Git Status, Kelayakan File & Secret Scan
- `git status --short`: **20 entri** (`16` file termodifikasi, `4` entri baru berupa dokumentasi audit/perbaikan dan route `/api/withdrawals/proof/`). Tidak ada `.env`, database lokal, cache `.next`, backup, maupun berkas sensitif.
- Pemindaian pola secret (`sk_live`, `sk_test`, `xnd_`, `AIza`, `BEGIN PRIVATE KEY`, `password`/`secret` literal) pada seluruh `git diff`: **0 kecocokan**.

### B. Typecheck, Test Suite, Build & Baseline Migrasi
- `npm run typecheck`: **Lolos** (`tsc --noEmit` exit `0`).
- `npm test`: **126/126 lolos** (`fail 0`, `skipped 0`), mencakup test regresi `formatRupiahSafe`, `totalEstimatedCost`, `wd-proof` authz, FIFO race, rekonsiliasi, anti-fraud, backup, dan SEO.
- `npm run build`: **Lolos** (`45/45` halaman statis & seluruh route API termasuk `/api/withdrawals/proof/[file]`).
- `prisma migrate diff` pada database kosong terisolasi `arunika_audit_owner_regresi` dari `prisma/migrations/0001_baseline/migration.sql` ke `prisma/schema.prisma`: **`No difference detected` (exit `0`)**.

### C. IDOR Bukti Deposit/WD, Role Isolation & Retensi
- **IDOR `/api/deposits/proof/[file]` & `/api/withdrawals/proof/[file]`** (diuji nyata pada `arunika_audit_owner_regresi`):
  - Tamu tanpa sesi: **`401`**
  - `MEMBER` lain bukan pemilik: **`403`**
  - `COMPANY_MAIN` mengakses `/api/withdrawals/proof/[file]`: **`403`**
  - Pemilik transaksi & `ADMIN_MEMBER`/`DEVELOPER`: **`200`** (`Content-Type: image/webp`, `Cache-Control: private, no-store`, `X-Content-Type-Options: nosniff`, validasi nama file ketat anti *path traversal*).
- **Isolasi `COMPANY_MAIN` pada `/api/corporate/finance`**:
  - Respons terverifikasi tidak mengandung `activationFee`, `developerFee`, `developerBalance`, `uniqueCodePool`, maupun `proofImageUrl` (`null`).
  - Rekonsiliasi wallet-ledger **Seimbang (`Selisih Rp0`)**.
- **Ekspor CSV Pribadi (`WalletTab.tsx`)**:
  - Seluruh sel dilewatkan fungsi `safeCell` yang menetralkan awalan formula (`=`, `+`, `-`, `@`, `\t`, `\r`) dengan prefix `'` dan mengunduh CSV lokal dari sisi klien.
- **Backup & Retensi (`scripts/backup-arunika.mjs`)**:
  - Direktori `storage` (termasuk `storage/proofs/` dan `storage/wd-proofs/`) ikut diarsipkan, dienkripsi AES-256-GCM, dan diverifikasi SHA-256 dengan rotasi retensi (`BACKUP_RETENTION_DAYS`, default 7 hari).

---

## 3. Verifikasi Visual (`414x896` & `1440x900`) & Paket Presentasi Owner
- **Uji Visual Terisolasi (34 pengecekan lintas 17 rute x 2 viewport `414x896` & `1440x900`)**:
  - Rute diuji: `/r/nadiapratama`, `/login`, `/register?ref=nadiapratama`, `/ketentuan`, `/help`, `/dashboard`, `/dashboard?tab=deposit`, `/dashboard?tab=wallet`, `/dashboard?tab=network`, `/dashboard?tab=profile`, `/ebooks`, `/marketing`, `/corporate`, `/corporate/tasks`, `/corporate/finance`, `/corporate/chat`, `/corporate/promo`.
  - Seluruh **34/34** pengecekan menghasilkan `overflowPx: 0`, `hasNaN: false`, `errs: 0` (0 console/runtime error).
- **Kesiapan Data Presentasi Owner**:
  - Paket `D:\arunika-screenshot-owner-presentasi-2026-12-30.zip` (**2.999.326 byte**, 17 PNG `414x896`) dibangun dari **55 deposit organik nyata + 1 akun promosi** melalui API aplikasi:
    - `Arus Masuk`: **Rp31.088.034** > `WD Bersih`: **Rp1.070.000** -> `Arus Kas Bersih Periode`: **Rp30.018.034** (positif wajar).
    - `Rekonsiliasi`: **Seimbang (Selisih Rp0)**.
    - `Member Promosi`: `Kas Bebas Setelah Cadangan` **Rp5.696.000**, `Estimasi Biaya Batch` **Rp2.779.995** (tanpa `RpNaN`).
- **Banner Konfigurasi Awal (`/corporate`)**:
  - Tampil bagi `ADMIN_MEMBER`/`DEVELOPER` ketika `COMPANY_BANK_ACCOUNT` atau `NEXT_PUBLIC_GOOGLE_CLIENT_ID` belum terisi.

---

## 4. Fitur Nonaktif Jujur & Gerbang Deploy yang Masih Terbuka
Sesuai `docs/ARUNIKA-GERBANG-DEPLOY.md`, hal berikut **bukan bug kode**, melainkan konfigurasi produksi yang masih menunggu keputusan/pengisian Owner sebelum go-live:
1. **Domain HTTPS, VPS single-instance & PostgreSQL produksi** (termasuk `APP_URL` / `NEXT_PUBLIC_APP_URL` sebelum build ulang final).
2. **Rekening & QRIS resmi perusahaan** (`COMPANY_BANK_ACCOUNT`, gambar QRIS) serta **penggantian seluruh akun korporat produksi** (tidak memakai akun/password seed dev).
3. **Integrasi Opsional**:
   - **Google Login**: nonaktif jujur selama `NEXT_PUBLIC_GOOGLE_CLIENT_ID` kosong.
   - **Payment Gateway Xendit**: mode produksi menunggu kunci API & webhook token resmi (`PAYMENT_GATEWAY_ALLOW_MOCK=false` di produksi).
   - **Email Adapter & Ops Alert**: nonaktif jujur selama `EMAIL_NOTIFICATIONS_ENABLED=false` dan `OPS_ALERT_WEBHOOK_URL` kosong.
4. **Katalog eBook**: penentuan 2 judul starter final dan judul yang diizinkan untuk pratinjau publik (`isShareable`, saat audit awal masih 0 judul diizinkan di produksi).

---

## 5. Rekomendasi Berurutan
1. **Commit 20 Pending Changes**: Setelah Cak Holis menyatakan *Accept all*, lakukan `commit` (dan `push` bila diminta) karena seluruh regresi, IDOR, `migrate diff`, `typecheck`, `126/126` test, `build`, dan visual `414`/`1440` sudah lolos bersih.
2. **Lengkapi Gerbang Deploy Produksi**: Isi domain final, rekening/QRIS resmi, akun korporat baru, backup off-server terenkripsi, dan tentukan status Google Login / Xendit / Email / eBook starter sebelum membuka pendaftaran publik.
3. **Perapian Minor Pasca-Commit (Opsional)**: Ganti 3 sisa `.toLocaleString("id-ID")` di pesan toast `corporate/promo/page.tsx` serta tampilan nominal di `DepositTab.tsx`/`WalletTab.tsx` ke `formatRupiahSafe` demi konsistensi penuh.

*(Catatan kebersihan: database sementara `arunika_audit_owner_regresi`, server uji `3119`, dan berkas bukti uji sementara di `storage/` sudah dibersihkan.)*
