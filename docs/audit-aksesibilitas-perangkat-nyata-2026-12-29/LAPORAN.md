# Laporan Audit Aksesibilitas dan Pengalaman Perangkat Nyata Arunika

Tanggal: 2026-12-29  
Acuan: [ARUNIKA-AUDIT-AKSESIBILITAS-PERANGKAT-NYATA.md](../ARUNIKA-AUDIT-AKSESIBILITAS-PERANGKAT-NYATA.md)

## Ringkasan Eksekutif

Pengujian dilakukan pada **18 rute** (publik, member, korporat) di **4 viewport** (`360×740`, `414×896`, `768×1024`, `1440×900` = **72 kombinasi**) menggunakan database & server produksi terisolasi (`arunika_audit_a11y`, port `3023`, sudah dibersihkan) serta Chrome headless dengan emulasi `prefers-reduced-motion: reduce`, zoom teks 200%, dan jaringan lambat 3G.

- **Hal yang sudah sangat baik**:
  - **Nol overflow horizontal (`0/72`)** di seluruh viewport termasuk layar sempit `360×740` dan zoom teks `200%`.
  - **Nol gambar tanpa `alt`**, **nol tombol tanpa label**, **1 `<h1>` konsisten** per halaman, dan landmark `<main>` + `<nav>` hadir di semua halaman.
  - `ActionToast` memiliki `role="status"`/`role="alert"` dan `aria-live="polite"`/`"assertive"` serta dapat ditutup manual; `globals.css` mematikan animasi saat `prefers-reduced-motion: reduce`; jaringan lambat 3G tetap menampilkan kerangka/konten (tidak blank putih).
- **Temuan yang perlu diperbaiki**:
  - **Modal/Dialog (`ConfirmDialog` & `BottomSheet`)** belum memiliki `role="dialog"`, `aria-modal="true"`, penanganan tombol `Escape`, maupun pemulihan fokus setelah ditutup.
  - **Target sentuh mobile (`< 44px`)** masih ditemukan di beberapa tombol/tautan kecil (`32–40px`).
  - **Kontras teks** pada teks abu-abu terang (`zinc-400` di latar putih = `2.56:1`, `zinc-500` di kartu gelap `#18181B` = `3.67:1`) dan teks merah `#DC2626` di latar `red-50` (`4.41:1`, tipis di bawah `4.5:1`).
  - **Input pencarian/filter tanpa `<label>` / `aria-label`** di `/ebooks`, `/corporate`, `/corporate/chat`, dan `/corporate/ebooks`, serta **1 lompatan heading (`h1` -> `h3`)** di `/dashboard`.

---

## Temuan Berbukti & Rekomendasi Ringan

### 1. [Mayor] Dialog & Bottom Sheet Belum Mendukung Keyboard `Escape`, `role="dialog"`, dan Pemulihan Fokus
- **Halaman terdampak**: Semua dialog konfirmasi (`ConfirmDialog`) dan sheet mobile (`BottomSheet`) di `/dashboard` (Deposit, WD, Lock Rekening), `/corporate` (Kontrol Kritikal, Approve/Tolak, Reset Password, Unlock Rekening), `/corporate/finance`, dan `/ebooks`.
- **Bukti Inspeksi Kode**:
  - `src/components/BottomSheet.tsx` & `src/components/ConfirmDialog.tsx` belum memiliki `role="dialog"`, `aria-modal="true"`, listener `keydown` untuk tombol `Escape`, maupun penyimpanan `document.activeElement` untuk mengembalikan fokus saat modal ditutup.
  - Tombol tutup (`X`) pada `BottomSheet.tsx` hanya `p-2` (~`36×36px`) dan tombol tutup pada `ActionToast.tsx` `36×36px` (`< 44px`).
- **Dampak Member**: Pengguna keyboard / pembaca layar tidak bisa menutup dialog dengan `Escape`, fokus bisa lolos ke elemen belakang modal, dan pengguna layar sentuh lebih sulit mengetuk ikon tutup.
- **Rekomendasi Ringan**: Tambah `role="dialog"` + `aria-modal="true"`, listener `Escape` (saat tidak sedang `submitting`), kembalikan fokus ke pemicu saat tutup, dan perbesar tombol `X` ke `min-w-[44px] min-h-[44px]`.

### 2. [Mayor] Beberapa Target Sentuh Interaktif di Layar Mobile (`360×740` & `414×896`) di Bawah `44px`
- **Halaman & Bukti Uji Nyata (`360×740`)**:
  - Header `AppShell` / `PublicShell`: tombol/link `Chat Admin Member` (`40×40px`), avatar profil `BM` / `AR` (`36×36px`), badge link `FIFO GLOBAL` (`30–34px`).
  - `/dashboard` (Beranda): 3 tombol indikator slide banner (`32×36px`).
  - `/dashboard?tab=network`, `/dashboard?tab=deposit`, `/dashboard?tab=profile`, `/marketing`, `/preview/[token]`: tombol sekunder ukuran `sm` (`Button size="sm"` tingginya `38px`, mis. *Refresh Status*, *Salin Link Referral*, *Keluar Akun*, *Sebelumnya/Berikutnya* pratinjau).
  - `/corporate` & `/corporate/chat` & `/corporate/ebooks`: tab/filter pill (`36–38px`), tombol aksi tabel/kartu (`38px`), link *Kembali ke Panel Korporat* (`16px`).
  - `/register`: checkbox persetujuan `13×20px` (perlu area klik/label minimal `44px`).
- **Dampak Member**: Member di HP layar kecil (360px) rentan salah tekan atau harus mengetuk berulang kali.
- **Rekomendasi Ringan**: Naikan `min-h-[44px]` pada `Button size="sm"` di mobile (`min-h-[44px] md:min-h-[36px]`), tombol ikon header, dan indikator banner.

### 3. [Mayor] Kontras Teks Abu-Abu Terang & Merah di Latar Merah Muda di Bawah 4.5:1
- **Bukti Pengukuran RGB Chrome (`414×896` & `1440×900`)**:
  - Teks `Kosong` / label abu-abu `text-zinc-400` (`rgb(161, 161, 170)`) di atas kartu putih `#FFFFFF`: rasio **2.56:1** (syarat WCAG AA `4.5:1`) — muncul di `/`, `/r/[username]`, `/dashboard` (*Posisi Anda Sekarang*, *Aktivitas Terbaru*), `/dashboard?tab=network` (5 kartu mitra kosong), `/login` (*atau*), `/corporate/ebooks`.
  - Teks keterangan `text-zinc-500` (`rgb(113, 113, 122)`) di atas kartu gelap `#18181B` pada `/corporate`: rasio **3.67:1** (di bawah `4.5:1`).
  - Tab bottom nav aktif berwarna `#DC2626` (`rgb(220, 38, 38)`) di atas latar `red-50` (`rgb(254, 242, 242)`): rasio **4.41:1** (sedikit di bawah `4.5:1`).
  - *(Catatan metode: detector otomatis juga mencatat rasio rendah pada banner gradien merah di `/` dan `/dashboard` karena pembacaan CSS `backgroundColor` tidak membaca `background-image: linear-gradient`, secara visual teks putih di atas merah gelap `#991B1B`/`#7F1D1D` tetap terbaca kontras.)*
- **Dampak Member**: Teks keterangan dan status kartu kosong di layar HP di luar ruangan sulit dibaca.
- **Rekomendasi Ringan**: Ganti `text-zinc-400` pada teks informatif di latar putih menjadi `text-zinc-500`/`text-zinc-600`, ganti `text-zinc-500` di `DarkCard` (`#18181B`) menjadi `text-zinc-300`, dan pakai `#991B1B` (maroon) untuk teks di atas `red-50`.

### 4. [Mayor] Input Pencarian/Filter Tanpa `<label>` / `aria-label` untuk Pembaca Layar
- **Halaman & Bukti Uji Nyata**:
  - `/ebooks`: input `Cari judul atau topik eBook...` tanpa `aria-label`/`<label>`.
  - `/corporate`: 26 kontrol filter/input di direktori member & pengaturan sistem inti (`Cari nama, @username, kota...`, `select` filter, input angka pengaturan) belum terhubung `htmlFor`/`aria-label`.
  - `/corporate/chat`: input `Cari nama, @user, subjek... (/)`.
  - `/corporate/ebooks`: input `Cari judul...`.
- **Dampak**: Pembaca layar hanya membacakan placeholder (yang hilang saat diketik) atau "edit text" tanpa konteks.
- **Rekomendasi Ringan**: Tambahkan `aria-label` eksplisit atau `<label className="sr-only">` pada seluruh input pencarian/select filter tersebut.

### 5. [Minor] Lompatan Hierarki Heading (`h1` -> `h3`) di Beranda Dashboard & Belum Ada `env(safe-area-inset-bottom)`
- **Bukti Uji Nyata & Kode**:
  - `/dashboard` (semua viewport): ditemukan `headingSkips: 1` (ada `<h3>` langsung di bawah `<h1>` tanpa `<h2>` perantara).
  - `src/components/AppShell.tsx`: bottom navigation mobile memakai `pb-[env(safe-area-inset-bottom)]` atau tinggi tetap — perlu dipastikan padding bawah halaman (`pb-24`) cukup pada HP ber-gesture bar / keyboard virtual aktif.

---

## Ringkasan Hasil Uji Lintas Cakupan

| Aspek Uji | Cakupan | Hasil Terbukti |
| :--- | :--- | :--- |
| **Overflow Horizontal (4 Viewport)** | `360×740`, `414×896`, `768×1024`, `1440×900` × 18 rute (`72` cek) | **0/72 overflow** (`docW <= winW`) |
| **Zoom Teks 200%** | `/`, `/dashboard?tab=wallet`, `/corporate/finance` di `360px` | **0 overflow** (`360px`, `565px`, `569px` sesuai lebar viewport) |
| **`prefers-reduced-motion: reduce`** | Emulasi media Chrome + `globals.css` | Animasi CSS mati, layout stabil |
| **Jaringan Lambat (3G)** | `/dashboard?tab=deposit` (latency 800ms, 50KB/s) | Halaman tetap tampil (`textLen: 356`), tombol submit punya state `loading` anti-dobel klik |
| **Deposit 3 Metode & WD Gateway** | `/dashboard?tab=deposit` (Manual/QRIS/VA) & `/dashboard?tab=wallet` | Rapi di `360px` s.d. `1440px`, label Bahasa Indonesia informatif |
| **Gambar `alt` & Landmark** | Seluruh 18 rute | **0** gambar tanpa `alt`, `<main>` & `<nav>` ada di semua rute |

### Bukti Screenshot Tersimpan (`docs/audit-aksesibilitas-perangkat-nyata-2026-12-29/`)
- `landing-360x740.png`, `landing-1440x900.png`
- `dash-deposit-360x740.png`, `dash-deposit-1440x900.png`
- `corp-360x740.png`, `corp-1440x900.png`

---

## Pemisahan Bukti vs Belum Terverifikasi Perangkat Fisik
- **Terbukti di Browser Headless & Inspeksi Kode**: layout 4 viewport, zoom 200%, kontras RGB, ukuran bounding box target sentuh, atribut `alt`/label/heading/landmark, `aria-live` toast, `prefers-reduced-motion`, simulasi jaringan 3G, serta absennya `Escape`/focus-trap di `ConfirmDialog` & `BottomSheet`.
- **Belum Terverifikasi di Perangkat Fisik**: uji pembaca layar nyata (TalkBack Android / NVDA Windows / VoiceOver iOS) dengan suara aktif serta perilaku keyboard virtual Android Chrome fisik yang mendorong viewport saat mengetik di dalam `BottomSheet`.

## Konfirmasi Batas Aman
Audit ini dilakukan pada database & server terisolasi (`arunika_audit_a11y`, port `3023`, sudah dibersihkan). **Tidak ada** kode aplikasi, database utama, commit, push, maupun deploy yang diubah.
