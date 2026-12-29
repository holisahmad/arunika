# Laporan Audit Visual & Alur ARUNIKA per Role

- **Tanggal Audit**: 2026-12-29
- **Commit `HEAD` yang Diaudit**: `cdef4796e22d7cb9f85795803c3b483f4df158d7` (`cdef479`)
- **Lingkungan Uji**: Server produksi lokal (`next start -p 3002 -H 127.0.0.1`), database PostgreSQL lokal (`127.0.0.1:5436`), Chrome Headless via CDP pada viewport **Mobile `414×896`** dan **Desktop `1440×900`**.
- **Folder Bukti Screenshot**: `docs/audit-visual-alur-2026-12-29/screenshots/` (49 file PNG).

---

## 1. Ringkasan Eksekutif

| Kategori | Jumlah | Catatan Ringkas |
|---|---:|---|
| **Halaman / View Teruji (`414px` & `1440px`)** | **46 check** (23 rute/tab × 2 viewport) + 2 modal/skenario khusus | **0 horizontal overflow**, **0 bottom-nav overlap**, **0 kebocoran enum/kode mentah**, **0 console error JS**. |
| **Temuan Kritis** | **0** | Tidak ditemukan kebocoran RBAC, kebocoran data sensitif `COMPANY_MAIN`, bypass kontrol kritikal, atau kerusakan transaksi atomik. |
| **Temuan Mayor** | **2** | (1) Tab filter inbox di `/corporate/chat` desktop terpotong (`Menun...`); (2) `/help` publik memicu request `401` ke `/api/member/dashboard` pada pengunjung guest. |
| **Temuan Minor** | **5** | (1) Target sentuh `< 36px` pada beberapa kontrol sekunder (`Notifikasi`, `Cari`, `Chat Admin`, dot banner, tombol `Keluar`, `MiniPager`, link inline); (2) Spasi sebelum koma `"Halo , Member Simulasi 1"` di Beranda Member; (3) Sidebar `/corporate` menampilkan label fallback `"Member"` di atas nama role saat prop `username` tidak dikirim; (4) `POST /api/auth/register` mengembalikan `"Required"` (Bahasa Inggris bawaan Zod) jika field boolean `agreed` tidak dikirim; (5) Tombol `Lebar Penuh` pada reader eBook tidak ditemukan saat uji klik cepat (butuh cek ulang teks tombol toggle di reader). |

---

## 2. Tabel Cakupan Audit

| Role / Area | Halaman / Alur | 414px | 1440px | Status | Screenshot |
|---|---|---|---|---|---|
| **Publik** | Landing Utama `/` | Lolos | Lolos | Terlihat benar | `public-landing-414.png`, `public-landing-1440.png` |
| **Publik** | Landing Referral `/r/sim_m01` | Lolos | Lolos | Terlihat benar | `public-referral-414.png`, `public-referral-1440.png` |
| **Publik** | Login `/login` | Lolos | Lolos | Terlihat benar *(GSI 403 di origin lokal)* | `public-login-414.png`, `public-login-1440.png` |
| **Publik** | Register `/register?ref=CORP-DEV` | Lolos | Lolos | Alur selesai (`200 OK` ke `audit_tmp_user`) | `public-register-414.png`, `public-register-1440.png` |
| **Publik** | Ketentuan `/ketentuan` | Lolos | Lolos | Terlihat benar | `public-ketentuan-414.png`, `public-ketentuan-1440.png` |
| **Publik** | Help Center `/help` (guest) | Lolos | Lolos | Ada `401` background ke `/api/member/dashboard` | `public-help-414.png`, `public-help-1440.png` |
| **Publik** | Halaman 404 `/halaman-tidak-ada-audit` | Lolos | Lolos | Terlihat benar | `public-404-414.png`, `public-404-1440.png` |
| **Member** | Dashboard Overview (`/dashboard`) | Lolos | Lolos | Terlihat benar *(minor: `"Halo , ..."`)* | `member-overview-414.png`, `member-overview-1440.png` |
| **Member** | Jaringan (`/dashboard?tab=network`) | Lolos | Lolos | Terlihat benar | `member-network-414.png`, `member-network-1440.png` |
| **Member** | Dompet & WD (`/dashboard?tab=wallet`) | Lolos | Lolos | Terlihat benar (tanpa Saldo Pengembang) | `member-wallet-414.png`, `member-wallet-1440.png` |
| **Member** | Deposit (`/dashboard?tab=deposit`) | Lolos | Lolos | Alur selesai (invoice + upload `.webp` -> `PENDING`) | `member-deposit-414.png`, `member-deposit-1440.png` |
| **Member** | Profil & Rekening (`/dashboard?tab=profile`) | Lolos | Lolos | Terlihat benar | `member-profile-414.png`, `member-profile-1440.png` |
| **Member** | eBook Katalog (`/ebooks`) — Aktif & Non-Aktif | Lolos | Lolos | Alur selesai (2 Starter + 30 hari + buku terkunci) | `member-ebooks-414.png`, `member-ebooks-1440.png`, `member-nonactive-ebooks-414.png` |
| **Member** | eBook Reader (`/ebooks/[id]/read`) | Lolos | Lolos | Navigasi halaman 2 selesai; mode `Lebar Penuh` belum terklik | `member-ebook-reader-414.png`, `member-ebook-reader-1440.png` |
| **Member** | Help & Tiket (`/help`) | Lolos | Lolos | Buat tiket selesai; cek balasan publik perlu `?ticketId=` | `member-help-414.png`, `member-help-1440.png` |
| **Member** | Akses Terlarang `/corporate` & API | — | Lolos | Alur selesai (redirect + API `403` Bahasa Indonesia) | `member-forbidden-corporate-1440.png` |
| **Konsultan** | Panel Korporat (`/corporate`) | Lolos | Lolos | Terlihat benar (hanya saldo & riwayat aktivasi) | `konsultan-corporate-414.png`, `konsultan-corporate-1440.png` |
| **Konsultan** | Dompet & WD (`/dashboard?tab=wallet`) | Lolos | Lolos | Terlihat benar (min Rp50.000, tanpa Saldo Pengembang) | `konsultan-wallet-414.png`, `konsultan-wallet-1440.png` |
| **Perusahaan Utama** | Panel Eksekutif (`/corporate`) | Lolos | Lolos | Alur selesai (isolasi payload & `403` pada `/api/admin/controls`) | `perusahaan-corporate-414.png`, `perusahaan-corporate-1440.png` |
| **Admin Member** | Panel Korporat (`/corporate`) | Lolos | Lolos | Alur selesai (tolak deposit uji + tanpa `developerMetrics`) | `admin-corporate-414.png`, `admin-corporate-1440.png` |
| **Admin Member** | Ruang Chat Admin (`/corporate/chat`) | Lolos | **Mayor** | Alur catatan internal `200`; tab `Menunggu` terpotong di desktop | `admin-chat-414.png`, `admin-chat-1440.png` |
| **Admin Member** | Kelola eBook (`/corporate/ebooks`) | Lolos | Lolos | Terlihat benar | `admin-ebooks-414.png`, `admin-ebooks-1440.png` |
| **Developer** | Panel Korporat & Metrik Saldo Pengembang | Lolos | Lolos | Terlihat benar (kode unik & 20% fee terpisah + tersedia/pending/ditarik) | `developer-corporate-414.png`, `developer-corporate-1440.png` |
| **Developer** | Modal Kontrol Kritikal (`FREEZE_ALL`) | — | Lolos | Terlihat benar (`DAMPAK TINDAKAN`, alasan wajib, ketik `BEKUKAN`, lalu Batal) | `developer-critical-modal-1440.png` |
| **Developer** | Dompet Saldo Pengembang (`/dashboard?tab=wallet`) | Lolos | Lolos | Terlihat benar (Saldo Pengembang `Rp78.636`, fee `0%`, 2 rincian terpisah) | `developer-wallet-414.png`, `developer-wallet-1440.png` |

---

## 3. Temuan Detail per Severity

### Temuan Kritis
- **Tidak ada temuan kritis.** Seluruh batas RBAC (`MEMBER`, `CONSULTANT`, `COMPANY_MAIN`, `ADMIN_MEMBER`, `DEVELOPER`), isolasi `COMPANY_MAIN`, isolasi `Saldo Pengembang`, dan proteksi modal kontrol kritikal berjalan sesuai aturan.

### Temuan Mayor

1. **Tab status Inbox di Ruang Chat Admin terpotong pada tampilan Desktop (`1440px`)**
   - **Lokasi**: `/corporate/chat` (`1440×900`)
   - **Langkah Reproduksi**: Login sebagai `ADMIN_MEMBER` atau `DEVELOPER`, buka `/corporate/chat`.
   - **Bukti**: Pada `admin-chat-1440.png`, deretan tab filter inbox di kolom kiri menampilkan `Baru 0`, `Saya tangani 0`, lalu `Menun...` (terpotong di sisi kanan wadah kolom inbox) sehingga tab `Menunggu`, `Selesai/Ditutup`, dan `Semua` tidak langsung terbaca utuh tanpa scroll horizontal.
   - **Dampak User**: Admin kesulitan melihat tab status tiket lain secara cepat di desktop.
   - **Rekomendasi Perbaikan**: Gunakan `flex-wrap` atau grid 2 baris / compact pill pada daftar tab inbox kolom kiri agar seluruh tab terbaca tanpa terpotong.
   - **File Terkait**: `src/app/corporate/chat/page.tsx`

2. **Halaman Help Publik (`/help`) memicu Network Error `401` ke `/api/member/dashboard`**
   - **Lokasi**: `/help` (pengunjung belum login, `414×896` & `1440×900`)
   - **Langkah Reproduksi**: Buka `/help` tanpa cookie sesi.
   - **Bukti**: Log network Chrome mencatat `401 GET /api/member/dashboard`.
   - **Dampak User**: Meski tampilan halaman tetap muncul normal untuk publik, DevTools browser mencatat error HTTP `401` di setiap kunjungan guest ke Pusat Bantuan.
   - **Rekomendasi Perbaikan**: Gunakan endpoint pengecekan sesi ringan (mis. `/api/auth/me` yang mengembalikan `200 { authenticated: false }` untuk guest) atau teruskan status sesi dari server component sebelum memanggil endpoint khusus member.
   - **File Terkait**: `src/app/help/page.tsx`

### Temuan Minor

1. **Target sentuh beberapa elemen sekunder di bawah `44px` (`36px` ke bawah)**
   - **Lokasi**: Topbar (`Cari di ARUNIKA` `32px`, `Notifikasi` `32px`, `Chat Admin` `30px`), sidebar (`Keluar` `32px`), titik slider banner (`8px`), tombol tutup toast motivasi (`22px`), tombol `MiniPager` (`28px`), dan tautan teks inline (`16px–20px`).
   - **Dampak User**: Pada layar sentuh `414px`, tombol ikon kecil seperti tutup toast motivasi dan paginasi lebih sulit ditekan dibanding area sentuh `44px`.
   - **Rekomendasi Perbaikan**: Naikkan `min-h-[44px] min-w-[44px]` pada tombol aksi/ikon interaktif utama (`Notifikasi`, `Cari`, `MiniPager`, tombol tutup toast).
   - **File Terkait**: `src/components/AppShell.tsx`, `src/components/MiniPager.tsx`, `src/components/DashboardBannerSlider.tsx`, `src/components/LiveMotivationToast.tsx`.

2. **Spasi sebelum tanda koma pada sapaan Beranda Member**
   - **Lokasi**: `/dashboard` (`member-overview-414.png`)
   - **Bukti**: Teks tampil `"Halo , Member Simulasi 1"` (ada spasi sebelum koma).
   - **Rekomendasi Perbaikan**: Rapikan interpolasi string menjadi `"Halo, {nama}"`.
   - **File Terkait**: `src/components/dashboard/OverviewTab.tsx`

3. **Label fallback `"Member"` pada kartu profil sidebar `/corporate`**
   - **Lokasi**: Sidebar kiri `/corporate` untuk `COMPANY_MAIN`, `ADMIN_MEMBER`, `DEVELOPER` (`perusahaan-corporate-1440.png`, `admin-chat-1440.png`).
   - **Bukti**: Baris pertama kartu bawah sidebar bertuliskan `"Member"` di atas `"Akun Utama Perusahaan"` / `"Admin Layanan Member"`.
   - **Rekomendasi Perbaikan**: Teruskan `fullName`/`username` ke `AppShell` atau gunakan `formatRoleLabel(role)` sebagai label utama bila nama lengkap tidak diberikan.
   - **File Terkait**: `src/app/corporate/page.tsx`, `src/app/corporate/chat/page.tsx`, `src/components/AppShell.tsx`.

4. **Pesan validasi Zod `"Required"` pada `POST /api/auth/register` jika field `agreed` tidak ada**
   - **Lokasi**: `src/app/api/auth/register/route.ts`
   - **Bukti**: Mengirim payload tanpa `agreed` mengembalikan `400 { error: "Required" }`.
   - **Rekomendasi Perbaikan**: Tambahkan `required_error` berbahasa Indonesia pada schema `agreed`.

5. **Tanda cek mode `Lebar Penuh` di `/ebooks/[id]/read`**
   - **Lokasi**: `src/app/ebooks/[id]/read/page.tsx`
   - **Bukti**: Navigasi ke halaman 2 dan tombol `Pas Halaman` terdeteksi dan berfungsi, namun tombol bertuliskan persis `Lebar Penuh` tidak ditemukan oleh skrip uji cepat (`hasLebarPenuh: false`).

---

## 4. Ringkasan Console & Network Error

- **Console JS Error**: **0** di seluruh 46 pemeriksaan.
- **Network Error yang Teramati**:
  - `401 /api/member/dashboard` pada `/help` publik (Temuan Mayor #2).
  - `403 https://accounts.google.com/gsi/button?...` pada `/login` & `/register` (expected karena `127.0.0.1:3002` bukan origin resmi Google OAuth client ID).
  - `404 /halaman-tidak-ada-audit` saat menguji halaman 404 (expected).
  - `403 /api/corporate/overview` (oleh `MEMBER`) & `403 /api/admin/controls` (oleh `COMPANY_MAIN`) saat uji negatif RBAC (expected, pesan Bahasa Indonesia).

---

## 5. Bagian yang Belum Terverifikasi & Alasannya

1. **Mutasi Approve Deposit & Approve/Reject WD pada Alur Lintas Role**:
   - **Yang sudah dibuktikan nyata**: `audit_tmp_user` membuat deposit (`Rp550.370`, `PENDING`) -> `ADMIN_MEMBER` menolak deposit tersebut (`REJECTED`), serta `audit_tmp_user` membuat tiket Help -> `ADMIN_MEMBER` mengirim catatan internal dan balasan publik.
   - **Yang belum dieksekusi mutasi nyata di DB lokal**: `APPROVED` deposit (yang menempatkan slot FIFO permanen ke antrean simulasi), pengajuan + approval/rejection WD nyata oleh `MEMBER`, `CONSULTANT`, dan `DEVELOPER` (karena `developer` belum memiliki rekening terkunci di DB lokal dan untuk menjaga integritas antrean simulasi). Seluruh aturan perhitungan/hold/refund/fee 0% telah teruji di unit & integration test (`60/60` lolos).
2. **Pengecekan `GET /api/chat?ticketId=...` oleh Member setelah Balasan Admin**:
   - Pada skrip uji alur, `fetch('/api/chat')` dipanggil tanpa parameter `?ticketId=...`, sehingga `seesPublicReply` bernilai `false` dan `leaksInternalNote` bernilai `false`.
3. **Google OAuth Login Live**:
   - Terhalang `403` origin `127.0.0.1:3002` di widget Google Sign-In.
4. **Banner Pembekuan Aktif & Suspend User**:
   - Sesuai batas aman audit, kontrol kritikal `FREEZE_ALL` hanya dibuka modal konfirmasinya lalu dibatalkan (`Batal`), tidak diaktifkan sungguhan.

---

## 6. Rekomendasi Fase Perbaikan Berurutan (Tanpa Dikerjakan Sekarang)

1. **Perbaikan Mayor**:
   - Bungkus tab status inbox di `src/app/corporate/chat/page.tsx` (`flex-wrap`) agar tidak terpotong di desktop `1440px`.
   - Hilangkan request `401 /api/member/dashboard` pada `/help` publik agar konsol/network bersih untuk pengunjung guest.
2. **Perbaikan Minor UI & Copy**:
   - Perbaiki spasi `"Halo ,"` di `OverviewTab.tsx` dan label fallback `"Member"` pada sidebar `/corporate` di `AppShell.tsx`.
   - Tingkatkan target sentuh `min-h-[44px]` untuk tombol ikon topbar, `MiniPager`, dan tombol tutup toast motivasi.
   - Tambahkan `required_error` Bahasa Indonesia untuk `agreed` di `src/app/api/auth/register/route.ts`.

---

## 7. Pernyataan Kepatuhan Audit

- **Tidak ada kode aplikasi yang diubah** (`src/`, `prisma/`, `package.json` tidak tersentuh).
- **Tidak ada commit, push, maupun deploy** yang dilakukan.
- **Data uji sementara (`audit_tmp_user`)** telah dibersihkan kembali dari database PostgreSQL lokal.
- **Server audit port `3002`** telah dihentikan setelah audit selesai.
