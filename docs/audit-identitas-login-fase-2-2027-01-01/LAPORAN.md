# Laporan Fase 2 — Identitas Login FIFO Global

- **Tanggal**: 1 Januari 2027
- **Acuan**: `docs/FIFO-IDENTITAS-LOGIN-FASE-2.md`
- **Status**: **Selesai Fase 2 (Berhenti untuk Accept all Cak Holis)** — tidak ada fitur di luar identitas login yang diubah, tidak ada data simulasi yang dihapus, dan tidak ada `commit`, `push`, atau `deploy`.

---

## 1. Ringkasan Perubahan Alur Identitas Login

### A. Login Manual (`src/app/api/auth/login/route.ts` & `src/components/LoginClient.tsx`)
- `POST /api/auth/login` mencari akun berdasarkan `OR: [{ username }, { manualLoginId }, { email }]` secara aman tanpa duplikasi.
- Mendukung 3 bentuk input: `username` pendek, `username@myfifoglobal.com`, dan email lama selama masa transisi.
- UI login menggunakan label **Identitas login manual** dengan petunjuk jelas bahwa `@myfifoglobal.com` bukan kotak masuk email sungguhan.
- Akun `PROMO`, akun `isSuspended`, serta aturan `mustChangePassword` / `tempPasswordExpiresAt` (24 jam) tetap bekerja seperti semula.

### B. Register Manual & Cek Username (`src/lib/auth-helpers.ts`, `src/app/api/auth/register/route.ts`, `src/app/api/auth/check-username/route.ts`, `src/components/RegisterClient.tsx`)
- Menambahkan helper terpusat `LOGIN_ID_DOMAIN = "myfifoglobal.com"`, `buildManualLoginId()`, `isReservedUsername()`, dan `validateManualUsername()`.
- Nama role resmi terlarang bagi member baru (termasuk `admin`, `adminmember`, `developer`, `dev`, `owner`, `support`, `cs`, `finance`, `keuangan`, `system`, `sistem`, `fifo`, `fifoglobal`, `myfifoglobal`, `perusahaan`, `company`, `konsultan`, `consultant`, `official`, `root`, `staff`, `management`, `manajemen`, `billing`, `helpdesk`, `bantuan`).
- Register manual menyimpan `manualLoginId = username@myfifoglobal.com`, `manualLoginCreatedAt`, `contactEmail = email`, serta tetap mengisi kolom `email` lama selama masa transisi (`NOT NULL @unique`).
- UI register menampilkan akhiran `@myfifoglobal.com` terkunci dan peringatan bahwa username terkunci setelah daftar karena dipakai login dan link referral.
- Alur referral, wallet, cycle, ketentuan, dan eBook tidak diubah.

### C. Seed Akun Manajemen (`scripts/seed.mjs`)
- Seed 4 akun manajemen (`perusahaan`, `adminmember`, `konsultan`, `developer`) kini mengisi `manualLoginId = <username>@myfifoglobal.com` dan `manualLoginCreatedAt`.
- Email lokal lama (`*@arunika.local`) tetap dipertahankan sebagai transisi; password seed tidak diubah dan tidak dicetak.

### D. Login / Daftar Google Tanpa Auto-Link (`src/app/api/auth/google/route.ts`)
- Mempertahankan verifikasi `idToken` Google Identity Services.
- Lookup pertama selalu dari `googleId`. Bila sudah tertaut, **semua role termasuk manajemen** dapat login Google ke `userId` yang sama.
- **Auto-link berdasarkan `User.email` lama telah dihentikan**. Jika email Google cocok dengan `email`, `contactEmail`, atau `googleEmail` akun yang belum tertaut `googleId`, server menolak dengan HTTP **`409`** dan kode **`GOOGLE_LINK_REQUIRED`** agar user masuk manual lalu menautkan Google secara eksplisit di Pengaturan.
- User Google baru tetap melalui alur lengkapi WA/kota/persetujuan yang sudah ada dan selalu ber-role `MEMBER`; menyimpan `googleId`, `googleEmail`, `googleLinkedAt`, `contactEmail`, dengan `manualLoginId: null` (username internal hasil generate tetap dipertahankan sementara karena kolom `username` masih `NOT NULL`).
- Memperbarui `googleEmail` bila klaim Google berubah tanpa menimpa `googleLinkedAt` pertama.
- Mencatat `AuditLog` aksi **`GOOGLE_LOGIN_MANAGEMENT`** untuk setiap login Google oleh akun manajemen (`username`, `manualLoginId`, `role`, `googleEmail`, tanpa token/password).

### E. Linking Google Eksplisit (`src/app/api/auth/google/link/route.ts` & `src/components/GoogleLinkSection.tsx`)
- Endpoint baru `POST /api/auth/google/link` untuk **member dan manajemen** dengan syarat:
  - Sesi login asli (`401` bila tamu).
  - Bukan Mode Bantuan / impersonate (`403`).
  - Bukan akun promosi (`403`).
  - Wajib memiliki password manual & konfirmasi `currentPassword` benar (`403` bila salah).
  - Token Google valid & email terverifikasi (`401` bila tidak valid).
  - Satu `googleId` / `googleEmail` hanya untuk satu `userId` (`409` bila sudah dipakai user lain).
- Menyimpan `googleId`, `googleEmail`, `googleLinkedAt`, dan mengisi `contactEmail` bila masih kosong.
- Mencatat `AuditLog` **`GOOGLE_LINK_MANAGEMENT`** / **`GOOGLE_LINK_MEMBER`** tanpa token atau password.
- UI baru `GoogleLinkSection` pada tab Profil (`src/components/dashboard/ProfileTab.tsx`) menampilkan status **Akun Manual FIFO** (`username@myfifoglobal.com`) dan **Google / Gmail** (terhubung sejak kapan, atau form konfirmasi password + tombol Hubungkan Google).

---

## 2. Bukti Uji Utama (Database Uji Terisolasi — Sudah Dibersihkan)

1. **Satu `userId` dengan dua identitas masuk & Manajemen login Google hanya setelah linking eksplisit** (`verify_google_handlers_f2.mjs` pada `arunika_id_f2_g`):
   - Login Google saat belum tertaut (`member` & `developer`) -> **ditolak HTTP `409` `GOOGLE_LINK_REQUIRED`**, `googleId` tetap `null` (bukti auto-link sudah berhenti).
   - Linking eksplisit password salah -> **ditolak HTTP `403`**.
   - Linking eksplisit `developer` & `sariw` dengan password benar -> **HTTP `200`**.
   - Percobaan menautkan `googleId` milik `developer` ke akun `sariw` -> **ditolak HTTP `409`**.
   - Login Google setelah linking -> kembali ke `userId` yang sama baik untuk `DEVELOPER` maupun `MEMBER`.
2. **Audit Log Linking & Login Google Manajemen** (terbukti di `AuditLog` tanpa token/password):
   - `GOOGLE_LINK_MANAGEMENT`: `{"username":"developer","manualLoginId":"developer@myfifoglobal.com","role":"DEVELOPER","googleEmail":"dev@arunika.local","linkedAt":"2027-01-01T10:04:23.979Z"}`
   - `GOOGLE_LINK_MEMBER`: `{"username":"sariw","manualLoginId":"sariw@myfifoglobal.com","role":"MEMBER","googleEmail":"sari.kontak@example.com","linkedAt":"2027-01-01T10:04:24.181Z"}`
   - `GOOGLE_LOGIN_MANAGEMENT`: `{"username":"developer","manualLoginId":"developer@myfifoglobal.com","role":"DEVELOPER","googleEmail":"dev@arunika.local"}`
3. **Login, Register & Guard HTTP** (`verify_identity_fase2.mjs` pada `arunika_id_f2`):
   - Register username terlarang (`admin`) -> `400`; `check-username?username=fifoglobal` -> `valid: false, available: false`.
   - Register valid `sariw_test` -> menyimpan `manualLoginId: sariw_test@myfifoglobal.com`, `contactEmail: sari.kontak@example.com`, `manualLoginCreatedAt`.
   - Register duplikat -> `409`.
   - Login `sariw_test`, `sariw_test@myfifoglobal.com`, `sari.kontak@example.com`, `developer`, `developer@myfifoglobal.com`, `dev@arunika.local` -> **6/6 HTTP `200`**.
   - Login akun promosi -> **HTTP `403`**.
   - `POST /api/auth/google/link` tamu -> `401`, Mode Bantuan/impersonate -> `403`, akun promosi -> `403`/`503`.

---

## 3. Verifikasi Typecheck, Test, Build & Visual

- **`npm run typecheck`**: **Lolos** (`EXIT=0`).
- **`npm test` (penuh)**: **131/131 lolos** (`fail 0`, `skipped 0`), termasuk `tests/identity-fase1.test.mjs` dan `tests/identity-fase2.test.mjs`.
- **`npm run build`**: **Lolos** (**48/48** halaman statis & seluruh route termasuk `/api/auth/google/link`).
- **Visual Headless Chrome (`414x896` & `1440x900`)** — seluruh **6/6** pengecekan lolos (`overflowPx: 0`, `hasDomain: true` menampilkan `@myfifoglobal.com`):
  - `414x896`: `/login` (`overflowPx: 0`), `/register` (`overflowPx: 0`), `/dashboard?tab=profile` (`overflowPx: 0`, `hasMethodCard: true`).
  - `1440x900`: `/login` (`overflowPx: 0`), `/register` (`overflowPx: 0`), `/dashboard?tab=profile` (`overflowPx: 0`, `hasMethodCard: true`).

---

## 4. File yang Diubah / Ditambahkan
- `src/lib/auth-helpers.ts`
- `src/app/api/auth/check-username/route.ts`
- `src/app/api/auth/login/route.ts`
- `src/app/api/auth/register/route.ts`
- `src/app/api/auth/google/route.ts`
- `src/app/api/auth/google/link/route.ts` *(baru)*
- `src/app/api/member/dashboard/route.ts`
- `src/components/dashboard/types.ts`
- `src/components/LoginClient.tsx`
- `src/components/RegisterClient.tsx`
- `src/components/GoogleLinkSection.tsx` *(baru)*
- `src/components/dashboard/ProfileTab.tsx`
- `scripts/seed.mjs`
- `tests/identity-fase2.test.mjs` *(baru)*
- `docs/audit-identitas-login-fase-2-2027-01-01/LAPORAN.md` *(laporan ini)*

*(Perubahan Fase 1 yang belum di-commit tetap berada di working tree.)*

---

## 5. Dampak ke Fitur Lain, Risiko Serius & Yang Belum Diverifikasi
- **Dampak ke Fitur Lain**: Tidak ada perubahan logika FIFO, deposit, WD, wallet, ledger, bonus, eBook, chat, gateway, maupun panel keuangan.
- **Belum Diverifikasi**:
  - Interaksi klik popup Google Identity Services nyata di browser dengan `idToken` produksi Google Cloud (diuji menggunakan stub `oauth2.googleapis.com/tokeninfo` di database terisolasi).
  - Fitur lepas tautan Google (*unlink*), pembuatan login manual opsional dari akun Google baru, dan profil boleh dilewati ke Home sengaja **tidak** dikerjakan karena masuk lingkup fase berikutnya.

---

## 6. Rekomendasi Fase 3
1. Tambahkan alur opsional bagi user Google baru untuk membuat `manualLoginId` (`username@myfifoglobal.com`) + password, dengan validasi username terkunci setelah dibuat.
2. Tambahkan mekanisme unlink Google yang aman (hanya bila `passwordHash` sudah aktif) dan alur ubah nama dengan pencatatan `nameChangedAt`.
3. Terapkan alur pengisian profil awal yang boleh dilewati ke Home (`profileCompletedAt`) sesuai kebutuhan UX onboarding.
4. Uji popup Google Identity Services asli di staging/domain final (`https://myfifoglobal.com`).
