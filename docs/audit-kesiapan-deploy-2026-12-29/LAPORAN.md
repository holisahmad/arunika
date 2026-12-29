# Laporan Audit Kesiapan Deploy dan Operasional Produksi Arunika

Tanggal: 2026-12-29  
Acuan: [ARUNIKA-AUDIT-KESIAPAN-DEPLOY-OPERASIONAL.md](../ARUNIKA-AUDIT-KESIAPAN-DEPLOY-OPERASIONAL.md)

## Status Kesiapan: **SIAP BERSYARAT (Conditional Go)**

Aplikasi inti, keamanan header/cookie, migrasi database, proteksi storage eBook, health check 200/503, dan backup/restore terbukti solid pada uji terisolasi. Namun **produksi belum boleh go-live** sebelum beberapa prasyarat lingkungan produksi dan keputusan bisnis Cak Holis dipenuhi (terutama `NEXT_PUBLIC_APP_URL` produksi saat build, akun korporat produksi baru, verifikasi Google OAuth & OG pada domain asli, serta kebijakan single-instance + backup eksternal).

---

## 1. Environment & Konfigurasi Produksi

| Variabel | Wajib / Opsional | Status Audit Kode & Lokal | Catatan Produksi |
| :--- | :--- | :--- | :--- |
| `DATABASE_URL` | Wajib | Terkonfigurasi di `.env` lokal (`connection_limit=15&pool_timeout=10`) | Gunakan kredensial DB produksi kuat & SSL bila lintas host. |
| `DIRECT_DATABASE_URL` | Wajib (Prisma migrate) | Terkonfigurasi di `.env` lokal | Dibutuhkan untuk `prisma migrate deploy` bila memakai connection pooler. |
| `JWT_SECRET` | Wajib | Fail-closed di produksi (`src/lib/auth.ts`: wajib >= 32 karakter, melempar error di `NODE_ENV=production`) | Generate 64+ karakter acak baru di produksi, jangan pakai nilai dev. |
| `NEXT_PUBLIC_APP_URL` | Wajib untuk SEO/OG/Sitemap | Di `.env` lokal masih `http://localhost:3000` (`len=23`) | **Wajib diset `https://domain-resmi` sebelum `npm run build`** karena di-inline ke bundle & `sitemap.xml`. |
| `APP_URL` / `VERCEL_PROJECT_PRODUCTION_URL` | Opsional | Fallback server-side di `getPublicBaseUrl()` | Disarankan set `APP_URL` sama dengan domain produksi. |
| `NEXT_PUBLIC_GOOGLE_CLIENT_ID` | Opsional (jika Google Login aktif) | Terisi di `.env` lokal | **Wajib** tambahkan domain produksi ke Authorized JavaScript Origins di Google Cloud Console. |
| `NEXT_PUBLIC_APP_NAME`, `NEXT_PUBLIC_APP_TAGLINE` | Opsional | Fallback ke `BRAND_CONFIG` (`src/config/brand.ts`) | Aman. |
| `SEED_DEFAULT_PASSWORD` | Hanya setup awal | Wajib >= 8 char di `scripts/seed.mjs` | **Jangan** jalankan seed akun dev mentah ke produksi; buat akun korporat produksi baru dengan password unik. |

### Keputusan Arsitektur: Single-Instance vs Multi-Instance
- **Wajib Single-Instance** (1 proses Node.js, mis. 1 container/VPS PM2 `instances: 1`) karena state berikut berada di memori proses (`Map`):
  - Rate limiter & lockout login (`src/lib/rate-limit.ts`: `buckets`, `loginFailStore`).
  - Cache konfigurasi ringan (`src/lib/cache.ts`: `cacheStore`).
  - Konversi eBook background (`src/lib/ebook-converter.ts`) & penyimpanan file lokal (`storage/`).
- Jika di masa depan perlu multi-instance/horizontal scaling, rate limit, cache, dan object storage harus dipindahkan ke Redis + S3/R2 terlebih dahulu.

### Kesiapan Data & Payment Lokal (Read-Only Check)
- Akun di DB lokal saat ini: `MEMBER` (35), `COMPANY_MAIN` (1), `ADMIN_MEMBER` (1), `CONSULTANT` (1), `DEVELOPER` (1) — akun uji ini **tidak boleh** dibawa ke produksi.
- eBook: `18` aktif, `2` starter aktif, **`0` shareable** (`ebooksShareable: 0`). Admin perlu menandai judul mana saja yang diizinkan untuk pratinjau (`isShareable = true`) sebelum fitur bagikan pratinjau aktif untuk member.
- Pengaturan: `APP_NAME="ARUNIKA"`, `WD_FEE_PERCENT="10"`, semua `FREEZE_*` `"false"`, `COMPANY_BANK_*` & `COMPANY_QRIS_IMAGE_URL` terisi & `COMPANY_PAYMENT_LOCKED="true"`, `DEVELOPER_BALANCE_BACKFILLED_AT` tercatat.

---

## 2. Database, Migrasi, & Drill Backup/Restore

- **Baseline Migrasi**: `prisma/migrations/0001_baseline/migration.sql` bersih dan sinkron dengan `prisma/schema.prisma`.
- **Backfill Saldo Pengembang**: `scripts/backfill-developer-balance.mjs` idempoten (menandai `DEVELOPER_BALANCE_BACKFILLED_AT` di `SystemSetting` dengan row lock `FOR UPDATE`), aman dijalankan sekali sesudah migrasi pada DB yang sudah punya histori ledger lama.
- **Hasil Drill Backup & Restore Terisolasi (`arunika_audit_drill_src` → `arunika_audit_drill_dst`, sudah dibersihkan)**:
  - `pg_dump -Fc`: ukuran dump `56.906` bytes, waktu `406 ms`.
  - `pg_restore --no-owner --no-privileges`: waktu `2.829 ms`.
  - Verifikasi pasca-restore: seluruh 6 tabel uji (`users: 1`, `wallets: 1`, `cycles: 1`, `ebooks: 1`, `deposits: 1`, `ledgers: 1`) serta saldo (`referralBalance: 150000`, `cycleWithdrawableBalance: 250000`) cocok 100%.
- **Rekomendasi Retensi & Keamanan Backup Produksi**:
  - Backup harian otomatis (`pg_dump -Fc` terenkripsi GPG/age) dengan retensi minimal 14–30 hari di lokasi terpisah (off-server/object storage), plus backup folder `storage/` secara berkala.

---

## 3. Storage & Proteksi eBook

- **Ukuran Storage Lokal**:
  - `storage/` total `148,99 MB` (`1.749` file): `ebooks-pages` (`142,27 MB`, `1.668` file), `ebooks` (`6,54 MB`, `18` PDF asli), `chat` (`0,11 MB`, `3` file), `proofs` (`0,07 MB`, `59` file), `qris` (`1` file).
  - `docs/ebook/` (`80,97 MB`, `36` file sumber) tidak perlu di-deploy ke server aplikasi produksi selama `storage/ebooks/` dan `storage/ebooks-pages/` sudah disalin ke volume persisten server.
- **Proteksi Akses**:
  - Akses langsung `/storage/ebooks/*.pdf` mengembalikan **HTTP 404** (tidak terekspos di `public/`).
  - `GET /api/ebooks/[id]/stream` tanpa sesi mengembalikan **HTTP 401** (dan untuk member tetap diblokir; hanya admin/developer).
  - Pratinjau publik dibatasi maksimal `min(15, 15%)` halaman dengan token berumur 7 hari & `noindex`.
  - Konversi PDF → WebP berjalan background di panel admin, tidak membebani request baca member.

---

## 4. Health, Logging, Monitoring, & Uji Beban

- **`GET /api/health` (Server Produksi Terisolasi `arunika_audit_ops`, port `3018`)**:
  - DB sehat: **HTTP 200**, `{"status":"ok","database":"connected"}`, `Cache-Control: no-store`.
  - Simulasi DB mati (`pg_ctl stop -m fast`): **HTTP 503**, `{"status":"unavailable","database":"disconnected"}`, `Cache-Control: no-store` — **nol kebocoran secret/host/port**.
- **Ranking eBook**: `GET /api/corporate/ebooks/ranking?period=30d&segment=all` dengan sesi `DEVELOPER` mengembalikan **HTTP 200** dan agregasi DB berjalan normal.
- **Uji Beban Ringan (>100 Konkuren)**:
  - `GET /api/health` (120 request konkuren): `120/120` HTTP 200, latensi `min 269 ms`, `p50 285 ms`, `p95 290 ms`, `max 290 ms`.
  - `GET /` (120 request konkuren): `120/120` HTTP 200, latensi `min 654 ms`, `p50 658 ms`, `p95 658 ms`, `max 659 ms`.
- **Gap Monitoring Produksi (Mayor)**:
  - Belum ada ekspor log terstruktur / alert eksternal (mis. webhook/Uptime monitor pada `/api/health` dan alert error 5xx). Minimal pasang uptime checker eksternal ke `GET /api/health` + log rotation (`pm2-logrotate` / `journald`) saat go-live.

---

## 5. HTTPS, Cookie, Header, & Integrasi Eksternal

- **Header Keamanan (Terverifikasi pada `next start` `NODE_ENV=production`)**:
  - `Content-Security-Policy`: aktif (`default-src 'self'`, `frame-ancestors 'none'`, `object-src 'none'`, domain Google OAuth terizinkan).
  - `Strict-Transport-Security`: `max-age=31536000; includeSubDomains`.
  - `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(), microphone=(), geolocation=()`, `Cross-Origin-Opener-Policy: same-origin-allow-popups`.
- **Cookie Sesi**: `arunika_session` terverifikasi memiliki flag `HttpOnly`, `SameSite=Lax`, `Secure`.
- **Reverse Proxy**: Nginx/Caddy/Cloudflare di depan Node.js **wajib** meneruskan header `X-Forwarded-For` / `X-Real-IP` serta `X-Forwarded-Proto: https` agar rate limit IP dan URL publik fallback akurat.

---

## 6. Temuan & Risiko Go-Live

- **[Mayor] `NEXT_PUBLIC_APP_URL` masih `localhost` pada build lokal**: harus diisi domain HTTPS produksi sebelum `npm run build`, jika tidak `sitemap.xml` dan bundle klien akan membawa `localhost:3000`.
- **[Mayor] `ebooksShareable` = 0**: semua 18 eBook saat ini belum diizinkan dibagikan (`isShareable = false`). Perlu persetujuan & toggle admin bila fitur pratinjau langsung dibuka saat launch.
- **[Mayor] Monitoring & Backup Otomatis**: perlu setup uptime monitor `/api/health`, log rotation, dan cron `pg_dump` + backup `storage/` off-server sebelum menerima uang member nyata.
- **[Minor] Single-instance & Lupa Password**: arsitektur in-memory mewajibkan 1 proses Node.js; lupa password saat ini menggunakan alur bantuan admin terverifikasi WA (belum email/OTP mandiri).

---

## 7. Urutan Deploy Aman & Kebijakan Rollback

1. Siapkan VPS/server (PostgreSQL 17+, Node.js 22+, reverse proxy HTTPS, volume persisten `storage/`).
2. Set `.env` produksi (`DATABASE_URL`, `DIRECT_DATABASE_URL`, `JWT_SECRET` acak >= 64 char, `NEXT_PUBLIC_APP_URL=https://domain`, `NEXT_PUBLIC_GOOGLE_CLIENT_ID`).
3. Jalankan migrasi DB: `npx prisma migrate deploy` (dan `npm run db:backfill-developer` hanya jika DB berasal dari data lama).
4. Salin folder `storage/ebooks/` dan `storage/ebooks-pages/` ke volume persisten server.
5. Jalankan `npm ci && npm run build`, lalu jalankan **single-instance** (`npm run start` via PM2/systemd `instances=1`).
6. Verifikasi cepat: `GET /api/health` (200), header HSTS/CSP, login akun korporat produksi baru (bukan akun seed dev), atur rekening/QRIS resmi + kunci pembayaran, pastikan 2 eBook starter aktif.
7. Aktifkan cron backup harian DB + `storage/` serta monitor `/api/health`.

### Kebijakan Rollback
- **Rollback Aplikasi**: aman mengembalikan build/image sebelumnya selama skema DB tidak berubah destruktif.
- **Rollback Database**: **DILARANG** melakukan restore snapshot DB lama secara sembarangan setelah ada transaksi uang (deposit/WD/ledger) masuk karena transaksi setelah titik backup akan hilang. Jika terjadi bug kritis pasca-transaksi, bekukan modul terdampak lewat **Kontrol Kritikal** (`FREEZE_DEPOSIT` / `FREEZE_WD` / `FREEZE_ALL`), perbaiki kode (forward-fix), lalu buka kembali.

---

## 8. Hal yang Hanya Bisa Diverifikasi di Domain/Server Produksi

1. Login Google OAuth live pada domain HTTPS produksi.
2. Scraping Open Graph (`og:image`, judul, deskripsi) di WhatsApp / Meta / X pada domain publik asli.
3. Pengiriman tautan WhatsApp nyata, cetak/PDF materi marketing, serta unduhan CSV Panel Keuangan di browser pengguna.
4. Pengukuran FCP/LCP seluler di jaringan publik nyata dengan TLS reverse proxy aktif.

## 9. Gerbang Keputusan Cak Holis (Go / No-Go)

1. Penetapan domain produksi final (`NEXT_PUBLIC_APP_URL`) & server/VPS single-instance + lokasi backup off-server.
2. Penetapan data rekening & QRIS resmi perusahaan yang akan dikunci di produksi.
3. Pembuatan akun produksi baru (`COMPANY_MAIN`, `ADMIN_MEMBER`, `CONSULTANT`, `DEVELOPER`) tanpa password uji.
4. Penentuan eBook starter (2 judul aktif) & daftar eBook yang diizinkan dibagikan (`isShareable`).
5. Konfirmasi penerimaan mekanisme operasional awal: reset password lewat bantuan admin (sebelum email/OTP mandiri) & batas persetujuan nominal oleh `COMPANY_MAIN` / `ADMIN_MEMBER` sesuai RBAC saat ini.
6. Penentuan jadwal/waktu go-live dan penanggung jawab pantauan awal.
