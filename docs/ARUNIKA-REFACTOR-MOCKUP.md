# ARUNIKA — Refactor Desain Sistem Berdasarkan Mockup Approved

Status: DESAIN MOCKUP APPROVED oleh pemilik proyek. Dokumen ini adalah perintah
refactor UI/UX. Fokus: refactor tampilan dan struktur komponen agar sejalan
dengan mockup. Bukan mengubah logika bisnis, skema database, atau aturan
keuangan yang sudah teruji.

---

## 1. Sumber Kebenaran Desain

Mockup JPG ada di folder project:

`D:\project-code\www\arunika\docs\mockup\`

Isi 21 file:
- `A Landing Referral - Mobile.jpg` / `- Desktop.jpg`
- `B Login-Register - Mobile.jpg` / `- Desktop.jpg`
- `C Dashboard Member - Mobile.jpg` / `- Desktop.jpg`
- `D Jaringan - Mobile.jpg` / `- Desktop.jpg`
- `E Dompet-WD - Mobile.jpg` / `- Desktop.jpg`
- `F Deposit - Mobile.jpg` / `- Desktop.jpg`
- `G eBook + Reader - Mobile.jpg` / `- Desktop.jpg`
- `H Profil-Lock Rekening - Mobile.jpg` / `- Desktop.jpg`
- `I Chat Admin-Help Center - Mobile.jpg` / `- Desktop.jpg`
- `J Panel Korporat - Mobile.jpg` / `- Desktop.jpg`
- `ARUNIKA - Komponen reusable.jpg`

Aturan:
1. Buka dan pelajari setiap gambar mockup sebelum mengubah kode halaman terkait.
2. Mockup adalah acuan visual utama: layout, hierarki, warna, komponen,
   kepadatan informasi, dan bahasa micro-copy mengikuti mockup.
3. Jika ada fitur/halaman yang belum ada mockup-nya, desain sendiri mengikuti
   tema, token warna, komponen, dan pola layout yang sama persis. Jangan
   membuat gaya visual baru yang menyimpang.
4. Spesifikasi tertulis pendukung: `docs/05-UI-UX-AND-ASSETS.md`,
   `docs/01-PRD-REQUIREMENTS.md`, `docs/02-BUSINESS-LOGIC-ENGINE.md`.
   Jika teks dan mockup berbeda soal tampilan, mockup menang.

## 2. Design Tokens (Wajib Konsisten)

Warna:
- Primary Crimson Red: `#DC2626` — CTA utama, indikator aktif, aksen brand
- Deep Maroon/Ruby: `#991B1B`, `#7F1D1D` — header gradasi terukur, badge premium
- Aksen merah terang: `#EF4444` — aksen di kartu gelap
- Background aplikasi: `#FAFAFA`
- Card: `#FFFFFF` dengan border halus `#E5E7EB`, bayangan sangat tipis
- Dark accent card (saldo/VIP): `#18181B` dengan aksen `#EF4444`
- Teks utama mendekati hitam zinc, teks sekunder abu zinc
- Status: sukses hijau, menunggu amber/kuning, ditolak/gagal merah,
  terkunci abu/gelap dengan ikon gembok, info biru hanya seperlunya

Tipografi:
- Heading: Plus Jakarta Sans, tegas, modern
- Body: Inter, sangat terbaca
- Nominal Rupiah, kode unik, angka antrean: JetBrains Mono / tabular-nums,
  format `Rp550.666`, pemisah ribuan titik

Bentuk dan ritme:
- Radius kartu 12–16px, tombol dan input radius konsisten
- Jarak antar elemen konsisten 16/24px, padding kartu lega
- Target sentuh mobile minimal 44px
- Ikon garis (line icon) konsisten satu keluarga, ukuran seragam
- Logo: simbol geometris perisai/simpul 5-titik merah ruby

Larangan:
- Tanpa gradien ungu-biru generik, tanpa gaya AI-slop
- Tanpa lorem ipsum; data contoh realistis Indonesia
- Tanpa janji penghasilan berlebihan di landing; bahasa jujur dan terukur
- Hierarki angka jujur: Saldo Siap WD, Saldo Referral, Saldo Terkunci,
  Saldo Aktivasi selalu terpisah visual dan berlabel jelas

## 3. Pola Layout Mobile-First vs Desktop

Mobile (<768px), Android-like, acuan frame 414px:
- Bottom navigation tetap: Beranda, Jaringan, Dompet, eBook, Profil
- Header ringkas: logo/nama, notifikasi, avatar
- Aksi Deposit, WD, Lock Rekening, filter: bottom-up sheet/drawer
- Daftar data: kartu sentuh-friendly, bukan tabel sempit
- Satu kolom, urutan informasi sama dengan mockup mobile

Desktop (>=768px), executive workspace, acuan frame 1440px:
- Sidebar kiri collapsible + topbar status/pencarian
- Bento grid untuk ringkasan, data table untuk daftar panjang
- Aksi: dialog tengah atau side inspector panel
- Split-pane bila perlu, scroll independen

Keduanya halaman yang sama dengan struktur adaptif nyata, bukan desktop
diperkecil. Komponen dan bahasa visual tetap satu produk.

## 4. Komponen Reusable yang Harus Dibangun/Dirapikan

Acuan: `ARUNIKA - Komponen reusable.jpg`.

- Button: primer crimson, sekunder outline, ghost, danger, loading, disabled
- Card: kartu statistik, kartu saldo gelap, kartu daftar mobile
- Badge status: Aktif, Menunggu Verifikasi, Disetujui, Ditolak, Terkunci,
  Siap WD, chip tahap (Tahap 1/2/3), chip siklus
- Progress slot jaringan: visual 5 simpul/titik terisi vs kosong
- Input, dropdown/select, radio, checkbox, upload bukti dengan preview
- Table desktop + card list mobile untuk data yang sama
- Bottom navigation mobile, sidebar desktop, topbar, breadcrumb seperlunya
- Bottom sheet mobile, dialog desktop, toast, empty state, skeleton loading
- Avatar inisial, ikon status, banner informasi/peringatan
- Komponen nominal Rupiah mono, komponen salin (copy) untuk kode unik/link

Refactor komponen ke folder komponen bersama yang rapi; hindari duplikasi
markup besar antar halaman. Pertahankan perilaku dan data yang sudah jalan.

## 5. Pemetaan Mockup ke Halaman/Route

Sesuaikan dengan struktur Next.js App Router yang sudah ada
(`src/app/...`). Route yang sudah ada antara lain: `/`, `/r/[username]`,
`/login`, `/register`, `/dashboard`, `/corporate`, `/ebooks`, `/help`.
Buat/rapikan route tambahan bila dibutuhkan mockup, tanpa memutus route lama.

A. Landing Referral (`/r/[username]`, dan landing publik `/`):
hero merah elegan, logo, judul tegas komunitas 3-tahap transparan, CTA Daftar,
CTA Konsultasi WhatsApp pemilik referral, statistik ringkas, cara kerja
3 tahap visual 5 simpul, simulasi perhitungan jujur, fasilitas eBook,
testimoni singkat, FAQ ringkas, footer, label "Diajak oleh @username".

B. Login/Register (`/login`, `/register`):
login username/email + password + Google; register username, email, password,
WA aktif, kota, kode referral otomatis dari link, persetujuan ketentuan,
state error/loading.

C. Dashboard Member (`/dashboard` Beranda):
sapaan + username, chip Tahap/Siklus, kartu saldo gelap utama (Siap WD besar,
Referral, Terkunci, total), progress slot 3 dari 5 dengan nama member,
checklist syarat naik tahap, aksi cepat Deposit/WD/Salin Link/Chat Admin,
ringkasan referral, aktivitas terakhir, banner eBook fase.

D. Jaringan:
visual simpul saya + 5 slot children terisi/kosong berbeda jelas, daftar
member di bawah saya (tahap, kota, tanggal gabung, status), posisi antrean
global FIFO, tab Tahap 1/2/3, penjelasan FIFO singkat.

E. Dompet/WD:
4 saldo terpisah berpenjelasan jujur, form WD pilih sumber saldo + nominal +
biaya 10% + diterima bersih mono + rekening tujuan terkunci bergembok,
riwayat WD berstatus dan alasan tolak, riwayat ledger.

F. Deposit:
rincian Rp500.000 + Rp50.000 + kode unik = total mono besar tombol salin,
rekening tujuan perusahaan, upload bukti transfer preview WebP,
status verifikasi menunggu/disetujui/ditolak + alasan, bantuan admin.

G. eBook + Reader (`/ebooks`):
kuota fase 20/30/50, grid cover + sinopsis, badge terkunci fase berikutnya,
reader PDF di browser watermark username diagonal samar, navigasi halaman,
progres membaca, TANPA tombol download.

H. Profil/Lock Rekening:
profil nama/username/email/WA/kota, form rekening nama pemilik mengikat +
bank/e-wallet + nomor, peringatan tegas sebelum kunci, state terkunci
bergembok, ubah password, link referral salin/bagikan WA.

I. Chat Admin/Help Center (`/help` + chat):
gelembung chat member/admin, status online, input + lampiran; help pencarian,
kategori FAQ Tahapan/Deposit/WD/Lock Rekening/eBook, simulasi perhitungan,
kontak bantuan.

J. Panel Korporat (`/corporate`):
dashboard eksekutif total member aktif/siap tahap/tidak aktif/reset, dana
masuk perusahaan, WD pending, sudah di-WD, sisa dana bersih, grafik member
baru, sebaran kota, antrean verifikasi deposit approve/reject dengan thumbnail
bukti, antrean WD, tabel member filter role/tahap/kota/status, toggle freeze
modul, maintenance mode, audit log ringkas. Mobile: kartu antrean aksi besar.
Hormati visibilitas per role: COMPANY_MAIN tidak melihat kode unik, dana
aktivasi, detail % developer.

## 6. Fitur Tanpa Mockup

Untuk halaman/state yang tidak ada di 21 mockup — misalnya halaman error,
404, maintenance, suspend/freeze state, impersonate banner, system settings
developer, audit log detail, notifikasi, halaman sukses/gagal transaksi,
empty state semua daftar — desain mengikuti tema ini:
token warna sama, komponen sama, pola mobile bottom-nav/bottom-sheet dan
desktop sidebar/tabel yang sama, micro-copy Indonesia natural.
Catat di laporan akhir halaman apa saja yang didesain tanpa mockup.

## 7. Batasan Refactor

- Fokus refactor desain/UI dan struktur komponen. JANGAN mengubah logika
  bisnis FIFO 3-tahap, perhitungan saldo/WD 10%, lock rekening, RBAC 5 role,
  skema Prisma, atau API yang sudah teruji, kecuali penyesuaian kecil yang
  benar-benar dibutuhkan tampilan dan dilaporkan.
- Jangan menghapus fitur yang sudah jalan. Jangan memutus route lama.
- Pertahankan keamanan: eBook non-downloadable + watermark, bank lock,
  audit log, rate limit, validasi form.
- Aset gambar WebP terkompresi; upload bukti tetap dikompresi WebP.
- Performa ringan: hindari library UI berat baru; pakai Tailwind yang ada.
- Aksesibilitas dasar: label form, fokus terlihat, kontras cukup, alt text.

## 8. Cara Kerja dan Verifikasi

1. Inventaris halaman/komponen saat ini, petakan ke mockup A–J.
2. Bangun/rapikan design tokens dan komponen reusable lebih dulu.
3. Refactor per layar mengikuti urutan A sampai J, mobile-first lalu desktop.
4. Jalankan typecheck/build dan test yang ada; perbaiki error sampai bersih.
5. Periksa visual tiap halaman di lebar mobile 414px dan desktop 1440px:
   tidak ada overlap, teks terpotong, tabel meluber, atau bottom nav menutupi
   konten.
6. Laporkan: file diubah, halaman selesai per mockup, halaman tanpa mockup
   yang disesuaikan tema, hasil build/test, dan sisa pekerjaan bila ada.

Selesai berarti: seluruh layar A–J sejalan mockup approved di mobile dan
desktop, komponen konsisten, build bersih, fitur lama tetap jalan.
