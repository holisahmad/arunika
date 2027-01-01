# Laporan Fase 1 — Identitas Login FIFO Global

- **Tanggal**: 1 Januari 2027
- **Acuan**: `docs/FIFO-IDENTITAS-LOGIN-FASE-1.md`
- **Status**: **Selesai Fase 1 + Migrasi Aditif & Backfill Lokal Terverifikasi (Berhenti untuk Accept all Cak Holis)** — tidak ada UI fase berikutnya yang dikerjakan, tidak ada data simulasi yang dihapus, data keuangan tidak berubah, dan tidak ada `commit`, `push`, atau `deploy`.

---

## 1. Peta File dan Alur Auth Saat Ini

| Area | File Utama | Perilaku Saat Ini |
| --- | --- | --- |
| Login Manual | `src/app/api/auth/login/route.ts` | Menerima `identifier` lalu mencari `OR: [{ username }, { email }]`; memblokir `accountType === "PROMO"` (`403`); memverifikasi bcrypt, `isSuspended`, `mustChangePassword`, dan `tempPasswordExpiresAt` (24 jam). |
| Register Manual | `src/app/api/auth/register/route.ts` | Wajib `username` (3–24 char `[a-z0-9_]`), `email`, `password`, `fullName`, `waNumber` unik, `city`, `agreed`. Membentuk `referralCode` dan menangkap atribusi `arunika_ref` / `arunika_pl`. |
| Register/Login Google | `src/app/api/auth/google/route.ts`, `src/lib/auth-helpers.ts` | Memverifikasi token Google ke `oauth2.googleapis.com/tokeninfo`. Mencari `googleId`, lalu fallback menautkan ke baris `User` yang memiliki `email` sama. User baru wajib melengkapi `waNumber`, `city`, dan `agreed` sebelum `User` dibuat dengan `username` hasil generate acak. |
| Ganti / Buat Password | `src/app/api/auth/change-password/route.ts` | Mendukung pembuatan password awal (`!user.passwordHash`) dan penggantian password; menaikkan `sessionVersion`, mematikan `mustChangePassword`, memblokir Mode Bantuan. |
| Cek Username | `src/app/api/auth/check-username/route.ts` | Validasi regex `^[a-z0-9_]{3,24}$` dan cek ketersediaan di `User.username`. |
| Sesi / Role / Mode Bantuan | `src/lib/auth.ts`, `src/app/api/auth/me/route.ts` | JWT menyimpan `userId`, `role`, `username`, `sessionVersion`, dan opsional `impersonatorId`. `getServerSession()` menyinkronkan ulang `role`, `username`, `isSuspended`, `sessionVersion`, dan `mustChangePassword` dari DB. |
| Reset Bantuan Admin | `src/app/api/admin/controls/route.ts` | Reset password sementara (`ARN-XXXX-XXXX`, TTL 24 jam, `mustChangePassword: true`, `sessionVersion++`), rate limit admin & target, tidak mencatat password di audit log. |
| Profil & Anonimisasi | `src/app/api/profile/route.ts`, `src/app/api/profile/export/route.ts`, `src/lib/privacy-helpers.ts` | Patch kota/WA/preferensi notifikasi; ekspor JSON pribadi; anonimisasi mengganti `email` ke `@anonymized.arunika.internal`, `username` ke `anon_*`, menghapus `passwordHash` dan `googleId`. |
| Referral & Landing | `src/app/api/public/referrer/route.ts`, `src/app/r/[username]/page.tsx` | Resolve pengajak dari `referralCode` atau `username` (tidak menampilkan akun `isSuspended` atau `PROMO`). |
| Seed & Akun Promosi | `scripts/seed.mjs`, `src/lib/promo-helpers.ts` | Seed membuat 4 akun manajemen (`perusahaan`, `adminmember`, `konsultan`, `developer`) dengan email `*@arunika.local`. Akun promosi memakai `*@promo.arunika.internal` dan selalu diblokir login. |

### Ringkasan Pemakaian Kolom Identitas (`src/` & `scripts/`)
- `googleId`: 15 kemunculan (Google auth, dashboard `hasGoogle`, anonimisasi, promosi).
- `referralCode`: 71 kemunculan (register, Google auth, marketing, preview eBook, landing referral, ekspor profil, seed).
- `username` (`.username` / `username: string`): **197 kemunculan** di `src/` (termasuk 23 di `corporate/page.tsx`, 15 di `corporate/chat/page.tsx`, 12 di `AdminHelpModals.tsx`, 11 di `RegisterClient.tsx`, 11 di `corporate/finance/page.tsx`, 8 di `api/corporate/finance/route.ts`, 8 di `api/admin/controls/route.ts`, 7 di `corporate/promo/page.tsx`, `src/lib/auth.ts`, `src/app/r/[username]/page.tsx`, dll.).
- `email`: dipakai di auth (`login`, `register`, `google`), dashboard/profil, ekspor profil, anonimisasi (`isUserAnonymized`), promosi, `scripts/seed.mjs`, dan `scripts/simulate-operations.mjs`.

---

## 2. Dampak ke Fitur Lain (Alasan `username` Tetap `NOT NULL` di Fase 1)

- **Temuan Dampak Serius (ditahan agar tidak merusak fitur lain)**:
  - Membuat `User.username` menjadi *nullable* pada Fase 1 akan memengaruhi **197 pemakaian** di ~30 file di luar lapisan auth (validasi JWT `if (!payload.username)` di `src/lib/auth.ts:56`, rute publik `/r/[username]`, panel korporat, chat admin, keuangan, promo, modal bantuan, dan `developer-balance-backfill.ts`).
  - **Keputusan aman Fase 1**: Kolom `username` dan `email` lama **tetap dipertahankan `NOT NULL @unique`** pada Fase 1. Keputusan apakah mitra Google yang belum membuat akun manual akan memakai `username` *nullable* atau *handle internal sementara* dipindahkan ke perencanaan kontrak Fase 2/3 bersama pembaruan `src/lib/auth.ts` dan UI terkait.

---

## 3. Rancangan Schema & Migrasi Expand-and-Contract Final

Perubahan pada `prisma/schema.prisma` dan `prisma/migrations/0001_baseline/migration.sql` (**murni expand / additive**, tanpa menghapus atau mengubah kolom lama):

- `manualLoginId String? @unique` — identitas login manual kanonik (`username@myfifoglobal.com`), bukan mailbox email sungguhan.
- `googleEmail String? @unique` — email Google terverifikasi milik akun Google tertaut.
- `contactEmail String?` — email kontak opsional jika dibutuhkan di masa depan.
- `waVerifiedAt DateTime?` — disiapkan untuk verifikasi OTP WhatsApp (belum diaktifkan pada Fase 1).
- `profileCompletedAt DateTime?` — penanda penyelesaian data profil user baru.
- `nameChangedAt DateTime?` — penanda perubahan nama terakhir.
- `googleLinkedAt DateTime?` — waktu penautan akun Google.
- `manualLoginCreatedAt DateTime?` — waktu pembuatan identitas login manual.

Indeks unik yang aktif pada `User`:
- `User_username_key` (lama, dipertahankan)
- `User_email_key` (lama, dipertahankan)
- `User_googleId_key` (lama, dipertahankan)
- `User_referralCode_key` (lama, dipertahankan)
- `User_manualLoginId_key` (**baru**)
- `User_googleEmail_key` (**baru**)

Untuk **database existing** yang belum memiliki kolom baru (saat nanti diterapkan pada fase migrasi resmi, *jangan* dijalankan ke DB utama sekarang), SQL idempoten yang setara adalah:
```sql
ALTER TABLE "User"
  ADD COLUMN IF NOT EXISTS "manualLoginId" TEXT,
  ADD COLUMN IF NOT EXISTS "googleEmail" TEXT,
  ADD COLUMN IF NOT EXISTS "contactEmail" TEXT,
  ADD COLUMN IF NOT EXISTS "waVerifiedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "profileCompletedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "nameChangedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "googleLinkedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "manualLoginCreatedAt" TIMESTAMP(3);

CREATE UNIQUE INDEX IF NOT EXISTS "User_manualLoginId_key" ON "User"("manualLoginId");
CREATE UNIQUE INDEX IF NOT EXISTS "User_googleEmail_key" ON "User"("googleEmail");
```

---

## 4. Hasil Migrasi Aditif & Backfill Database Lokal Utama

### A. Snapshot Sebelum & Sesudah Migrasi + Backfill
- **Jumlah User Sebelum & Sesudah (Identik, tidak ada data dihapus)**:
  - `COMPANY_MAIN` (`ORGANIC`): **1** -> **1** (`perusahaan`)
  - `ADMIN_MEMBER` (`ORGANIC`): **1** -> **1** (`adminmember`)
  - `CONSULTANT` (`ORGANIC`): **1** -> **1** (`konsultan`)
  - `DEVELOPER` (`ORGANIC`): **1** -> **1** (`developer`)
  - `MEMBER` (`ORGANIC` — data simulasi): **35** -> **35** (`manualLoginId` tetap `NULL`)
  - `MEMBER` (`PROMO`): **0** -> **0**
  - **Total User**: **39** -> **39**
- **Data Keuangan Sebelum & Sesudah (Identik, tidak tersentuh)**:
  - `Deposit`: **37** -> **37**
  - `Withdrawal`: **3** -> **3**
  - `LedgerTransaction`: **1.712** -> **1.712**
- **Sinkronisasi Schema**: `prisma migrate diff` dari DB lokal utama ke `prisma/schema.prisma` -> **`No difference detected` (exit `0`)**.

### B. Hasil `scripts/backfill-login-identity.mjs` pada Database Lokal Utama
- **Dry-run Pertama (`DRY_RUN`)**: `managementCount: 4`, `conflicts: 0`, `plannedUpdates: 4`, `appliedUpdates: 0`.
- **Eksekusi `--apply` Pertama**: `appliedUpdates: ["perusahaan", "adminmember", "konsultan", "developer"]`.
  - `perusahaan`: `manualLoginId = perusahaan@myfifoglobal.com` (`email` lama `utama@arunika.local` utuh)
  - `adminmember`: `manualLoginId = adminmember@myfifoglobal.com` (`email` lama `admin@arunika.local` utuh)
  - `konsultan`: `manualLoginId = konsultan@myfifoglobal.com` (`email` lama `konsultan@arunika.local` utuh)
  - `developer`: `manualLoginId = developer@myfifoglobal.com` (`email` lama `dev@arunika.local` utuh)
- **Uji Idempotensi (Dry-run & `--apply` Kedua)**: `dry2Planned: 0`, `apply2Applied: 0`.
- **Verifikasi Lookup Login Lama (Read-Only)**: kelima identifier (`perusahaan`, `adminmember`, `konsultan`, `developer`, `dev@arunika.local`) ditemukan dengan `hasPassword: true` dan `isSuspended: false`. *(Password asli tidak ditebak maupun dicetak).*

### C. Hasil Uji pada Database Terisolasi Sebelumnya (`arunika_id_f1`, sudah di-`DROP`)
- `prisma migrate diff`: **`No difference detected`**.
- Backfill `DRY_RUN` -> `APPLY` -> re-run `APPLY` (0 perubahan): **Lolos**.
- Login HTTP transisi 4 akun manajemen + `dev@arunika.local`: **5/5 HTTP `200`**; login akun promosi (`promo_uji1`): **HTTP `403`**.

---

## 5. Konflik dan Risiko Serius

1. **Auto-link Google di `src/app/api/auth/google/route.ts:100-142`**: saat ini masih mencari `byEmail` berdasarkan `User.email` tanpa menolak role manajemen. Pada Fase 2, wajib diblokir untuk `role !== "MEMBER"` agar akun manajemen/Developer hanya login manual tanpa Google.
2. **Nullability `username`**: berisiko mematahkan 197 titik kode di luar auth bila dipaksakan nullable tanpa refactor kontrak bertahap.
3. **Database Produksi**: SQL expand & backfill baru diterapkan ke database lokal utama; database staging/produksi wajib menjalankan langkah yang sama sebelum merilis runtime baru.

---

## 6. File yang Diubah / Ditambahkan
- `prisma/schema.prisma` (tambah 8 kolom nullable + 2 constraint `@unique` pada `User`)
- `prisma/migrations/0001_baseline/migration.sql` (sinkron dengan `schema.prisma`, `0` drift)
- `scripts/backfill-login-identity.mjs` (baru — script backfill idempoten, default `--dry-run`)
- `tests/identity-fase1.test.mjs` (baru — 2 unit test schema/baseline & backfill guard)
- `docs/audit-identitas-login-fase-1-2027-01-01/LAPORAN.md` (laporan ini)

---

## 7. Test dan Verifikasi yang Dijalankan (Terbaru Pasca-Migrasi DB Lokal)
- `npx prisma generate`: **Lolos** (Prisma Client v6.12.0).
- `prisma migrate diff` pada database lokal utama: **`No difference detected` (exit `0`)**.
- `npm run typecheck`: **Lolos** (`EXIT=0`).
- `npm test` (penuh terhadap DB lokal utama yang sudah dimigrasi aditif): **129/129 lolos** (`fail 0`, `skipped 0`, termasuk `tests/identity-fase1.test.mjs`, `tests/ebook-starter-analytics.test.mjs`, `tests/integration-fifo.test.mjs`, dan `tests/stage3-post-reset-wd.test.mjs`).
- `npm run build`: **Lolos** (`47/47` halaman statis & seluruh route).
- Uji idempotensi backfill `DRY_RUN` -> `--apply` -> `DRY_RUN` -> `--apply`: **Lolos** (`dry2Planned: 0`, `apply2Applied: 0`).
- Uji lookup login cara lama (`perusahaan`, `adminmember`, `konsultan`, `developer`, `dev@arunika.local`): **5/5 ditemukan** (`hasPassword: true`, `isSuspended: false`). *(Uji HTTP login dengan password nyata tidak dijalankan di DB utama karena password asli tidak disimpan/ditebak; uji HTTP 200 & blokir akun promosi 403 sudah lolos di DB terisolasi `arunika_id_f1`).*

---

## 8. Yang Belum Diverifikasi
- Penerapan migrasi & backfill `--apply` pada database staging/produksi (menunggu jadwal rilis resmi).
- Uji HTTP `POST /api/auth/login` dengan password produksi asli milik 4 akun manajemen (sudah diverifikasi di DB terisolasi `arunika_id_f1` dengan password uji).
- Pengujian UI login/register/linking Google/profil baru (di luar ruang lingkup Fase 1).

---

## 9. Rekomendasi Fase 2
1. Terapkan SQL expand (`ADD COLUMN IF NOT EXISTS` + `CREATE UNIQUE INDEX IF NOT EXISTS`) dan jalankan `scripts/backfill-login-identity.mjs --dry-run` lalu `--apply` pada staging/DB target sebelum mengaktifkan runtime baru.
2. Perbarui `src/app/api/auth/login/route.ts` agar mengenali `manualLoginId` (`username@myfifoglobal.com`) sekaligus tetap mendukung `username` selama transisi.
3. Perketat `src/app/api/auth/google/route.ts`: blokir login/penautan Google untuk akun manajemen (`role !== "MEMBER"`), pisahkan penyimpanan `googleEmail` + `googleLinkedAt`, dan hentikan auto-link diam-diam hanya berdasarkan `User.email` lama.
4. Rancang alur UI Fase 2 (register manual `@myfifoglobal.com`, tautkan Google di Pengaturan, opsional buat login manual bagi user Google, penguncian username, dan pengisian profil yang boleh dilewati ke Home).
