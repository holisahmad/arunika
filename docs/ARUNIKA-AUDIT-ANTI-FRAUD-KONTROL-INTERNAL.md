# Audit Anti-Fraud dan Kontrol Internal Arunika

Tanggal: 2026-12-29

## Tujuan

Menilai celah kecurangan member, penyalahgunaan admin, dan kelemahan kontrol internal pada sistem uang Arunika sebelum menerima uang nyata. Fokus pada multi-akun, referral diri sendiri, bukti transfer palsu/berulang, deposit/WD, lock rekening, reset password, Mode Bantuan, panel keuangan, dan audit log.

## Batas aman

1. Ini audit. Jangan mengubah kode aplikasi, pending changes, database utama, commit, push, atau deploy.
2. Gunakan database dan server terisolasi untuk simulasi fraud, lalu bersihkan.
3. Jangan mencetak password, token, secret, nomor rekening penuh, atau WA penuh.
4. Jangan membuat akun produksi atau menghubungi layanan eksternal.
5. Bila menemukan celah, jangan langsung memperbaiki; laporkan skenario, bukti, dampak uang, tingkat risiko, dan rekomendasi agar Cak Holis memilih.
6. Simpan laporan dan evidence di `docs/audit-anti-fraud-kontrol-internal-2026-12-29/` bila perlu, tanpa secret.

## Skenario yang diaudit

### Member dan referral

- Satu orang membuat banyak akun dengan email/WA/username berbeda untuk mengisi slot FIFO sendiri, mengambil bonus referral, atau mempercepat tahap.
- Referral diri sendiri langsung dan tidak langsung, lingkaran referral, dan referral dari akun suspend/non-aktif.
- Deposit dari rekening berbeda, bukti transfer sama dipakai ulang, nominal/kode unik dimanipulasi, bukti gambar diedit, dan deposit diajukan berulang.
- WD ke rekening orang lain, ganti rekening sesudah lock, unlock rekening dengan bukti lemah, dan masa tunggu WD rekening baru.
- Register Google dan manual dengan identitas sama, WA sama, email sama, atau username mirip untuk meniru pengajak/admin.

### Admin dan kontrol internal

- Admin approve deposit/WD sendiri, approve nominal besar tanpa pemeriksa kedua, reject tanpa alasan, dan mengubah pengaturan pembayaran/fee/freeze.
- Reset password bantuan disalahgunakan untuk mengambil alih akun member.
- Mode Bantuan dipakai untuk melihat data sensitif atau melakukan tindakan seolah member.
- Unlock rekening, suspend, freeze, dan perubahan role/pengaturan: siapa boleh, alasan wajib, audit log, dan notifikasi.
- Perusahaan Utama, Admin Member, Konsultan, Developer, dan Member: pemisahan data uang dan kewenangan.
- Audit log: kelengkapan aktor, target, alasan, waktu, nilai sebelum/sesudah, dan ketahanan terhadap penghapusan/penyembunyian.

### Sistem dan deteksi

- Rate limit register/login/reset/deposit/WD/chat/pratinjau dan ketahanan terhadap spam/bot.
- Idempotensi approve/reject deposit dan WD, race FIFO, saldo negatif, bonus dobel, dan rekonsiliasi ledger.
- Sinyal deteksi ringan yang realistis: WA/email/rekening sama, bukti transfer hash sama, pola deposit cepat, referral melingkar, WD besar, perubahan rekening, reset password berulang.
- Rekomendasi kontrol yang ringan untuk server dan mudah dijalankan admin, tanpa pelacakan invasif.

## Laporan wajib

- Peta risiko fraud dan kontrol internal saat ini.
- Temuan kritis/mayor/minor dengan skenario, bukti uji terisolasi, dampak uang, dan rekomendasi.
- Rekomendasi berurutan: wajib sebelum go-live, sebaiknya sebelum uang besar, dan menyusul.
- Usulan SOP admin harian untuk approve deposit/WD, reset password, unlock rekening, dan nominal besar.
- Hal yang belum terverifikasi.
- Konfirmasi tidak ada kode aplikasi, pending changes, database utama, commit, push, atau deploy yang diubah.
