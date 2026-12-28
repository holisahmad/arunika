# 01 — Product Requirements Document (PRD)

> **Status:** Draft v1.0 (Corporate Specification)
> **Sumber Ketentuan:** [ketentuansistem.md](file:///d:/project-code/www/arunika/docs/ketentuansistem.md)
> **Nama Sistem:** Sementara menggunakan placeholder **`[SYSTEM_NAME]`** (dikonfigurasi terpusat di `src/config/brand.ts` / `.env` agar mudah diganti kapan saja).

---

## 1. Visi Produk
Membangun platform komunitas berbasis jaringan 3-tahap (5-member FIFO matrix) yang **ringan, cepat, aman dari peretasan & DDoS, mobile-first layaknya aplikasi Android** (tampilan mobile berbeda secara struktural dari desktop), memiliki **identitas warna dasar merah** yang tegas dan elegan (*anti-AI-slop*), dilengkapi **Landing Page Refferal**, **eBook Reader non-downloadable**, **Help Center**, serta **panel kontrol korporat** multi-level.

---

## 2. Peran Pengguna (RBAC — 5 Role Utama)

| No | Role | Kode Sistem | Deskripsi & Hak Akses Utama |
|---|---|---|---|
| 1 | **Akun Utama (Perusahaan)** | `COMPANY_MAIN` | Eksekutif dashboard: melihat seluruh member (aktif, siap tahap, tidak aktif, reset), total dana masuk perusahaan (hanya komponen Rp 500.000/pendaftaran), permintaan WD, sudah di-WD, sisa dana bersih setelah WD & % developer, sebaran member per kota. **Tidak melihat** dana kode unik, dana aktivasi, dan detail % developer. |
| 2 | **Akun Admin Member** | `ADMIN_MEMBER` | Semua visibilitas Akun Utama + **Approve/Reject Deposit** (review bukti transfer + alasan reject), **Approve/Reject WD**, jawab **Live Chat Member**, **Impersonate** (masuk ke akun member tanpa login untuk layanan & eksekusi dengan audit log), **Freeze WD** (per member / all), **Freeze per Modul** (daftar baru, deposit, WD) atau **Maintenance Mode menyeluruh**, setting terbatas di bawah Developer. |
| 3 | **Akun Konsultan** | `CONSULTANT` | Sama seperti member biasa + menerima **dana aktivasi Rp 50.000** dari setiap pendaftaran/re-aktivasi member, melihat history dana aktivasi, dan dapat **WD kapan saja** (minimal Rp 50.000). |
| 4 | **Akun Developer (Super Admin)** | `DEVELOPER` | Sama seperti member biasa + **Super Admin Panel**: seluruh kemampuan Admin Member, melihat **semua history dana masuk** (pendaftaran Rp 500.000, aktivasi Rp 50.000, kode unik, % developer), **Suspend All / Suspend per User**, **Audit Log menyeluruh**, **System Settings dinamis** (parameter biaya, persentase, maintenance, manajemen fitur). |
| 5 | **Member Biasa** | `MEMBER` | Daftar manual atau **Google OAuth**, deposit tahap 1 (+ kode unik), link referral & landing page pribadi, isi profil & kota, isi & **Lock Rekening Bank** (anti-pembobolan), WD saldo siklus & saldo referral, chat dengan Admin Member, akses **20 / 30 / 50 eBook PDF** (baca di browser, non-downloadable), dan Help Center. |

---

## 3. Kebutuhan Fungsional Utama

### FR-01: Registrasi & Autentikasi
- Daftar manual (Username, Email, Password, No. WA aktif, Kota, Kode Referral opsional) dan daftar/login via **Google OAuth**.
- Penangkapan **Kode Referral otomatis** dari URL landing page (`/r/[username]` atau `?ref=...`) yang disimpan di cookie browser selama beberapa hari (misal 30 hari).
- Ubah password dengan validasi password lama & kekuatan password.

### FR-02: Sistem Antrean Jaringan 3-Tahap (FIFO Berbasis Jam)
- Urutan member ditentukan oleh **timestamp pembayaran terkonfirmasi** (`confirmedAt` presisi milidetik/microsecond + sequence ID).
- **Anti-Double Slot**: Satu slot di Tahap 1 tidak pernah dihitung ganda ke dua upline berbeda (setiap member baru masuk ke tepat 1 parent yang belum penuh 5 anak sesuai urutan antrean global).
- **Tahap 1, Tahap 2, Tahap 3, dan Auto-Reset** mengikuti spesifikasi matematis pada [02-BUSINESS-LOGIC-ENGINE.md](file:///d:/project-code/www/arunika/docs/02-BUSINESS-LOGIC-ENGINE.md).

### FR-03: Deposit & Verifikasi Pembayaran
- Nominal Tahap 1: **Rp 500.000** (pendaftaran) + **Rp 50.000** (aktivasi) + **Kode Unik** (3 digit acak, misal `666` -> total `Rp 550.666`).
- Upload bukti transfer (dikompresi otomatis ke **WebP** untuk efisiensi storage).
- Admin Member / Developer memverifikasi: **Approve** (memicu transaksi atomik masuk antrean FIFO & distribusi dana) atau **Reject** (wajib isi alasan).

### FR-04: Dompet Terpisah, Lock Rekening & Penarikan (WD)
- Saldo terpisah jelas:
  1. **Saldo Bonus Referral** (Rp 100.000 per referral langsung bayar Tahap 1 — bisa di-WD kapan saja).
  2. **Saldo Siap WD Siklus** (Tahap 1: max Rp 1.000.000; Tahap 2: max Rp 2.500.000; Tahap 3: Rp 12.500.000).
  3. **Saldo Terkunci (Locked)** untuk naik tahap otomatis (Tahap 1 -> 2: Rp 1.000.000; Tahap 2 -> 3: Rp 2.500.000).
  4. **Saldo Aktivasi Konsultan** (khusus `CONSULTANT`, min WD Rp 50.000).
- **Biaya WD 10%** ditampilkan transparan saat pengajuan (Nominal Pengajuan, Biaya 10%, Dana Diterima Bersih).
- **Bank Account Lock**: Member mengisi nama pemilik (mengikat), nama bank (semua bank Indonesia / e-wallet), dan nomor rekening, lalu dapat menguncinya (`isLocked = true`). Saat terkunci, password yang bocor sekalipun tidak bisa mengubah rekening tujuan WD; pembukaan kunci hanya bisa lewat prosedur verifikasi ketat Admin/Developer.

### FR-05: Landing Page Member & Sistem eBook
- Setiap member aktif memiliki **Landing Page Promosi** (`/r/[username]`) berisi penjelasan sistem, CTA Daftar (otomatis membawa kode referral), dan tombol **Konsultasi WhatsApp** yang otomatis terisi nomor WA aktif member tersebut.
- **Fasilitas eBook PDF (Non-Downloadable)**:
  - Admin/Developer dapat mengunggah PDF eBook + sinopsis sebanyak mungkin.
  - Alokasi acak per user (judul berbeda-beda antar user):
    - **Fase 1**: maksimal **20 eBook**
    - **Fase 2**: maksimal **30 eBook**
    - **Fase 3**: maksimal **50 eBook**
    - Jika total eBook di sistem kurang dari kuota fase, tampilkan maksimal yang tersedia di sistem.
  - **Tetap dapat diakses** meski akun mengalami **Auto-Reset** di akhir Tahap 3.
  - PDF dirender di browser (canvas/viewer internal) tanpa tombol download, tanpa header `attachment`, dengan watermark identitas pembaca.

### FR-06: Layanan Member, Chat & Help Center
- **Live Chat / Ticketing** langsung antara Member dan Admin Member.
- **Help Center (`/help`)**: Panduan interaktif, FAQ tahapan, simulasi perhitungan, cara lock rekening, dan kontak bantuan.

---

## 4. Kebutuhan Non-Fungsional
- **Performa & Ringan**: Koneksi database ter-pooling, query terindeks, SSR/RSC selektif, aset gambar WebP terkompresi.
- **Keamanan & Anti-DDoS**: Rate limiting, WAF/header hardening, atomic DB locking (`FOR UPDATE`), audit log penuh, proteksi CSRF/XSS/SQLi.
- **UI/UX Mobile-First**: Tampilan mobile menyerupai aplikasi Android native (bottom navigation, bottom-up sheet, soft scroll, parallax), berbeda tata letak dengan desktop.
- **Teruji (Tested)**: Cakupan unit test & integration test untuk seluruh kalkulasi matriks, bonus, WD, dan keamanan RBAC.
