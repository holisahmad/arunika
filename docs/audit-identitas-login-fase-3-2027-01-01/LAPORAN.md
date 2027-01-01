# Laporan Implementasi Identitas Login FIFO Global — Fase 3

Tanggal: 1 Januari 2027  
Acuan: [docs/FIFO-IDENTITAS-LOGIN-FASE-3.md](../FIFO-IDENTITAS-LOGIN-FASE-3.md)  
Status: **Selesai implementasi dan verifikasi lokal — menunggu Accept all Cak Holis**  
Git/Deploy: **Tidak ada commit, tidak ada push, tidak ada deploy**

---

## 1. Ringkasan Eksekutif

Fase 3 melengkapi siklus hidup identitas login ganda dan onboarding profil di atas hasil Fase 1 dan Fase 2 tanpa menimpa perubahan sebelumnya, tanpa mengubah logika FIFO/keuangan/deposit/WD/eBook/chat, dan tanpa menghapus data simulasi di database lokal utama.

Fitur utama yang diselesaikan:
1. **Pembuatan akun manual opsional (`username@myfifoglobal.com` + password)** bagi user yang mendaftar dengan Google saja.
2. **Pemutusan (unlink) Google yang aman** bagi member dan manajemen, dengan pengaman akun Google-only, konfirmasi password saat ini, dialog konfirmasi dampak, rotasi `sessionVersion`, pencabutan cookie sesi, dan audit log.
3. **Onboarding profil yang boleh dilewati** (`/dashboard?tab=profile&onboarding=1`) dengan tombol **Lewati dulu, lihat Home**, tanpa mengisi `profileCompletedAt`, serta pengingat non-blocking di Home bila profil dasar belum lengkap.
4. **Username terkunci dan perubahan nama teraudit** melalui `PATCH /api/profile` dengan pengisian `nameChangedAt` dan `profileCompletedAt`.

---

## 2. Alur Buat Akun Manual dari Google

Endpoint baru: `src/app/api/auth/manual-account/route.ts` (`POST /api/auth/manual-account`).

- **Siapa yang boleh**: hanya `MEMBER` dengan sesi login asli (bukan tamu, bukan Mode Bantuan/impersonate, bukan akun promosi `accountType === "PROMO"`) yang belum memiliki `manualLoginId` maupun `passwordHash`.
- **Validasi** (menggunakan helper Fase 2 di `src/lib/auth-helpers.ts`):
  - normalisasi huruf kecil & format username;
  - blokir username role resmi terlarang;
  - cek keunikan terhadap `username` dan `manualLoginId`;
  - validasi panjang/kebijakan password dan kecocokan konfirmasi password.
- **Penyimpanan atomik**:
  - `username` diganti satu kali dari username internal hasil generate menjadi username pilihan user;
  - `manualLoginId` disetel ke `<username>@myfifoglobal.com`;
  - `passwordHash` disimpan dengan hash bcrypt;
  - `manualLoginCreatedAt` diisi waktu pembuatan;
  - **`referralCode` lama tidak diubah** sehingga kode referral existing tetap berfungsi.
- **Penyegaran sesi & audit**:
  - Cookie sesi JWT diperbarui agar langsung membawa `username` final;
  - Audit log mencatat aksi `CREATE_MANUAL_ACCOUNT` berisi `oldUsername`, `newUsername`, `manualLoginId`, `referralCodeKept`, dan `role` tanpa password.
- **UI**: Form opsional di `src/components/GoogleLinkSection.tsx` menampilkan input username dengan akhiran `@myfifoglobal.com` terkunci, password, konfirmasi password, serta peringatan bahwa username tidak dapat diubah setelah disimpan.

### Bukti Username Final & `referralCode` Tetap (E2E DB Terisolasi)
Pada pengujian database terisolasi `arunika_id_f3`, user Google awal dengan `username` internal `guser_ab12` dan `referralCode` `GUSR-99` membuat akun manual `sari_final`:
- Audit log yang tercatat:
  ```json
  {
    "action": "CREATE_MANUAL_ACCOUNT",
    "metadataJson": "{\"oldUsername\":\"guser_ab12\",\"newUsername\":\"sari_final\",\"manualLoginId\":\"sari_final@myfifoglobal.com\",\"referralCodeKept\":\"GUSR-99\",\"role\":\"MEMBER\"}"
  }
  ```
- Login manual (`sari_final@myfifoglobal.com` / `sari_final`) dan login Google tetap mengarah ke `userId` yang sama, dan `referralCode` tetap `GUSR-99`.

---

## 3. Alur Unlink Google yang Aman

Endpoint baru: `src/app/api/auth/google/unlink/route.ts` (`POST /api/auth/google/unlink`).

- **Pengaman wajib**:
  - Tolak bila tamu (`401`);
  - Tolak bila Mode Bantuan/impersonate (`403`);
  - Tolak bila akun promosi (`403`);
  - Tolak bila belum terhubung ke Google;
  - **Tolak akun Google-only** (bila `manualLoginId` atau `passwordHash` kosong) dengan pesan Bahasa Indonesia agar membuat akun manual terlebih dahulu;
  - Wajib konfirmasi password saat ini (`bcrypt.compare`).
- **Tindakan saat berhasil**:
  - Mengosongkan `googleId`, `googleEmail`, dan `googleLinkedAt`;
  - Menaikkan `sessionVersion` (`increment: 1`) sehingga sesi lama langsung tidak berlaku;
  - Menghapus cookie sesi (`maxAge: 0`) agar user login ulang menggunakan akun manual;
  - Mencatat audit log `GOOGLE_UNLINK_MEMBER` atau `GOOGLE_UNLINK_MANAGEMENT` berisi `username`, `manualLoginId`, `role`, dan `unlinkedGoogleEmail` tanpa token atau password.
- **UI**: Tombol **Putuskan Google** di `src/components/GoogleLinkSection.tsx` membuka dialog konfirmasi aksesibel (`useDialogA11y` dari `@/lib/use-dialog-a11y`) yang menjelaskan dampak sebelum eksekusi, serta input password saat ini.
- **Bukti audit E2E**:
  ```json
  {
    "action": "GOOGLE_UNLINK_MEMBER",
    "metadataJson": "{\"username\":\"sari_final\",\"manualLoginId\":\"sari_final@myfifoglobal.com\",\"role\":\"MEMBER\",\"unlinkedGoogleEmail\":\"guser@example.com\"}"
  }
  ```

---

## 4. Alur Profil Onboarding Boleh Dilewati & `profileCompletedAt`

- Helper baru `isBasicProfileComplete()` di `src/lib/auth-helpers.ts` memeriksa kelengkapan data dasar wajib saat ini: `fullName`, `waNumber`, `city`, `termsVersion`, dan `termsAcceptedAt` (tanpa menambah kewajiban data baru).
- Redirect setelah daftar baru (`src/components/RegisterClient.tsx` dan `src/components/GoogleSignInButton.tsx`): member baru diarahkan ke `/dashboard?tab=profile&onboarding=1` (dengan tetap menghormati `safeNext` pada Google Sign-In).
- `src/app/dashboard/page.tsx` dan `src/components/dashboard/ProfileTab.tsx`:
  - Menampilkan kartu sambutan onboarding dan tombol jelas **Lewati dulu, lihat Home**.
  - Melewati **tidak mengisi** `profileCompletedAt` dan tidak mengunci akses Home atau halaman informasi.
- `src/components/dashboard/OverviewTab.tsx`:
  - Menampilkan pengingat non-blocking (`StatusBanner`) di Home bila `!profileCompletedAt && !isBasicProfileComplete && !impersonatorId`.
- `src/app/api/member/dashboard/route.ts` & `src/components/dashboard/types.ts`:
  - Mengekspos `profileCompletedAt`, `nameChangedAt`, dan `isBasicProfileComplete`.
- `src/app/api/profile/route.ts`:
  - Mengisi `profileCompletedAt` hanya saat `isBasicProfileComplete` bernilai `true` dan `profileCompletedAt` masih kosong.
- Akun lama/manajemen yang data dasarnya sudah lengkap tidak terjebak banner onboarding karena pengecekan memakai `!profileCompletedAt && !isBasicProfileComplete`.

---

## 5. Username Terkunci & Perubahan Nama Teraudit

- Di `src/components/dashboard/ProfileTab.tsx`, `Username (terkunci)` dan `Identitas Login Manual` ditampilkan sebagai baca-saja (tidak dapat diedit).
- `PATCH /api/profile` (`src/app/api/profile/route.ts`) menerima `fullName` opsional:
  - Blok `prisma.user.update({ data: { ... } })` **tidak menyentuh kolom `username`** (juga dijaga unit test di `tests/identity-fase3.test.mjs`).
  - Jika nama benar-benar berubah (`cleanFullName !== user.fullName`), mengisi `nameChangedAt` dan mencatat audit log `UPDATE_DISPLAY_NAME` berisi `username`, `oldName`, dan `newName`.
- **Bukti audit E2E**:
  ```json
  {
    "action": "UPDATE_DISPLAY_NAME",
    "metadataJson": "{\"username\":\"sari_final\",\"oldName\":\"Google User Awal\",\"newName\":\"Sari Nama Baru\"}"
  }
  ```

---

## 6. File yang Berubah (Fase 3)

**File baru (Fase 3):**
- `src/app/api/auth/manual-account/route.ts`
- `src/app/api/auth/google/unlink/route.ts`
- `tests/identity-fase3.test.mjs`
- `docs/audit-identitas-login-fase-3-2027-01-01/LAPORAN.md`

**File diubah (Fase 3):**
- `src/lib/auth-helpers.ts` (tambah `isBasicProfileComplete()`)
- `src/app/api/profile/route.ts` (update `fullName` opsional, `nameChangedAt`, `profileCompletedAt`, audit `UPDATE_DISPLAY_NAME`)
- `src/app/api/member/dashboard/route.ts` (ekspos `profileCompletedAt`, `nameChangedAt`, `isBasicProfileComplete`)
- `src/components/dashboard/types.ts` (tipe field baru)
- `src/components/GoogleLinkSection.tsx` (form buat akun manual opsional, tombol Putuskan Google + dialog konfirmasi aksesibel, peringatan Google-only)
- `src/components/dashboard/ProfileTab.tsx` (kartu onboarding + tombol Lewati dulu, lihat Home, tampilan Username terkunci, input `fullName`, integrasi `GoogleLinkSection`)
- `src/components/dashboard/OverviewTab.tsx` (pengingat non-blocking profil belum lengkap)
- `src/components/RegisterClient.tsx` (redirect onboarding member baru)
- `src/components/GoogleSignInButton.tsx` (redirect onboarding member baru dengan menghormati `safeNext`)
- `src/app/dashboard/page.tsx` (baca query `onboarding=1`, wiring props onboarding & `fullName`)

*(Perubahan Fase 1 dan Fase 2 tetap utuh di working tree dan tidak ditimpa.)*

---

## 7. Hasil Verifikasi

### 7.1 Typecheck, Test Penuh, dan Build
- `npm run typecheck` (`tsc --noEmit`): **LOLOS (exit 0)**
- `npm test` (`npx tsx --test tests/*.test.mjs`): **133/133 LOLOS, 0 gagal** (`16.8s`)
- `npm run build` (`next build`): **LOLOS (50/50 halaman)**, rute dinamis baru terverifikasi:
  - `ƒ /api/auth/manual-account`
  - `ƒ /api/auth/google/unlink`

Catatan perbaikan sebelum lulus:
- Duplikasi `isBasicProfileComplete` di `src/lib/auth-helpers.ts` telah dirapikan.
- Import `useDialogA11y` di `src/components/GoogleLinkSection.tsx` diperbaiki ke `@/lib/use-dialog-a11y`.
- Satu assertion di `tests/identity-fase3.test.mjs` yang sebelumnya false-positive karena `select: { username: true }` dan metadata audit di `src/app/api/profile/route.ts` diperbaiki agar memeriksa blok `prisma.user.update({ data: { ... } })`.

### 7.2 E2E Database Terisolasi (`arunika_id_f3`)
Dijalankan dengan skrip `verify_identity_fase3.mjs` pada database PostgreSQL terisolasi `arunika_id_f3` (dibuat bersih dari baseline + seed, lalu **dihapus kembali** setelah selesai):
- Status keseluruhan: **`FASE3_E2E_PASSED`**
- Seluruh guard penolakan, pembuatan akun manual dari Google, penyimpanan `referralCode` tetap, perubahan nama dengan `nameChangedAt` + audit, unlink Google dengan rotasi `sessionVersion` + audit, serta pembersihan `DROP DATABASE arunika_id_f3` lolos.

### 7.3 Uji Visual Headless Chrome (`414x896` & `1440x900`)
| Viewport | State UI | Overflow Horizontal | Elemen Kunci Terverifikasi |
| --- | --- | --- | --- |
| `414x896` | `google-only-onboarding` | `0px` | `hasSkip: true`, `hasCreateManual: true` |
| `1440x900` | `google-only-onboarding` | `0px` | `hasSkip: true`, `hasCreateManual: true` |
| `414x896` | `dual-identity` | `0px` | `hasUnlink: true`, `hasLocked: true` |
| `1440x900` | `dual-identity` | `0px` | `hasUnlink: true`, `hasLocked: true` |

---

## 8. Dampak ke Fitur Lain & Risiko Serius

- **Tidak ada dampak ke logika bisnis lain**: FIFO, deposit, withdrawal, wallet, ledger, bonus, eBook, chat, payment gateway, dan panel keuangan tidak diubah.
- **Database lokal utama aman**: Pengujian tulis hanya dilakukan di DB terisolasi `arunika_id_f3` yang sudah dihapus; data simulasi 35 member dan data keuangan lokal utama tidak disentuh.
- **Catatan perilaku penting**:
  - Setelah unlink Google berhasil, `sessionVersion` dinaikkan sehingga seluruh tab/sesi aktif user langsung keluar dan wajib login ulang menggunakan akun manual. Ini memang perilaku yang diminta demi keamanan dan sudah dijelaskan pada UI sebelum konfirmasi.
  - Tidak ada cooldown perubahan nama pada Fase 3 sesuai keputusan saat ini; perubahan nama diawasi melalui audit log `UPDATE_DISPLAY_NAME`.

---

## 9. Yang Belum Terverifikasi

1. **Popup Google OAuth asli di browser produksi**: Verifikasi login/link Google masih menggunakan alur/stub lokal karena membutuhkan Google Client ID produksi dan domain final yang diizinkan di Google Cloud Console.
2. **Data produksi nyata**: Belum diuji dengan traffic/identitas nyata karena proyek belum di-deploy dan data simulasi belum dibersihkan.

---

## 10. Rekomendasi Fase Berikutnya

1. Setelah **Accept all** dari Cak Holis, review dan commit/push rangkaian perubahan Fase 1–3 secara terpisah dan bersih bila sudah siap.
2. Uji end-to-end dengan popup Google OAuth asli di environment staging dengan domain final sebelum go-live.
3. Bila di masa depan diperlukan, putuskan apakah perlu cooldown perubahan nama tampilan atau gerbang kelengkapan profil sebelum deposit/WD pertama (di luar cakupan Fase 3).
