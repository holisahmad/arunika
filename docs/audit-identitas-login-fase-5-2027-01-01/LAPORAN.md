# Laporan Keamanan Identitas Login FIFO Global — Fase 5

Tanggal: 1 Januari 2027  
Acuan: [docs/FIFO-IDENTITAS-LOGIN-FASE-5.md](../FIFO-IDENTITAS-LOGIN-FASE-5.md)  
Status: **Selesai audit, perbaikan minimal, dan verifikasi lokal — menunggu Accept all Cak Holis**  
Git/Deploy: **Tidak ada commit, tidak ada push, tidak ada deploy**

---

## 1. Ringkasan Eksekutif

Fase 5 mengaudit seluruh jalur keamanan identitas login (Fase 1–4) dan memperbaiki hanya **gap yang terbukti** dengan perubahan minimal, ringan, tanpa dependency baru, tanpa mengubah UI, tanpa mengubah logika uang/FIFO, dan tanpa menyentuh data simulasi di database lokal utama.

Hasil audit menunjukkan fondasi keamanan existing sudah kuat (cookie `HttpOnly`/`SameSite=Lax`/`Secure` produksi, rate limit & lockout bounded, CSP & header keamanan di `next.config.mjs`, bcrypt cost 12, dummy bcrypt untuk timing login, validasi klaim token Google, `sessionVersion` revocation saat unlink). Lima gap kecil namun nyata diperbaiki:

1. **Proteksi CSRF same-origin** (`isSameOriginRequest`) belum dipasang pada endpoint mutasi identitas berbasis cookie (`login`, `google`, `google/link`, `google/unlink`, `manual-account`, `profile`).
2. **Header `Cache-Control: no-store`** (`AUTH_NO_STORE_HEADERS`) belum dipasang secara konsisten pada respons auth sensitif (`login`, `google`, `google/link`, `google/unlink`, `manual-account`, `me`).
3. **Account enumeration kecil pada akun `PROMO` di `POST /api/auth/login`**: sebelumnya mengembalikan `403` sebelum memeriksa password.
4. **Raw `console.error(...)`** masih dipakai di `google`, `google/link`, `google/unlink`, dan `manual-account` alih-alih `logStructured` yang otomatis meredaksi secret/token.
5. **Panggilan eksternal `https://oauth2.googleapis.com/tokeninfo`** di `google` dan `google/link` belum memiliki timeout (`AbortSignal.timeout(5000)`).

---

## 2. Temuan Audit (Sebelum → Sesudah)

| Area | Status Sebelum Fase 5 | Perbaikan Fase 5 |
| --- | --- | --- |
| **1. Rate limit & brute force** | Sudah bounded sliding-window di `src/lib/rate-limit.ts` (`login`: 10/mnt IP + lockout 5x gagal/15 mnt cap 5.000; `register`: 10/mnt IP; `google`: 10/mnt IP; `link`/`unlink`/`manual-account`: 8/mnt user+IP; `profile`: 10/mnt user+IP). | Dipertahankan (sudah memadai untuk single-instance). Terbukti lolos E2E brute force (`429` ke-6) & rate limit IP (`429`). |
| **2. Account enumeration** | `login` mengembalikan `403` akun `PROMO` **sebelum** `bcrypt.compare`. Status `isSuspended` sudah aman sesudah password. | Diperbaiki: `bcrypt.compare` dijalankan dulu; bila password salah mengembalikan `401 "Kredensial tidak valid."` generik. |
| **3. Verifikasi token Google** | `validateGoogleTokenClaims()` sudah memeriksa `aud`, `iss`, `exp`, `email_verified`, `sub`, `email`. Namun `fetch` ke `tokeninfo` tanpa timeout. | Diperbaiki: ditambah `signal: AbortSignal.timeout(5000)` di `google` & `google/link` agar request eksternal yang macet tidak menggantung server. |
| **4. Session & cookie** | `HttpOnly`, `SameSite=Lax`, `Secure` di production, `path: "/"`, `maxAge`, `sessionVersion` naik saat unlink/ganti password, Mode Bantuan & akun `PROMO`/`isSuspended` diblokir. | Dipertahankan. Terverifikasi pada E2E (`HttpOnly`, `SameSite=lax`). |
| **5. CSRF / Origin** | Belum ada pengecekan `Origin` pada endpoint identitas POST/PATCH. | Diperbaiki: tambah `isSameOriginRequest(request)` di `src/lib/auth-helpers.ts` (mengizinkan request tanpa header `Origin` atau same-origin dengan `Host`/`x-forwarded-host`/`APP_URL`/`NEXT_PUBLIC_APP_URL`; menolak origin lintas situs dengan `403`). Tidak mengganggu Google Identity Services popup. |
| **6. Password & logging** | bcrypt cost 12, dummy hash, tanpa password di response/audit. Namun 4 route masih memakai `console.error` mentah. | Diperbaiki: diganti ke `logStructured` + `x-request-id` aman pada error 500 di `google`, `google/link`, `google/unlink`, dan `manual-account`. |
| **7. Audit log identitas** | Login manajemen Google, link/unlink member & manajemen, buat akun manual, dan ubah nama sudah teraudit tanpa password/token. | Dipertahankan; email Google manajemen tetap tercatat sesuai keputusan. |
| **8. Privasi referral/landing/marketing** | `/r/[username]` hanya mengirim `{ username, fullName, waNumber, referralCode }` ke `LandingParallax`. `waNumber` hanya dipakai di tautan `wa.me` (tidak dicetak sebagai teks). | Dipertahankan sebagaimana Fase 4; tidak ada perubahan perilaku `wa.me`. |
| **9. Cache header auth sensitif** | Belum disetel eksplisit `no-store` di endpoint identitas. | Diperbaiki: `AUTH_NO_STORE_HEADERS` (`Cache-Control: no-store, no-cache, must-revalidate, private`, `Pragma: no-cache`) dipasang pada `login`, `google`, `google/link`, `google/unlink`, `manual-account`, `me`, dan respons error `403` `profile`. |
| **10. Regresi Fase 1–4** | — | Seluruh test Fase 1–4 dan Fase 5 lolos (**140/140**). |

---

## 3. File yang Berubah (Fase 5)

**File baru:**
- `tests/identity-fase5.test.mjs`
- `docs/audit-identitas-login-fase-5-2027-01-01/LAPORAN.md`

**File diubah:**
- `src/lib/auth-helpers.ts` (`AUTH_NO_STORE_HEADERS`, `isSameOriginRequest()`)
- `src/app/api/auth/login/route.ts` (CSRF same-origin, `no-store`, anti-enumeration `PROMO`)
- `src/app/api/auth/google/route.ts` (CSRF same-origin, `no-store`, timeout 5s `tokeninfo`, `logStructured`)
- `src/app/api/auth/google/link/route.ts` (CSRF same-origin, `no-store`, timeout 5s `tokeninfo`, `logStructured`)
- `src/app/api/auth/google/unlink/route.ts` (CSRF same-origin, `no-store`, `logStructured`)
- `src/app/api/auth/manual-account/route.ts` (CSRF same-origin, `no-store`, `logStructured`)
- `src/app/api/auth/me/route.ts` (`no-store`)
- `src/app/api/profile/route.ts` (CSRF same-origin)

*(Tidak ada perubahan UI; seluruh perubahan Fase 1–4 tetap utuh.)*

---

## 4. Hasil Verifikasi

### 4.1 Typecheck, Test Penuh, dan Build
- `npm run typecheck`: **LOLOS (exit 0)**
- `npm test`: **140/140 LOLOS, 0 gagal** (`9.5s`)
- `npm run build`: **LOLOS (50/50 halaman)**

### 4.2 E2E Database Terisolasi (`arunika_id_f5`)
Dijalankan dengan `verify_identity_fase5.mjs` (DB uji dibuat bersih lalu dihapus kembali):
- **CSRF cross-origin** (`Origin: https://evil.example.com`) ditolak **`403` + `Cache-Control: no-store`** pada `login`, `google`, `google/link`, `google/unlink`, `manual-account`, dan `profile`.
- **Anti-enumeration `PROMO`**: login `promo_f5` dengan password salah mengembalikan **`401 "Kredensial tidak valid."` + `no-store`**.
- **Login sah**: `200` + `no-store` + cookie `HttpOnly; SameSite=lax`.
- **`/api/auth/me`**: `200` + `no-store`.
- **Brute force lockout**: 5x gagal `401` → percobaan ke-6 terkunci **`429`**.
- **Rate limit IP**: burst >10 request/menit dari IP sama memicu **`429`**.
- Hasil akhir: **`FASE5_E2E_PASSED`**, lalu **`DROP DATABASE arunika_id_f5`**.

### 4.3 Visual
- **Tidak perlu uji visual ulang** karena tidak ada file UI yang berubah pada Fase 5.

---

## 5. Dampak Fitur Lain & yang Belum Terverifikasi

- **Tidak ada dampak** pada logika uang, FIFO, deposit, WD, wallet, ledger, bonus, eBook, chat, gateway, panel keuangan, SEO landing publik, atau data simulasi DB lokal utama.
- **Belum terverifikasi**:
  1. Verifikasi live ke endpoint Google `oauth2.googleapis.com/tokeninfo` dengan Client ID & popup Google produksi nyata (menunggu konfigurasi produksi).
  2. Flag cookie `Secure` pada HTTPS produksi penuh (pengujian lokal memakai HTTP `127.0.0.1` dengan `NODE_ENV=production` pada `next start`, di mana perilaku produksi tetap mengaktifkan `secure: process.env.NODE_ENV === "production"`).
  3. Batas arsitektur rate limiter in-memory (`src/lib/rate-limit.ts`) tetap optimal untuk deploy **single-instance/VPS**; bila kelak berpindah ke multi-instance/serverless, counter perlu dipindah ke store bersama.

---

## 6. Status Akhir

Semua verifikasi Fase 5 lolos. **Berhenti di sini untuk Accept all Cak Holis.**
