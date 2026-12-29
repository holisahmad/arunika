# Implementasi Bantuan Admin Arunika

Tanggal: 2026-12-29
Rancangan dasar: `docs/ARUNIKA-BANTUAN-ADMIN-RESET-PASSWORD.md`

## Tujuan

Member yang logout/lupa password dapat dibantu admin lewat WhatsApp atau melalui leader/pengajak. Admin men-generate password sementara, member login, lalu wajib mengganti password sendiri. Sekalian sempurnakan Mode Bantuan dan unlock rekening agar mudah bagi admin tetapi tetap aman.

## Batas

- Jangan deploy, jangan commit, jangan push sebelum Cak Holis memilih Accept all/commit.
- Jangan ubah nominal/logika FIFO, saldo, deposit, WD, eBook, atau role bisnis.
- Bahasa UI/toast/error Bahasa Indonesia informatif, bukan bahasa kode.
- Server ringan, request minimal, mobile-first, target sentuh minimal 44px.
- Jangan catat/cetak password sementara di log, audit, toast, atau laporan.

## 1. Reset password bantuan admin

Ikuti rancangan dasar secara penuh:

- Aksi **Bantu Reset Password** di direktori member panel korporat.
- Hanya `ADMIN_MEMBER` dan `DEVELOPER`; leader/pengajak hanya meneruskan permintaan, tidak men-generate.
- Admin tidak dapat reset akun korporat; Developer tidak reset dirinya sendiri lewat menu ini; akun suspend tetap tidak dapat login.
- Modal memuat identitas member, WA tersamar, pengajak/leader, status siklus, sumber permintaan (WA admin/melalui leader/tatap muka), checklist verifikasi identitas, alasan wajib, dan peringatan dampak.
- Password sementara dibuat server dengan generator kriptografis, mudah diketik, hanya hash disimpan, hanya tampil sekali, berlaku 24 jam, generate ulang membatalkan yang lama.
- Password lama dan sesi lama dicabut.
- Rate limit per admin dan per member.
- Audit log lengkap tanpa password.
- Hasil generate menyediakan salin dan tombol Kirim via WhatsApp ke nomor terdaftar dengan template Bahasa Indonesia: username, password sementara, batas 24 jam, wajib ganti setelah login, peringatan jangan membagikan password.
- Setelah login dengan password sementara, member dipaksa ke halaman Buat Password Baru dan tidak dapat mengakses dashboard/dompet/WD/eBook/chat/profil lain sebelum berhasil mengganti.
- Password baru berbeda dari sementara dan memenuhi kebijakan password.
- Bila kedaluwarsa, login ditolak dengan pesan informatif untuk meminta bantuan admin/leader lagi.

Desain data boleh memakai field/kolom minimal yang aman, misalnya status wajib ganti dan waktu kedaluwarsa password sementara. Migrasi lokal harus aman dan terdokumentasi untuk deploy. Jangan membuat tabel/queue berat bila field sederhana cukup.

## 2. Mode Bantuan

- Ubah label user-facing Impersonate menjadi **Mode Bantuan** dengan penjelasan Bahasa Indonesia. Label teknis internal boleh tetap.
- Saat memulai Mode Bantuan, admin mengisi alasan/tiket bantuan. Banner jelas selama mode aktif, ada tombol keluar.
- Read-only secara bawaan untuk melihat yang dilihat member dan memeriksa kendala.
- Tetap blokir ganti password, ubah WA/profil sensitif, lock/unlock rekening, WD/deposit, kirim chat sebagai member, dan kontrol admin.
- Audit log mencatat admin, member, alasan, mulai/selesai bila feasible tanpa request berat.

## 3. Unlock rekening berbukti

- Perkuat UI unlock yang sudah ada menjadi alur checklist bukti: permintaan member/tiket, verifikasi WA, bukti rekening lama/baru atas nama sama, alasan wajib, dan peringatan dampak.
- Admin hanya membuka lock; member sendiri memasukkan rekening baru.
- Catat audit dan kirim notifikasi/toast informatif sesuai jalur yang ada.
- Tambahkan perlindungan masa tunggu WD ke rekening baru 24 jam setelah lock dibuka/rekening baru dikunci, kecuali Developer membatalkan masa tunggu dengan alasan darurat teraudit. Pastikan aturan ini tidak mengunci member lama yang rekeningnya tidak berubah.
- Jelaskan masa tunggu di UI Dompet/Profil dengan bahasa user dan waktu berakhirnya.

## 4. Verifikasi

- Typecheck, seluruh test, dan build lolos. Tambahkan test untuk reset password, kedaluwarsa, wajib ganti, role guard, sesi lama, Mode Bantuan, dan masa tunggu unlock.
- Uji nyata lokal: member logout login password sementara, dipaksa ganti, lalu masuk dashboard; password lama/sementara kedaluwarsa ditolak; role lain ditolak; audit tanpa password.
- Visual 414px dan 1440px untuk modal reset, halaman buat password baru, banner Mode Bantuan, dan unlock rekening. Periksa tidak ada overflow, bahasa kode, atau target sentuh kecil.
- Laporkan file berubah, skema/migrasi lokal, hasil test/build/visual, dan bagian belum terverifikasi.
