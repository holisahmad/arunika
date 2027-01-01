# Fase 3 Identitas Login FIFO Global

Status: diperintahkan Cak Holis 1 Januari 2027 setelah hasil Fase 2 diperiksa. Kerjakan hanya Fase 3, lalu berhenti untuk laporan dan Accept all.

## Konteks dan keputusan

- Fase 1 dan Fase 2 sudah dikerjakan; working tree berisi perubahan keduanya dan belum commit/push/deploy. Jangan mengulang atau menimpa hasil fase sebelumnya.
- Satu akun FIFO tetap satu `userId` dengan identitas lokal/manual `username@myfifoglobal.com` dan/atau Google terhubung.
- Semua member termasuk manajemen boleh mempunyai Google bila dihubungkan eksplisit. Audit log mencatat email Google manajemen.
- `@myfifoglobal.com` hanya identitas login, bukan mailbox email sungguhan.
- Username terkunci setelah akun manual dibuat karena mengikat login, link referral, dan landing page. Nama boleh berubah dan dicatat audit.
- User yang daftar Google boleh opsional membuat username manual + password. Boleh juga tidak membuat dan tetap login Google saja.
- User baru diarahkan dulu ke Profil/Lengkapi Data, tetapi boleh melewati untuk melihat Home.
- Brief OTP WhatsApp masih diparkir; jangan mengaktifkan OTP atau mengklaim WA terverifikasi.
- Data simulasi akan dihapus sebelum deploy dan hanya akun manajemen dipertahankan, tetapi jangan menghapus data apa pun sekarang.
- Jangan mengubah atau merusak fitur selain identitas login/profil onboarding. Jika dampak serius di luar fitur ini, berhenti pada bagian itu dan laporkan ke Cak Holis.

## Scope Fase 3

### 1. Buat akun manual dari akun Google

- Tambahkan endpoint aman untuk user yang sudah login, `manualLoginId` masih kosong, dan belum mempunyai password manual.
- Form di Profil/Pengaturan Metode Login:
  - username yang diisi user;
  - akhiran `@myfifoglobal.com` terkunci;
  - password dan konfirmasi password;
  - peringatan username tidak dapat diubah setelah disimpan karena dipakai login dan link referral;
  - pilihan ini opsional, user Google boleh melewati.
- Validasi memakai helper Fase 2: normalisasi huruf kecil, format, username role resmi terlarang, unik pada `username` dan `manualLoginId`, kebijakan password yang sudah ada.
- Simpan atomik:
  - `username` menjadi username pilihan user;
  - `manualLoginId = username@myfifoglobal.com`;
  - `passwordHash`;
  - `manualLoginCreatedAt`.
- Alasan `username` ikut diganti satu kali: user Google saat ini mempunyai username internal hasil generate. Username pilihan harus menjadi identitas referral/landing final, bukan username acak. `referralCode` lama jangan diubah agar kode referral yang sudah ada tetap bekerja.
- Catat audit log pembuatan akun manual, termasuk username internal lama dan username final, tanpa password.
- Setelah berhasil, user dapat login manual dan Google ke `userId` yang sama.
- Tolak bila:
  - tamu;
  - Mode Bantuan/impersonate;
  - akun promosi;
  - `manualLoginId` atau password manual sudah ada;
  - username terlarang/sudah dipakai;
  - password/konfirmasi tidak valid.
- Manajemen yang sudah mempunyai akun manual tidak dapat membuat ulang atau mengganti username.

### 2. Putuskan Google dengan aman

- Tambahkan endpoint dan UI Putuskan Google untuk member dan manajemen.
- Syarat wajib:
  - sesi login asli, bukan Mode Bantuan;
  - bukan akun promosi;
  - sudah mempunyai `manualLoginId` dan `passwordHash` aktif;
  - konfirmasi password saat ini benar;
  - popup konfirmasi dampak sebelum menjalankan.
- Bila user hanya mempunyai Google dan belum membuat akun manual, unlink ditolak dengan pesan bahasa user agar membuat akun manual dulu.
- Setelah unlink:
  - kosongkan `googleId`, `googleEmail`, `googleLinkedAt`;
  - catat audit log member/manajemen berisi username, role, dan email Google yang diputuskan, tanpa token/password;
  - naikkan `sessionVersion` dan akhiri sesi saat ini agar user masuk ulang memakai akun manual. UI menjelaskan hal ini sebelum konfirmasi.
- Google yang sudah diputuskan tidak dapat login lagi sampai dihubungkan ulang secara eksplisit.

### 3. Profil/Lengkapi Data boleh dilewati

- Gunakan `profileCompletedAt` sebagai penanda profil awal selesai.
- Profil dianggap lengkap bila data dasar yang sudah wajib saat ini tersedia: nama, nomor WA, kota, dan persetujuan ketentuan. Jangan menambah kewajiban data baru pada Fase 3.
- User baru dari register manual/Google diarahkan ke Profil/Lengkapi Data setelah berhasil masuk, kecuali ada `nextPath` aman yang memang harus dihormati.
- Di halaman profil onboarding tampilkan tombol/jalan **Lewati dulu, lihat Home** yang jelas. Melewati tidak mengisi `profileCompletedAt` dan tidak mengunci Home/halaman informasi.
- Tampilkan pengingat lengkapi profil yang tidak mengganggu bila `profileCompletedAt` masih kosong.
- Endpoint/simpan profil yang sudah ada mengisi `profileCompletedAt` saat data dasar lengkap. Bila data belum lengkap, jangan mengisi penanda.
- Akun lama/manajemen yang datanya sudah lengkap tidak boleh terjebak onboarding. Tangani secara aman tanpa mengubah data simulasi/keuangan; bila perlu backfill, laporkan dulu dan gunakan cara idempoten yang hanya mengisi `profileCompletedAt` akun lengkap.
- Gerbang deposit/WD berdasarkan profil belum dikerjakan pada Fase 3, selain aturan yang sudah ada. Jangan mengubah logika deposit/WD.

### 4. Username terkunci, nama boleh berubah

- UI profil menampilkan username/manualLoginId sebagai terkunci/tidak dapat diubah.
- Nama lengkap/tampilan boleh diubah melalui alur profil yang sudah ada.
- Bila nama benar-benar berubah, isi `nameChangedAt` dan catat audit log nama lama/baru serta aktor. Mode Bantuan tidak boleh mengubah nama atas nama member.
- Landing/referral tetap memakai username yang sama dan menampilkan nama terbaru.
- Jangan menambah jeda/cooldown perubahan nama pada Fase 3 karena belum diputuskan Cak Holis; audit adalah pengaman fase ini.

### 5. Laporan

Buat `docs/audit-identitas-login-fase-3-2027-01-01/LAPORAN.md` berisi:

- alur buat akun manual dari Google;
- bukti username pilihan menjadi username/referral final dan `referralCode` lama tidak berubah;
- alur unlink Google dan pengaman akun Google-only;
- alur profil boleh dilewati dan `profileCompletedAt`;
- username terkunci dan perubahan nama teraudit;
- file yang berubah;
- test dan visual;
- dampak ke fitur lain dan risiko serius;
- yang belum terverifikasi, termasuk popup Google asli bila masih memakai stub;
- rekomendasi fase berikutnya.

## Batas keras

- Hanya Fase 3. Jangan mengerjakan OTP WA, gerbang deposit/WD baru, reset password, perubahan referral/landing selain username final di atas, atau fitur lain.
- Jangan mengubah logika FIFO, deposit, WD, wallet, ledger, bonus, eBook, chat, gateway, atau panel keuangan.
- Jangan menghapus data simulasi.
- Jangan commit, push, atau deploy.
- Jangan menulis secret/password/token di laporan.
- Bila ada dampak serius di luar identitas login/profil onboarding, berhenti dan laporkan sebelum melanjutkan.

## Verifikasi wajib

- Typecheck, test penuh, build.
- Test user Google membuat akun manual: username terlarang/ganda ditolak, password tidak cocok ditolak, berhasil menyimpan username/manualLoginId/passwordHash/manualLoginCreatedAt, referralCode tetap, login manual dan Google kembali ke userId sama.
- Test membuat akun manual kedua kali, Mode Bantuan, akun promosi, dan tamu ditolak.
- Test unlink: Google-only ditolak, password salah ditolak, berhasil hanya bila akun manual aktif, audit tercatat, sesi lama tidak berlaku, login Google sesudah unlink ditolak, login manual tetap bisa.
- Test profil: user baru diarahkan onboarding, tombol lewati menuju Home, melewati tidak mengisi profileCompletedAt, simpan profil lengkap mengisi profileCompletedAt, akun lama/manajemen lengkap tidak terjebak.
- Test nama berubah mengisi nameChangedAt dan audit; username tidak dapat diubah dari profil.
- Visual 414x896 dan 1440x900 untuk Profil Metode Login, form buat akun manual, konfirmasi unlink, dan onboarding lewati.
- Gunakan DB uji terisolasi untuk test yang menulis data; pastikan data simulasi dan data keuangan DB lokal utama tidak berubah.
- Berhenti untuk Accept all Cak Holis.
