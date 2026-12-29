# Fase Panel Keuangan Arunika

Tanggal: 2026-12-29

## Tujuan

Tim keuangan perusahaan dapat mengelola arus keuangan dengan mudah, cepat, dan aman: tahu uang masuk, uang keluar, antrean yang harus diproses, transaksi yang menua, pengecualian, dan apakah ledger seimbang.

## Cara kerja

1. Audit dulu panel korporat, review deposit/WD, ledger, Saldo Pengembang, role, dan halaman terdampak.
2. Implementasikan panel keuangan dalam fase ini sampai tuntas.
3. Jangan ubah nominal/logika FIFO, saldo, deposit, WD, fee, hak eBook, atau kewenangan approve yang sudah disetujui.
4. Server ringan, request minimal, query agregat/pagination, mobile-first, Bahasa Indonesia informatif, target sentuh minimal 44px.
5. Jangan commit/push/deploy sebelum Cak Holis memilih.

## Role dan kerahasiaan

- `COMPANY_MAIN`: ringkasan keuangan perusahaan hanya komponen yang memang boleh dilihat, terutama pemasukan komponen Rp500.000, permintaan/terbayar/sisa bersih WD, antrean dan arus kas perusahaan. Tidak melihat dana kode unik, aktivasi konsultan, detail persen/saldo developer.
- `ADMIN_MEMBER`: visibilitas perusahaan plus antrean operasional deposit/WD dan tindakan approve/reject yang sudah ada. Tidak membuka detail developer yang tidak perlu.
- `DEVELOPER`: seluruh ringkasan termasuk aktivasi, kode unik, bagian fee, Saldo Pengembang, dan rekonsiliasi penuh.
- `CONSULTANT` dan `MEMBER`: tidak masuk panel keuangan perusahaan.
- Semua pemisahan wajib ditegakkan server, bukan hanya disembunyikan UI. Payload role rendah tidak boleh memuat field sensitif.

## Ruang lingkup

- Halaman atau tab **Keuangan** yang mudah ditemukan dari panel korporat dan navigasi yang relevan.
- Ringkasan periode hari ini, 7 hari, 30 hari, dan rentang tanggal bila ringan:
  - Deposit masuk/pending/ditolak.
  - WD diminta/disetujui/ditolak/terbayar bersih.
  - Fee WD dan pembagiannya sesuai hak role.
  - Arus masuk, arus keluar, selisih periode.
  - Saldo kewajiban/pending yang belum selesai.
- Antrean deposit dan WD berdasarkan umur terlama lebih dulu, dengan prioritas jelas:
  - Menunggu kurang dari 1 jam, 1-6 jam, 6-24 jam, lebih dari 24 jam.
  - Nominal besar ditandai untuk pemeriksaan ekstra tanpa mengubah kewenangan approve.
  - Pencarian nama/username/kota, filter status/jenis/sumber, urutan terbaru-terlama.
  - Detail cukup untuk keputusan: member, kota, nominal, fee, bersih, tujuan tersamar, bukti deposit, umur antrean, riwayat singkat.
  - Tindakan approve/reject tetap memakai alur aman yang sudah ada, konfirmasi dampak, alasan tolak, anti klik dobel, toast informatif.
- Rekonsiliasi harian/periode:
  - Deposit approved terhadap komponen perusahaan, aktivasi, kode unik sesuai hak role.
  - WD approved terhadap nominal, fee, bersih, pembagian perusahaan/developer sesuai hak role.
  - Ledger terhadap saldo member/konsultan/developer/perusahaan sesuai hak role.
  - Tampilkan status Seimbang atau Selisih dengan nominal dan daftar pengecualian yang dapat ditindaklanjuti.
  - Jangan mengarang selisih; hitung dari data nyata.
- Pengecualian:
  - Pending menua lebih dari 24 jam.
  - Deposit/WD nominal tidak biasa.
  - Ledger tanpa pasangan atau saldo negatif bila terdeteksi.
  - Rekening tujuan berubah/masa tunggu aktif bila data tersedia.
  - Setiap pengecualian mempunyai penjelasan dan langkah berikutnya.
- Ekspor CSV sesuai filter/periode dan hak role, tanpa nomor rekening/WA penuh, tanpa secret. Nama file jelas bertanggal.
- Grafik arus masuk-keluar ringan tanpa library berat bila tidak perlu; angka tetap terbaca tanpa grafik.
- Keadaan kosong, loading, gagal muat/retry, pagination, dan refresh ringan.
- Tidak ada bahasa kode/enum, tidak overflow mobile/desktop.

## Bukan ruang lingkup fase ini

- Integrasi bank/payment gateway otomatis.
- Mengubah ambang maker-checker atau kewenangan approve tanpa keputusan Cak Holis; cukup tandai nominal besar untuk pemeriksaan ekstra.
- Bagikan pratinjau eBook.
- Upgrade major dependency.
- Deploy.
- Memproses deposit/WD nyata di database utama.

## Verifikasi

- Typecheck, seluruh test, dan build lolos; tambah test agregasi periode, umur antrean, ekspor CSV, rekonsiliasi, dan isolasi payload role.
- Uji nyata database terisolasi untuk Perusahaan Utama, Admin Member, Developer, Konsultan, Member, dan guest.
- Buktikan angka ringkasan dan rekonsiliasi cocok dengan transaksi uji, termasuk deposit/WD pending, approved, rejected, fee, kode unik, aktivasi, dan Saldo Pengembang sesuai hak role.
- Visual 414x896 dan 1440x900 untuk ringkasan, antrean, rekonsiliasi, pengecualian, dan ekspor. Periksa overflow, target sentuh, bahasa kode, sidebar/bottom nav.
- Laporkan temuan audit, implementasi, file berubah, hasil test/build/visual, dan belum terverifikasi.
