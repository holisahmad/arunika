# Brief Fase 4 Identitas Login FIFO Global

Tanggal: 1 Januari 2027
Status: Diperintahkan Cak Holis setelah Accept all Fase 3. Belum commit/push/deploy.

## Tujuan

Menuntaskan dampak username terkunci ke referral/landing/marketing dan checklist kelengkapan profil, tanpa mengubah logika uang dan tanpa mengaktifkan OTP WhatsApp yang masih diparkir.

## Keputusan yang berlaku

- Semua `@myfifoglobal.com` hanya identitas login, bukan mailbox email sungguhan.
- Semua member termasuk manajemen boleh mempunyai Google bila dihubungkan eksplisit; audit log mencatat email Google manajemen.
- Google tidak auto-link hanya karena email lama sama.
- Username terkunci setelah akun manual dibuat karena mengikat login, link referral, dan landing.
- Nama boleh berubah dengan audit; landing menampilkan nama terbaru pada URL username yang sama.
- User Google yang belum membuat akun manual belum mempunyai username pilihan final. Jangan membuat username otomatis dari Gmail.
- `referralCode` lama tetap dipertahankan agar kode/link lama yang sudah bekerja tidak rusak.
- Brief OTP WA masih diparkir. Jangan mengaktifkan OTP, pairing nomor, atau mengklaim WA terverifikasi.
- Jangan mengubah/merusak fitur selain identitas login, referral/landing/marketing terkait username, dan checklist profil. Bila dampak serius, berhenti dan laporkan.
- Jangan hapus data simulasi. Jangan commit, push, atau deploy.

## Scope Fase 4

### 1. Audit jalur referral dan landing

Petakan dan buktikan jalur yang sudah ada:

- route referral/landing publik;
- register dari referral;
- atribusi sponsor/upline;
- materi marketing dan tombol salin/bagikan link;
- Open Graph/metadata landing;
- akun promosi dan akun suspend pada landing/referral;
- pemakaian `username` versus `referralCode`.

Jangan mengganti atribusi sponsor yang sudah terbukti hanya demi menyamakan nama field.

### 2. Link referral username

- User yang sudah mempunyai `manualLoginId` harus mempunyai link user-facing `/r/[username]`.
- Link username membuka landing yang sama dan atribusi referral yang benar.
- Link/kode referral lama berbasis `referralCode` tetap bekerja sebagai kompatibilitas, kecuali audit membuktikan jalur itu memang tidak pernah dipakai publik; laporkan bukti sebelum menghapus apa pun.
- Username dinormalisasi huruf kecil dan route tidak membocorkan email, nomor WA, data keuangan, atau identitas Google pemilik landing.
- Landing menampilkan nama terbaru dan username; perubahan nama tidak mengubah URL.
- Open Graph memakai nama terbaru dan nama aplikasi FIFO Global, tanpa mengubah URL username.
- Akun promosi/suspend mengikuti aturan publik yang sudah ada; jangan membuka data atau atribusi baru tanpa dasar.

### 3. User Google belum membuat username

- Jangan tampilkan username internal hasil generate sebagai link referral final.
- Di Profil/Marketing tampilkan status jujur bahwa link referral username belum dibuat.
- Beri ajakan jelas untuk membuat akun manual opsional `username@myfifoglobal.com` di Metode Login.
- Setelah akun manual dibuat, link `/r/[username]` langsung tersedia dan `referralCode` lama tetap bekerja.
- Jangan membuat username otomatis dari Gmail atau nama.

### 4. Materi marketing

- Semua salin/bagikan link user-facing memakai `/r/[username]` bila username final tersedia.
- Bila username final belum tersedia, tombol salin link username dinonaktifkan/diganti ajakan membuat username, bukan menyalin username internal.
- Teks marketing tidak menyebut `@myfifoglobal.com` sebagai email aktif.
- Jangan mengubah isi janji bisnis, bonus, harga, atau ketentuan marketing di luar identitas/link.

### 5. Checklist kelengkapan profil

- Tampilkan checklist dasar yang konsisten dengan Fase 3: nama, nomor WA terisi, kota, persetujuan ketentuan, dan status akun manual/Google.
- Status WA harus jujur: `Nomor WhatsApp terisi, belum terverifikasi OTP` bila `waVerifiedAt` kosong. Jangan menyebut terverifikasi.
- Checklist dan banner tidak mengunci Home/halaman informasi.
- Fase 4 tidak menambah gerbang deposit/WD baru dan tidak mengubah logika FIFO, deposit, WD, wallet, ledger, bonus, eBook, chat, gateway, atau panel keuangan. Gerbang uang dan kewajiban WA terverifikasi menunggu keputusan/aktivasi OTP.

## Verifikasi wajib

- Typecheck, test penuh, build.
- E2E database terisolasi untuk:
  - landing `/r/[username]`;
  - referralCode lama tetap membuka/atribusi benar;
  - register dari link username mengatribusikan sponsor yang benar;
  - nama berubah, URL tetap dan landing/OG menampilkan nama terbaru;
  - user Google-only tidak menampilkan username internal sebagai link final;
  - setelah buat akun manual, link username tersedia;
  - akun promosi/suspend sesuai aturan lama;
  - checklist profil dan status WA belum terverifikasi tampil jujur.
- Visual Headless Chrome 414x896 dan 1440x900 untuk landing referral, Profil/Marketing user Google-only, dan Profil/Marketing user berusername.
- Pastikan data simulasi dan data keuangan database lokal utama tidak berubah.
- Laporan di `docs/audit-identitas-login-fase-4-2027-01-01/LAPORAN.md`.
- Berhenti untuk Accept all Cak Holis.
