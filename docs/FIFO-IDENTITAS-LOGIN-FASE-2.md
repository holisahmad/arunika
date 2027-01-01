# Fase 2 Identitas Login FIFO Global

Status: diperintahkan Cak Holis 1 Januari 2027 setelah Fase 1 di-Accept all. Kerjakan hanya Fase 2, lalu berhenti untuk laporan dan Accept all.

## Keputusan terbaru yang menggantikan keputusan lama

- Semua akun, termasuk member dan manajemen/Developer, boleh mempunyai Google bila diisi/dihubungkan.
- Satu akun FIFO tetap satu `userId`, dengan dua identitas masuk:
  1. user lokal/manual `username@myfifoglobal.com` + password;
  2. user Google/Gmail yang terhubung.
- `@myfifoglobal.com` hanya identitas login, bukan mailbox email sungguhan.
- Username terkunci setelah dibuat karena mengikat login, link referral, dan landing page. Nama boleh berubah.
- Google yang terhubung ke manajemen harus tercatat di audit log: akun manajemen mana terhubung ke email Google mana, kapan, dan oleh siapa. Jangan mencatat token Google/password.
- Google tidak boleh terhubung otomatis hanya karena email lama sama. Linking harus eksplisit dari sesi yang sudah login manual dan dikonfirmasi password saat ini.
- Akun promosi tetap tidak dapat login manual/Google atau menghubungkan Google.
- Mode Bantuan/impersonate tidak dapat menghubungkan Google atas nama user.
- Client ID Google lokal dan origin lokal sudah dikonfigurasi Cak Holis. Saat live, origin `https://myfifoglobal.com` dan `www` bila dipakai akan ditambahkan ke Google Cloud.
- Brief OTP WhatsApp masih diparkir; jangan mengaktifkan OTP atau mengklaim WA terverifikasi.
- Data simulasi akan dihapus sebelum deploy dan hanya akun manajemen dipertahankan, tetapi jangan menghapus data apa pun sekarang.
- Jangan mengubah atau merusak fitur selain identitas login. Jika ada dampak serius di luar fitur ini, berhenti pada bagian itu dan laporkan ke Cak Holis.

## Scope Fase 2

### 1. Login manual

- `POST /api/auth/login` menerima `username`, `username@myfifoglobal.com`, dan email lama selama transisi.
- Lookup memakai `username`, `manualLoginId`, dan `email` lama secara aman tanpa akun ganda.
- UI login menyebut identitas manual FIFO, bukan email aktif. Tampilkan akhiran `@myfifoglobal.com` atau petunjuk yang jelas tanpa merusak layout.
- Akun promosi dan suspend tetap ditolak.
- Password sementara/reset admin dan `mustChangePassword` tetap bekerja.

### 2. Register manual

- User mengisi username; akhiran `@myfifoglobal.com` terkunci di UI.
- Simpan `manualLoginId = username@myfifoglobal.com` dan `manualLoginCreatedAt`.
- Email yang diisi user diperlakukan sebagai email kontak, disimpan ke `contactEmail`; kolom `email` lama tetap diisi nilai yang sama selama transisi karena masih `NOT NULL @unique`.
- Username dinormalisasi huruf kecil, unik, dan nama role resmi terlarang untuk member: `admin`, `developer`, `owner`, `support`, `finance`, `system`, `fifo`, `fifoglobal`, `myfifoglobal`, `perusahaan`, `konsultan`, dan variasi role resmi lain yang relevan.
- UI memberi peringatan username tidak dapat diubah karena dipakai login dan link referral.
- Cek username memakai aturan yang sama.
- Referral, wallet, cycle, ketentuan, dan alur register lama tidak berubah selain identitas.

### 3. Seed dan pembuatan akun manajemen

- Seed 4 akun manajemen mengisi `manualLoginId` dan `manualLoginCreatedAt`.
- Email lokal lama boleh tetap sebagai transisi, tetapi identitas tampil/login utama adalah `@myfifoglobal.com`.
- Jangan mengubah password seed atau mencetak secret.

### 4. Login/daftar Google

- Pertahankan Google Identity Services `idToken` yang sudah ada.
- Cari akun dari `googleId` terlebih dahulu.
- Bila `googleId` sudah terhubung, semua role termasuk manajemen boleh login Google ke `userId` yang sama.
- Perbarui `googleEmail` dari klaim Google terverifikasi bila berubah; `googleLinkedAt` hanya diisi saat linking pertama.
- Hentikan auto-link berdasarkan `User.email` lama.
- Bila email Google sama dengan akun lama tetapi `googleId` belum terhubung, jangan login dan jangan menautkan otomatis. Kembalikan respons/kode yang jelas agar user login manual lalu menghubungkan Google di Pengaturan.
- Bila `googleId` sudah terhubung ke user lain, tolak.
- Akun promosi dan suspend ditolak.
- User Google baru pada Fase 2 boleh mempertahankan alur lengkapi WA/kota/persetujuan yang sudah ada agar tidak merusak fitur lain. Simpan `googleId`, `googleEmail`, `googleLinkedAt`, dan `contactEmail`. Username internal hasil generate boleh dipertahankan sementara karena `username` masih `NOT NULL`; `manualLoginId` tetap kosong sampai user membuat akun manual pada fase berikutnya.
- Jangan membuat akun manajemen baru dari Google. Google baru selalu member.

### 5. Hubungkan Google dari akun yang sudah login

- Tambahkan endpoint linking Google yang aman untuk member dan manajemen.
- Syarat: sesi login asli, bukan Mode Bantuan, bukan akun promosi, password saat ini benar, token Google valid, email Google terverifikasi.
- Satu `googleId` hanya untuk satu `userId`.
- Simpan `googleId`, `googleEmail`, `googleLinkedAt`; `contactEmail` boleh diisi bila masih kosong.
- Tulis audit log linking dan login Google manajemen yang memuat username/role, email Google terhubung, waktu, dan aktor. Jangan simpan token/password.
- Tambahkan UI Pengaturan/Profil bagian Metode Login yang menampilkan:
  - Akun Manual FIFO dan statusnya;
  - Google/Gmail terhubung atau tombol Hubungkan Google;
  - untuk manajemen juga tampil, karena keputusan terbaru mengizinkan Google.
- Putuskan Google belum wajib pada Fase 2 bila berisiko memperbesar scope; laporkan sebagai fase berikutnya. Jangan membuat tombol yang tidak bekerja.

### 6. Laporan

Buat `docs/audit-identitas-login-fase-2-2027-01-01/LAPORAN.md` berisi:

- perubahan alur manual, register, Google, dan linking;
- bukti satu userId mempunyai dua identitas masuk;
- bukti manajemen dapat login Google hanya setelah linking eksplisit;
- bukti auto-link email lama sudah berhenti;
- audit log linking/login Google manajemen;
- file yang berubah;
- test dan visual yang dijalankan;
- dampak ke fitur lain dan risiko serius;
- yang belum terverifikasi;
- rekomendasi Fase 3.

## Batas keras

- Hanya Fase 2. Jangan mengerjakan profil boleh dilewati, gerbang deposit/WD, buat password manual dari Google, OTP WA, atau perubahan referral/landing fase berikutnya.
- Jangan mengubah logika FIFO, deposit, WD, wallet, ledger, bonus, eBook, chat, gateway, atau panel keuangan.
- Jangan menghapus data simulasi.
- Jangan commit, push, atau deploy.
- Jangan menulis secret/password/token di laporan.
- Bila ada dampak serius di luar identitas login, berhenti dan laporkan sebelum melanjutkan.

## Verifikasi wajib

- Typecheck, test penuh, build.
- Test login username pendek, `username@myfifoglobal.com`, email lama transisi.
- Test register manual menyimpan `manualLoginId`, `contactEmail`, username terlarang/ganda ditolak.
- Test Google terhubung untuk member dan manajemen masuk ke userId yang sama.
- Test Google belum terhubung tetapi email lama sama tidak auto-link.
- Test linking eksplisit berhasil, password salah ditolak, Google milik user lain ditolak, Mode Bantuan ditolak, akun promosi ditolak.
- Test audit log linking/login Google manajemen memuat email Google terhubung tanpa token.
- Visual 414x896 dan 1440x900 untuk login, register, dan Pengaturan Metode Login.
- Pastikan data simulasi dan data keuangan tidak berubah oleh test terhadap DB lokal; gunakan DB uji terisolasi untuk test yang menulis data.
- Berhenti untuk Accept all Cak Holis.
