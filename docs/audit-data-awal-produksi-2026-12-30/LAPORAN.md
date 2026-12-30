# Laporan Audit Data Awal Produksi & Default Aman — Arunika

- **Tanggal**: 30 Desember 2026
- **Acuan**: `docs/ARUNIKA-AUDIT-DATA-AWAL-PRODUKSI.md`
- **Putusan**: **Default Kode Fail-Closed Aman**, dengan **2 Perbaikan Pengaman Langsung** pada skrip seed/simulasi dan **5 Keputusan Produksi** yang tetap menunggu Owner sebelum go-live.

---

## 1. Klasifikasi Temuan

| Tingkat | ID | Temuan & Status |
| --- | --- | --- |
| **Kritis** | — | **0 temuan** setelah perbaikan langsung di bawah (JWT, webhook, gateway mock, Google Login, Email, dan Alert sudah fail-closed di produksi). |
| **Mayor** | **M1** | *(Diperbaiki langsung)* **`scripts/seed.mjs:54-69`** sebelumnya membuat 4 akun korporat (`perusahaan`, `adminmember`, `konsultan`, `developer`) tanpa memaksa ganti password saat login pertama di produksi. **Perbaikan**: `mustChangePassword` kini otomatis `true` bila `NODE_ENV === "production"` atau `SEED_FORCE_PASSWORD_CHANGE === "true"`. |
| **Mayor** | **M2** | *(Diperbaiki langsung)* **`scripts/simulate-operations.mjs:30`** (`sim_m*`) belum memblokir eksekusi pada `NODE_ENV === "production"`. **Perbaikan**: ditambahkan guard fail-closed yang melempar error bila dijalankan di environment produksi. |
| **Mayor** | **M3** | *(Catatan Lisensi / Keputusan Owner)* **`package.json` memakai `mupdf` (`^1.28.6`)** yang berlisensi **AGPL-3.0** pada `scripts/ebook-converter.mjs` & `scripts/generate-ebook-pages.mjs` (tidak diimpor di runtime halaman publik). **Rekomendasi**: jalankan konversi PDF secara offline/terpisah atau pertimbangkan penggantian ke pustaka Apache-2.0 (`pdfjs-dist`) / pembelian lisensi komersial bila diperlukan kebijakan hukum perusahaan. |
| **Minor** | **m1** | Rekening perusahaan (`COMPANY_BANK_ACCOUNT`) & QRIS sengaja **tidak** diisi di `scripts/seed.mjs`, sehingga `/corporate` menampilkan banner pengingat konfigurasi awal hingga Owner mengisi rekening resmi. |
| **Minor** | **m2** | Font (`Plus Jakarta Sans`, `Inter`, `JetBrains Mono` via `next/font/google` — **SIL OFL 1.1**) dan aset `public/images/*` (dihasilkan oleh `scripts/generate-assets.mjs`) bebas risiko hak cipta pihak ketiga. |

---

## 2. Verifikasi Default Fail-Closed & `.env.example`
- **`JWT_SECRET`** (`src/lib/auth.ts`): Fail-closed di `NODE_ENV === "production"` (melempar error bila kosong atau < 32 karakter).
- **Payment Gateway & Mock Mode** (`src/lib/payment-gateway.ts:48-74`): `isMockGatewayAllowed()` bernilai `false` di produksi kecuali secara eksplisit `PAYMENT_GATEWAY_ALLOW_MOCK="true"` + `PAYMENT_GATEWAY_MODE="mock"`. Di `.env.example`, default produksi sudah `PAYMENT_GATEWAY_ALLOW_MOCK="false"`. Bila `XENDIT_SECRET_KEY` & `XENDIT_WEBHOOK_TOKEN` kosong di produksi, `isConfigured` bernilai `false` dan `getExpectedWebhookToken()` mengembalikan `""` (webhook selalu ditolak).
- **Google OAuth** (`src/app/api/auth/google/route.ts`): Nonaktif jujur bila `NEXT_PUBLIC_GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_ID` kosong.
- **Email & Ops Alert** (`src/lib/email-adapter.ts`, `src/lib/observability.ts`): Nonaktif jujur secara default (`EMAIL_NOTIFICATIONS_ENABLED="false"`, `OPS_ALERT_WEBHOOK_URL=""`).
- **Akun Seed & `sim_m*`**: Tidak ada akun `sim_m*` maupun eBook demo yang masuk ke `scripts/seed.mjs`.

---

## 3. Keputusan yang Masih Menunggu Owner (Gerbang Deploy)
Sesuai `docs/ARUNIKA-GERBANG-DEPLOY.md`, item berikut **bukan default kode** dan wajib diputuskan/diisi Owner saat go-live:
1. Domain HTTPS final (`APP_URL`, `NEXT_PUBLIC_APP_URL`) & VPS/PostgreSQL produksi.
2. Rekening bank & gambar QRIS resmi perusahaan.
3. Kredensial awal & penggantian password 4 akun korporat produksi.
4. Aktivasi Google Login, kunci Xendit produksi (`XENDIT_SECRET_KEY`, `XENDIT_WEBHOOK_TOKEN`), dan Email/Alert webhook.
5. Penentuan 2 judul eBook starter resmi, hak distribusi, dan izin pratinjau publik (`isShareable`).
