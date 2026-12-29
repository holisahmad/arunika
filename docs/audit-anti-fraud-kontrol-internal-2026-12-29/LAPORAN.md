# Laporan Audit Anti-Fraud dan Kontrol Internal Arunika

Tanggal: 2026-12-29  
Acuan: [ARUNIKA-AUDIT-ANTI-FRAUD-KONTROL-INTERNAL.md](../ARUNIKA-AUDIT-ANTI-FRAUD-KONTROL-INTERNAL.md)

## Ringkasan Eksekutif & Peta Risiko

Secara arsitektur transaksi inti (atomisitas `prisma.$transaction` + `FOR UPDATE`, pemisahan role, pemblokiran self-approve admin, Mode Bantuan read-only, lock rekening + cooldown 24 jam pasca-unlock, dan `AuditLog` append-only), sistem Arunika sudah **kuat terhadap manipulasi saldo/race langsung**.  
Namun sebelum menerima uang nyata dalam skala lebih besar, terdapat **celah fraud multi-akun & bukti transfer berulang** serta **celah kontrol internal operasional (maker-checker nominal besar & flag cookie impersonate)** yang perlu ditutup atau dikendalikan lewat SOP.

---

## Temuan Berbukti (Uji Terisolasi `arunika_audit_fraud`, Port `3019`, Sudah Dibersihkan)

### 1. [Mayor] Duplikasi Nomor WhatsApp & Nomor Rekening Lintas Akun Tidak Diblokir
- **Skenario**: Satu orang mendaftar 2 akun (`multi_a` dan `multi_b`) dengan email berbeda tetapi nomor WA sama (`081299998888` / `6281299998888`), lalu mengunci nomor rekening bank yang sama (`1234567890`) di kedua akun untuk mengisi slot FIFO sendiri atau memanen bonus referral.
- **Bukti Uji Terisolasi**:
  - `POST /api/auth/register`: `multi_a` -> **HTTP 200**, `multi_b` (WA sama) -> **HTTP 200**. (`src/app/api/auth/register/route.ts` hanya mengecek unik `username` dan `email`).
  - `PUT /api/bank-account`: kunci rekening sama di `multi_a` -> **HTTP 200**, di `multi_b` -> **HTTP 200**. (`BankAccount.accountNumber` tidak unik lintas `userId`).
- **Dampak Uang**: Mempermudah *self-referral* terselubung (bonus referral Rp 50.000/akun) dan pengisian slot FIFO dengan satu identitas rekening/WA yang sama.
- **Rekomendasi**:
  - Wajib sebelum uang besar / sangat disarankan sebelum go-live: blokir atau tandai sinyal `waNumber` dan `accountNumber` yang sudah terdaftar/terkunci di akun lain (minimal simpan normalisasi `waNumber` unik atau tampilkan *flag warning* duplikat WA/rekening di antrean review admin).

### 2. [Mayor] Bukti Transfer yang Sama Dapat Diunggah Ulang Lintas Akun (Tanpa Deteksi Hash)
- **Skenario**: Member mengunggah file gambar bukti transfer identik ke dua pengajuan deposit pada akun yang berbeda (`multi_a` dan `multi_b`).
- **Bukti Uji Terisolasi**:
  - `POST /api/deposits` pada `multi_a` -> **HTTP 200**.
  - `POST /api/deposits` pada `multi_b` dengan buffer gambar identik -> **HTTP 200** (`src/app/api/deposits/route.ts` tidak menyimpan maupun mengecek SHA-256 `webpBuf`/`inputBuf` terhadap pengajuan sebelumnya).
  - *Catatan positif*: manipulasi `uniqueCode` di luar tagihan aktif ditolak **HTTP 400**.
- **Dampak Uang**: Admin yang memeriksa banyak antrean berisiko meloloskan bukti transfer daur ulang senilai Rp 550.000+ per transaksi jika tidak teliti mengecek mutasi bank.
- **Rekomendasi**:
  - Simpan hash SHA-256 gambar bukti di tabel `Deposit` dan tolak (atau beri peringatan keras merah di antrean admin) bila hash gambar sama pernah dipakai pada deposit `PENDING`/`APPROVED`.

### 3. [Mayor] Tidak Ada Maker-Checker (Dual Control) untuk Penarikan Nominal Besar
- **Skenario**: Satu orang `ADMIN_MEMBER` atau `DEVELOPER` dapat langsung menyetujui WD bernilai besar (mis. saldo siklus Tahap 3 / gabungan jutaan rupiah) tanpa konfirmasi pihak kedua.
- **Bukti Kode**: `src/app/api/withdrawals/[id]/review/route.ts` hanya mengecek `requireRole([ADMIN_MEMBER, DEVELOPER])`, melarang mode impersonate, dan melarang self-approve (`wd.userId === auth.session.userId`). Tidak ada ambang batas nominal untuk persetujuan lapis kedua.
- **Dampak Uang**: Risiko *single-admin compromise* atau kesalahan manusia saat memverifikasi pencairan dana besar.
- **Rekomendasi**:
  - Tetapkan ambang nominal (mis. >= Rp 2.000.000 atau seluruh WD Tahap 3) yang mewajibkan konfirmasi kedua (`COMPANY_MAIN` / admin berbeda) atau wajib SOP verifikasi ganda sebelum transfer bank dilakukan.

### 4. [Mayor] Cookie `IMPERSONATE_START` Belum Memasang Flag `secure` di Production
- **Skenario**: Admin memulai Mode Bantuan (`POST /api/admin/controls` action `IMPERSONATE_START`).
- **Bukti Uji Terisolasi & Kode**:
  - Pada uji server `NODE_ENV=production`: `impersonateStartStatus: 200`, namun `impersonateCookieHasSecureInProd: false` (di `src/app/api/admin/controls/route.ts` baris 414, `res.cookies.set` belum menyertakan `secure: process.env.NODE_ENV === "production"`, tidak seperti `login`/`register`).
- **Dampak**: Cookie sesi Mode Bantuan berpotensi terkirim pada koneksi non-HTTPS jika reverse proxy tidak memaksa redirect HTTPS penuh.
- **Rekomendasi**: Tambahkan `secure: process.env.NODE_ENV === "production"` pada `IMPERSONATE_START` (dan `IMPERSONATE_STOP`) serta pastikan reverse proxy mewajibkan HTTPS.

### 5. [Minor] Pengajak Belum Aktif (`REGISTERED_UNPAID`) Masih Bisa Dipakai Saat Daftar
- **Skenario**: Akun baru mendaftar memakai kode referral akun yang berstatus `REGISTERED_UNPAID` (belum bayar/aktivasi).
- **Bukti Uji Terisolasi**: Referral dari akun `isSuspended: true` ditolak **HTTP 400** (`suspendedReferrerStatus: 400`), sedangkan referral dari `unpaid_ref` diterima **HTTP 200**.
- **Dampak**: Risiko minimal karena bonus referral tetap hanya cair bila pengajak dan yang diajak sudah memenuhi syarat siklus, namun dapat mengaburkan pohon referral jika akun pengajak tidak pernah aktivasi.

### 6. [Minor] Rate Limit In-Memory & Tanpa Sinyal Deteksi Otomatis Ringan di Panel Admin
- **Temuan**: `src/lib/rate-limit.ts` memakai `Map` in-memory (aman untuk single-instance, tetapi ter-reset saat proses restart). Selain itu belum ada indikator ringan di antrean deposit/WD seperti: *duplikat WA*, *duplikat rekening*, *duplikat hash bukti*, atau *lonjakan reset password berulang*.

---

## Kontrol Internal yang Terbukti Berjalan Baik

| Kontrol | Hasil Uji Terisolasi / Bukti |
| :--- | :--- |
| **Manipulasi Kode Unik Deposit** | Ditolak **HTTP 400** saat `uniqueCode` tidak cocok dengan tagihan aktif (`manipulatedCodeStatus: 400`). |
| **Idempotensi & Race Approve Deposit** | 2 request `APPROVED` paralel menghasilkan `[200, 400]` (`FOR UPDATE` row lock mencegah double-approve/double-slot). |
| **Larangan Self-Approve Admin** | Admin mencoba approve deposit sendiri ditolak **HTTP 403** (`selfApproveDepositStatus: 403`). |
| **Mode Bantuan (Impersonate) Read-Only** | Saat aktif, `POST /api/withdrawals` ditolak **HTTP 403** dan `PUT /api/bank-account` ditolak **HTTP 403**. |
| **Lock Rekening & 24h Cooldown** | Ubah paksa rekening terkunci ditolak (**HTTP 400/403**); setelah admin `UNLOCK_USER_BANK` (**200**) dan member kunci ulang (**200**), pengajuan WD langsung ditolak **HTTP 400** dengan pesan masa tunggu 24 jam. |
| **Reset Password Bantuan** | Tanpa checklist identitas ditolak **HTTP 400** (`withoutChecklistStatus: 400`). |
| **Pemisahan Role & Audit Log** | `COMPANY_MAIN` terisolasi dari data `activationFee`, `uniqueCode`, `developerMetrics`; `AuditLog` hanya append-only (tidak ada endpoint edit/hapus). |

---

## Urutan Rekomendasi Perbaikan

1. **Wajib sebelum Go-Live**:
   - Tambahkan `secure: process.env.NODE_ENV === "production"` pada cookie `IMPERSONATE_START` / `IMPERSONATE_STOP`.
   - Terapkan SOP verifikasi mutasi bank nyata (cocokkan nominal persis + kode unik + nama pengirim, bukan hanya lihat gambar bukti).
2. **Sebaiknya sebelum Uang Besar**:
   - Simpan SHA-256 hash gambar bukti transfer di `Deposit` & tolak/peringatkan duplikat hash.
   - Tambah deteksi/pembatasan duplikat `waNumber` dan `BankAccount.accountNumber` lintas user.
   - Tambah persetujuan ganda (maker-checker) untuk WD di atas ambang nominal tertentu.
3. **Menyusul**:
   - Tambahkan badge sinyal risiko ringan di antrean review admin (duplikat WA/rekening, akun baru langsung WD besar, riwayat unlock/reset berulang).

---

## Usulan SOP Admin Harian

1. **Approve Deposit**:
   - Cek mutasi rekening bank/QRIS resmi perusahaan: pastikan **nominal total + 3 digit kode unik** benar-benar masuk.
   - Cocokkan tanggal/jam transfer dan pastikan bukan bukti lama yang diunggah ulang.
   - Jika ragu/nominal tidak cocok, **Tolak** dengan alasan jelas; jangan pernah approve sebelum dana masuk.
2. **Approve Withdrawal (WD)**:
   - Pastikan status rekening member **Terkunci** dan tidak sedang dalam masa tunggu 24 jam.
   - Transfer **nominal bersih** (setelah potong 10% biaya admin, atau 0% untuk Saldo Pengembang) **hanya** ke rekening yang tercatat pada pengajuan WD tersebut.
   - Untuk WD nominal besar (>= Rp 2.000.000 / Tahap 3), wajib konfirmasi silang ke `COMPANY_MAIN` / admin kedua sebelum klik Setujui & transfer.
3. **Unlock Rekening**:
   - Hanya proses jika member melampirkan bukti kepemilikan rekening lama & baru (foto KTP + buku tabungan/mutasi sesuai SOP) melalui tiket Pusat Bantuan kategori Lock Rekening.
   - Catat nomor tiket/alasan verifikasi di kolom alasan sistem; informasikan masa tunggu WD 24 jam setelah dikunci ulang.
4. **Reset Password Bantuan**:
   - Wajib verifikasi minimal 2 data identitas lewat WA/leader (username, email terdaftar, kota domisili) dan centang seluruh checklist sebelum generate password sementara.
   - Kirim hanya ke nomor WA terdaftar; ingatkan member segera mengganti password saat login pertama.

---

## Hal yang Belum Terverifikasi
- Uji anti-spam bot skala besar dengan rotasi banyak IP publik berbeda di belakang reverse proxy produksi.
- Verifikasi alur penuh `ADMIN_RESET_TEMP_PASSWORD` sukses end-to-end dengan login Google OAuth (token Google asli membutuhkan domain produksi).

## Konfirmasi Batas Aman
Audit ini murni pembacaan kode dan simulasi pada database/server terisolasi (`arunika_audit_fraud`, port `3019`, sudah dibersihkan beserta file bukti dummy). **Tidak ada** kode aplikasi, pending changes, database utama, commit, push, maupun deploy yang diubah.
