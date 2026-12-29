# Laporan Audit Keamanan ARUNIKA

- **Tanggal Audit**: 2026-12-29
- **Commit `HEAD` yang Diaudit**: `dfebb0e20d9ec0a517bde1b230961a5704dee8b1` (`dfebb0e`)
- **Lingkungan Uji**: Server Next.js lokal terisolasi (`127.0.0.1:3004`) terhubung ke database uji terisolasi **`arunika_audit_sec`** di PostgreSQL lokal (`127.0.0.1:5436`), plus audit statis kode/konfigurasi dan `npm audit`. Database `arunika_audit_sec` telah dihapus setelah audit selesai.
- **Bukti & Skrip Aman**:
  - `docs/audit-keamanan-2026-12-29/run-security-audit.mjs`
  - `docs/audit-keamanan-2026-12-29/security-evidence.json`
  - `docs/audit-keamanan-2026-12-29/npm-audit.json`

---

## 1. Ringkasan Hasil per Area

| Area | Status | Ringkasan |
|---|---|---|
| **1. Secret & Konfigurasi** | **Lolos** | `.env` tidak ter-track di Git (`git ls-files` hanya `.env.example`); `resolveJwtSecret()` fail-closed di `NODE_ENV === "production"` jika `< 32` karakter; tidak ada secret/password hardcoded di source atau dokumentasi. |
| **2. Autentikasi & Sesi** | **Lolos (dengan catatan Minor)** | `bcryptjs` hash, cookie `httpOnly`, `sameSite: "lax"`, `secure` aktif di `production`, brute-force login dibatasi `429` setelah 5 percobaan gagal, `sessionVersion` membatalkan sesi lama setelah ganti password (`401`), dan suspend membatalkan sesi aktif (`401`). *(Minor: lupa password masih manual via Admin `/help`).* |
| **3. Otorisasi & Isolasi Role** | **Lolos** | Guest ditolak `401` di semua endpoint terproteksi; `COMPANY_MAIN` ditolak `403` di `/api/admin/controls`; `ADMIN_MEMBER` ditolak `403` untuk `WD_FEE_PERCENT` & `SUSPEND_USER`; IDOR tiket/review ditolak `403`; impersonasi diblokir `403` pada ganti password, ubah profil/WA, lock rekening, buat tiket, dan kontrol admin. |
| **4. API & Validasi Input** | **Lolos** | Mass assignment pada `/api/auth/register` (`role: "DEVELOPER"`, `developerBalance: 999999999`) diabaikan server (`MEMBER`, saldo `0`); tidak ditemukan `$queryRawUnsafe`/`$executeRawUnsafe` atau `dangerouslySetInnerHTML` di `src/`. |
| **5. File & Upload** | **Lolos** | SVG berbahaya yang disamarkan sebagai `image/png` ditolak (`400`); path traversal `..%2F..%2F.env` pada bukti transfer dan gambar chat ditolak (`400`); member mengakses `/api/ebooks/[id]/stream` (PDF asli) ditolak (`403`); header `X-Content-Type-Options: nosniff` aktif. |
| **6. Rekening & Data Sensitif** | **Lolos** | Masking nomor rekening & WA di endpoint non-admin/publik; lock rekening transaksional (`FOR UPDATE`); snapshot bank WD dimasking pada respons API. |
| **7. Header, Browser, & Supply Chain** | **Perlu Perhatian (2 Mayor)** | Header dasar (`nosniff`, `DENY`, `Referrer-Policy`, `Permissions-Policy`, `COOP`) aktif, tetapi **CSP** dan **HSTS** belum diset (`null`); `npm audit` melaporkan **8 kerentanan** (7 High, 1 Moderate). |
| **8. Audit Log & Kontrol Kritikal** | **Lolos** | `FREEZE_WD` tanpa alasan (`400`) dan `FREEZE_ALL` tanpa kata `BEKUKAN` (`400`) ditolak server; `FREEZE_REGISTER` benar-benar memblokir pendaftaran di API (`503`). |
| **9. Database & Ketahanan** | **Lolos (dengan catatan Minor)** | Unique constraint, row locking `FOR UPDATE`, dan transaksi atomik lolos uji; rate limiter & reservasi kode unik masih in-memory (single-instance). |

---

## 2. Temuan Detail per Severity

### Temuan Kritis
- **Tidak ada temuan kritis.**

### Temuan Mayor (Pra-Deploy)

1. **M1 — 8 Kerentanan Dependency pada `npm audit` (7 High, 1 Moderate)**
   - **Lokasi**: `package.json` / `package-lock.json` (`docs/audit-keamanan-2026-12-29/npm-audit.json`)
   - **Bukti**:
     - `next` (moderate, `9.3.4-canary.0 - 16.3.0-preview.10`)
     - `sharp` (high, `<=0.35.5-rc.1`)
     - `zod` (high, `<4.6.6`)
     - `prisma`, `@prisma/config`, `effect`, `deepmerge-ts` (high)
     - `postcss` (high, `<=8.5.22`)
   - **Dampak**: Berpotensi mewarisi celah keamanan library pihak ketiga bila dijalankan tanpa pembaruan versi patch/minor yang kompatibel.
   - **Rekomendasi**: Jalankan pembaruan terukur (terutama `next` patch terbaru yang aman, `sharp`, `postcss`, dan evaluasi `zod`/`prisma`) di cabang terpisah lalu uji ulang `typecheck`, `test`, dan `build` sebelum rilis produksi.

2. **M2 — Belum Ada Header `Content-Security-Policy` (CSP) dan `Strict-Transport-Security` (HSTS)**
   - **Lokasi**: `next.config.mjs` (hasil cek `headersCheck` pada `GET /`)
   - **Bukti**: `csp: null`, `hsts: null` (sementara `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, dan `Cross-Origin-Opener-Policy` sudah aktif).
   - **Dampak**: Tanpa CSP, pertahanan berlapis terhadap injeksi skrip/frame eksternal lebih lemah; tanpa HSTS (di balik HTTPS produksi), browser tidak dipaksa selalu memakai HTTPS sejak koneksi awal.
   - **Rekomendasi**: Tambahkan header `Strict-Transport-Security` (khusus `NODE_ENV === "production"`) dan `Content-Security-Policy` yang mengizinkan origin aplikasi serta Google Sign-In (`accounts.google.com`) di `next.config.mjs` / proxy produksi.

### Temuan Minor

1. **m1 — Lupa Password Belum Otomatis (Email/OTP)**
   - Saat ini pengguna yang lupa password diarahkan ke `/help?q=keamanan` untuk verifikasi Admin. Belum ada jalur reset password mandiri berbasis email/OTP.
2. **m2 — Rate Limiter & Reservasi Kode Unik Masih In-Memory**
   - Aman untuk server single-instance, namun jika dideploy ke multi-instance/serverless, rate limit (`5 req/menit`) dan cache kode unik akan terpisah per instance.
3. **m3 — Endpoint `/api/auth/check-username` Memungkinkan Cek Ketersediaan Username**
   - Dibutuhkan untuk UX registrasi dan sudah dibatasi rate limit, namun tetap dapat dipakai untuk memeriksa apakah suatu username sudah terdaftar.

---

## 3. Daftar Endpoint & Role yang Diuji Nyata vs Dibaca dari Kode

### Diuji Nyata via HTTP ke Server Terisolasi (`127.0.0.1:3004` + `arunika_audit_sec`)
- **Guest (tanpa sesi)**: `GET /`, `GET /api/member/dashboard` (`401`), `GET /api/corporate/overview` (`401`), `GET /api/admin/members` (`401`), `POST /api/admin/controls` (`401`), `GET /api/deposits` (`401`), `GET /api/withdrawals` (`401`), `GET /api/tickets` (`401`), `GET /api/ebooks` (`401`), `PUT /api/bank-account` (`401`), `POST /api/auth/register` (uji mass assignment -> `200`, role tetap `MEMBER`, saldo `0`; serta `503` saat `FREEZE_REGISTER` aktif), `POST /api/auth/login` (uji brute force -> `401` × 5 lalu `429` × 7).
- **Member (`sec_member_a`, `sec_member_b`)**: `POST /api/auth/change-password` (`200`) + cek sesi lama (`401`), IDOR `GET /api/chat?ticketId=...` milik member B (`403`), IDOR `POST /api/deposits/fake-id/review` (`403`), upload SVG disamarkan PNG ke `POST /api/deposits` (`400`), `GET /api/ebooks/[id]/stream` (`403`).
- **Impersonate (`ADMIN_MEMBER` menyamar sebagai `sec_member_a`)**: `POST /api/auth/change-password` (`403`), `PATCH /api/profile` (`403`), `PUT /api/bank-account` (`403`), `POST /api/tickets` (`403`), `POST /api/admin/controls` (`403`).
- **Admin Member (`sec_admin`)**: Path traversal `GET /api/deposits/proof/..%2F..%2F.env` (`400`) & `GET /api/chat/image/..%2F..%2F.env` (`400`), `POST /api/admin/controls` tanpa alasan (`400`), `FREEZE_ALL` tanpa `BEKUKAN` (`400`), `WD_FEE_PERCENT` (`403`), `SUSPEND_USER` (`403`), `FREEZE_REGISTER` (`200`).
- **Company Main (`sec_comp`)**: `POST /api/admin/controls` (`403`).
- **Developer (`sec_dev`)**: `SUSPEND_USER` aktif (`200`) -> cek sesi member tersuspend (`401`), lalu pulihkan (`200`).

### Dibaca dari Kode (Statis)
- `src/lib/auth.ts`, `next.config.mjs`, `src/app/api/auth/login/route.ts`, `src/app/api/deposits/proof/[file]/route.ts`, `src/app/api/chat/image/[file]/route.ts`, `src/app/api/ebooks/[id]/stream/route.ts`, serta pemindaian `$queryRawUnsafe` / `$executeRawUnsafe` / `dangerouslySetInnerHTML` di seluruh `src/`.

---

## 4. Bagian Belum Terverifikasi

1. **Google OAuth Live di Domain Produksi HTTPS**: Belum dapat diuji end-to-end dengan token asli Google karena origin lokal bukan domain produksi.
2. **Perilaku `NODE_ENV=production` Cookie `Secure` di Belakang Reverse Proxy HTTPS**: Terlihat di kode (`secure: process.env.NODE_ENV === "production"`), belum diuji pada reverse proxy HTTPS produksi.
3. **Backup & Restore Database Produksi**: Belum diuji di lingkungan produksi.

---

## 5. Rekomendasi Perbaikan Berurutan Sebelum Deploy

1. **Upgrade dependency rentan** (`npm audit fix` / pembaruan terkontrol untuk `next`, `sharp`, `postcss`, `zod`, `prisma`) lalu jalankan ulang `typecheck`, `test`, dan `build`.
2. **Tambahkan `Content-Security-Policy` dan `Strict-Transport-Security`** di `next.config.mjs` (atau layer reverse proxy produksi).
3. **Siapkan gerbang operasional produksi**: `JWT_SECRET` acak `>= 64` karakter, akun admin/perusahaan/developer baru (non-seed), verifikasi `NEXT_PUBLIC_APP_URL` & Google OAuth origin, serta prosedur backup DB sebelum `db:push` + `db:backfill-developer`.

---

## 6. Konfirmasi Kepatuhan Audit

- **Database uji `arunika_audit_sec`** sudah dihapus (`DROP DATABASE IF EXISTS arunika_audit_sec`); database utama lokal tidak tersentuh.
- **Tidak ada kode aplikasi yang diubah** (`src/`, `prisma/`, `package.json` tidak berubah).
- **Tidak ada commit, push, maupun deploy.**
- **Server uji port `3004`** telah dihentikan.
