# Audit Visual + Alur Arunika per Role

Tanggal instruksi: 2026-12-29
Status: AUDIT SAJA. Jangan mengubah kode aplikasi, jangan commit, jangan push, jangan deploy.

## Tujuan

Membuktikan tampilan dan alur Arunika benar-benar bekerja pada viewport mobile 414px dan desktop 1440px untuk publik dan semua role, bukan hanya lolos typecheck/test/build.

## Batas aman

- Hanya database lokal dan akun test lokal.
- Jangan mencetak password, token, secret, nomor rekening penuh, atau data pribadi ke laporan/screenshot.
- Jangan mengubah data produksi. Bila alur membutuhkan mutasi, gunakan akun/data simulasi lokal dan catat sebelum-sesudah.
- Jangan menjalankan freeze/suspend/maintenance global kecuali untuk memeriksa modal konfirmasi lalu batalkan; jangan benar-benar mengaktifkan kontrol kritikal.
- Jangan Accept all atau mengubah file aplikasi. File yang boleh dibuat hanya laporan audit dan screenshot bukti di folder audit.
- Bila server lokal belum berjalan, jalankan detached di port yang bebas dan laporkan URL/port. Jangan meninggalkan proses foreground yang mengunci agent.

## Metode wajib

1. Periksa git status dan catat commit HEAD.
2. Jalankan aplikasi lokal dari kode terbaru.
3. Gunakan browser nyata/headless yang dapat mengatur viewport persis:
   - Mobile: 414 x 896
   - Desktop: 1440 x 900
4. Untuk setiap halaman/role, ambil screenshot penuh atau screenshot bagian atas + bagian yang bermasalah. Simpan di `docs/audit-visual-alur-2026-12-29/screenshots/` dengan nama jelas: role-halaman-viewport.png.
5. Periksa console error, network error, horizontal overflow, elemen tertutup bottom navigation/topbar, modal tidak bisa scroll, tombol tidak terjangkau, teks terpotong, angka/label bahasa kode, loading/empty/error state, dan target sentuh utama.
6. Uji alur dengan klik nyata sejauh aman di lokal. Bedakan: terlihat benar, alur benar-benar selesai, dan belum terverifikasi.
7. Tulis laporan `docs/audit-visual-alur-2026-12-29/LAPORAN.md`.

## Cakupan publik

- `/` landing utama
- `/r/[username]` landing referral akun test aktif
- `/login`
- `/register` termasuk referral terbawa
- `/ketentuan`
- Halaman tidak ditemukan dan error bila dapat dipicu aman
- Metadata/judul halaman dan pratinjau sharing sejauh dapat diperiksa lokal

## Cakupan Member

- Dashboard Overview
- Jaringan
- Dompet: saldo referral, siklus, terkunci, riwayat, pilihan sumber WD, preview fee
- Deposit: tagihan, kode unik, rekening/QRIS, upload bukti, status
- Profil: kota, WhatsApp, password, lock rekening
- eBook katalog, buku terkunci, starter, reader Pas Halaman/Lebar Penuh/zoom/fullscreen
- Help: buat tiket, lampiran, balasan, status
- Notifikasi dan toast motivasi
- Logout dan akses halaman terlarang

## Cakupan Konsultan

- Semua kemampuan Member yang relevan
- Saldo aktivasi, riwayat aktivasi
- WD aktivasi minimum Rp50.000 dan preview fee
- Pastikan tidak melihat Saldo Pengembang, rincian kode unik/fee developer, atau panel yang bukan haknya

## Cakupan Admin Member

- Panel korporat dan antrean deposit/WD
- Approve/reject dengan modal/alasan, tanpa mengubah data penting selain data test lokal
- Ruang chat admin: inbox, percakapan, catatan internal, template, konteks member
- Kelola eBook, starter, ranking
- Impersonate dan batas aksi sensitif
- Unlock rekening dan kontrol modul
- Pastikan tidak melihat rincian Saldo Pengembang yang khusus Developer

## Cakupan Perusahaan Utama

- Dashboard eksekutif, total member, pemasukan komponen perusahaan, WD diminta/terbayar/sisa, sebaran kota
- Pastikan tidak melihat kode unik, aktivasi konsultan, rincian persen/Saldo Pengembang, settings mentah, atau audit log lengkap
- Pastikan tidak dapat approve/reject atau mengubah kontrol bila bukan haknya

## Cakupan Developer

- Semua panel dan audit log
- Dompet: Saldo Pengembang gabungan, rincian pendapatan 20% fee WD terpisah, rincian kode unik terpisah, pending, sudah ditarik
- WD Saldo Pengembang: minimum Rp10.000, fee Rp0/0%, bersih sama nominal, rekening terkunci
- WD referral dan siklus tetap tersedia
- Panel korporat Metrik & Saldo Pengembang
- Kontrol kritikal: buka modal konfirmasi dan periksa dampak/alasan/BEKUKAN/banner, lalu batalkan tanpa mengaktifkan
- Kelola eBook, chat admin, impersonate, suspend per user hanya pada akun test bila aman

## Alur lintas role yang harus dibuktikan

1. Publik membuka landing referral -> register -> login -> dashboard.
2. Member membuat deposit -> Admin melihat antrean -> approve/reject data test -> status Member berubah dan notifikasi/toast sesuai.
3. Member mengajukan WD -> Admin melihat -> approve/reject data test -> saldo hold/refund/terbayar dan riwayat sesuai.
4. Konsultan melihat aktivasi dan mengajukan WD aktivasi.
5. Developer melihat rincian terpisah dan mengajukan WD Saldo Pengembang fee 0% pada data lokal.
6. Member membuat tiket Help -> Admin membalas/catatan internal -> Member hanya melihat balasan publik.
7. Member non-aktif melihat 2 eBook starter; member aktif membuka reader dan progres tersimpan.
8. Role yang tidak berhak membuka URL panel/API terkait dan ditolak dengan pesan Bahasa Indonesia.

Bila satu alur tidak dapat diselesaikan karena data test/kredensial/server, jangan mengarang. Catat titik berhenti, bukti screenshot/log, dan apa yang dibutuhkan.

## Format laporan

- Ringkasan eksekutif: lolos, temuan kritis, temuan mayor, minor.
- Tabel cakupan: role, halaman/alur, 414px, 1440px, status, screenshot.
- Temuan per severity: lokasi, langkah reproduksi, bukti, dampak user, rekomendasi perbaikan, file terkait bila diketahui.
- Console/network error yang ditemukan.
- Bagian yang belum terverifikasi dan alasannya.
- Rekomendasi fase perbaikan berurutan, tanpa mengerjakan perbaikan.
- Konfirmasi tidak ada kode aplikasi berubah, tidak commit/push/deploy, dan status server lokal setelah audit.
