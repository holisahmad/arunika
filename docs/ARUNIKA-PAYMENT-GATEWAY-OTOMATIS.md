# Payment Gateway Otomatis Arunika

Tanggal: 2026-12-29
Perintah Cak Holis: akar tidak lancarnya sistem adalah konfirmasi deposit dan WD oleh admin. Siapkan environment otomatis payment gateway dan QRIS agar deposit/WD terkonfirmasi otomatis tanpa admin manual.

## Keputusan produk

Deposit mempunyai 3 pilihan:
1. Transfer manual — tetap ada, bukti transfer, admin konfirmasi.
2. QRIS otomatis — QR dinamis nominal persis, webhook gateway mengaktifkan deposit otomatis.
3. Virtual Account otomatis — VA bank pilihan, webhook gateway mengaktifkan deposit otomatis.

WD otomatis melalui payment gateway/disbursement ke rekening terkunci member. Admin tidak lagi approve manual untuk WD normal. Pengecualian keamanan tetap: freeze, suspend, rekening belum terkunci, masa tunggu rekening baru, saldo tidak cukup, gateway belum terkonfigurasi/saldo gateway kurang, disbursement gagal, dan maker-checker nominal besar yang sudah ada harus tetap dihormati sebelum uang dikirim gateway.

## Struktur biaya

Deposit:
- Pokok siklus: Rp500.000.
- Aktivasi: Rp50.000 ke Konsultan.
- Biaya bank: bawaan Rp5.000, dapat diatur admin/developer di pengaturan, masuk Saldo Pengembang.
- Kode unik: tetap ada untuk semua metode agar rekonsiliasi dan pendapatan kode unik Developer tetap jelas; untuk QRIS/VA nominal tagihan sudah persis termasuk kode unik.
- Total dibayar user = pokok + aktivasi + biaya bank + kode unik.

WD:
- Biaya admin: 10% dari gross, dapat mengikuti pengaturan persen yang sudah ada.
- Biaya bank: bawaan Rp5.000, dapat diatur admin/developer, masuk Saldo Pengembang.
- Bersih diterima user = gross - biaya admin 10% - biaya bank.
- Pembagian biaya admin: 20% bagian Developer masuk Saldo Pengembang, 80% perusahaan.
- WD Saldo Pengembang tetap fee admin 0%. Biaya bank untuk WD Saldo Pengembang tidak dikreditkan ulang ke Developer agar tidak berputar; tampilkan jujur bila gateway memotong biaya nyata, tetapi jangan membuat pendapatan bank ganda.

Pendapatan Developer yang dapat ditarik melalui Saldo Pengembang:
- Bonus referral dan bonus siklus tetap sumber masing-masing.
- 20% dari biaya admin WD 10%.
- Kode unik deposit.
- Biaya bank deposit dan WD.
Informasi dashboard Developer tetap terpisah per sumber: referral, siklus, 20% fee WD, kode unik, biaya bank. Saldo tersedia gabungan untuk WD.

## Provider dan environment

- Buat lapisan adapter payment gateway agar provider dapat diganti tanpa mengubah logika deposit/WD.
- Provider utama siap pakai: Xendit untuk QRIS, Virtual Account, dan disbursement/payout, karena satu provider mencakup money-in dan money-out.
- Environment wajib di `.env.example` dan panduan deploy, tanpa secret asli:
  - `PAYMENT_GATEWAY_PROVIDER=xendit`
  - `PAYMENT_GATEWAY_MODE=sandbox|production`
  - `XENDIT_SECRET_KEY=`
  - `XENDIT_WEBHOOK_TOKEN=`
  - `XENDIT_QRIS_ENABLED=true`
  - `XENDIT_VA_BANKS=BCA,BNI,BRI,MANDIRI,PERMATA`
  - `XENDIT_DISBURSEMENT_ENABLED=true`
  - `NEXT_PUBLIC_APP_URL=https://domain-anda`
- Bila kunci belum diisi, metode otomatis tampil belum aktif dengan pesan jujur; transfer manual tetap jalan. Jangan pura-pura otomatis.
- Mode sandbox/mock lokal untuk uji E2E tanpa uang nyata: buat tagihan QRIS/VA simulasi, webhook simulasi bertanda tangan/token uji, disbursement simulasi sukses/gagal. Mock hanya aktif di non-production atau flag eksplisit.
- Secret hanya dari environment server, tidak pernah ke client, log, audit, atau Git.

## Alur deposit otomatis

1. User memilih metode: Manual, QRIS Otomatis, atau VA Otomatis dan bank VA.
2. Server membuat tagihan deposit pending dengan rincian pokok, aktivasi, biaya bank, kode unik, total, metode, provider, external ID unik, waktu kedaluwarsa.
3. QRIS menampilkan QR dinamis dan hitung mundur; VA menampilkan nomor VA, bank, nominal persis, dan instruksi.
4. Status pembayaran diperiksa ringan saat halaman terlihat dan/atau tombol Cek Status; jangan polling agresif.
5. Webhook gateway adalah sumber kebenaran: verifikasi token/signature, cocokkan external ID, nominal, mata uang, status paid, dan idempotency.
6. Webhook paid yang valid menjalankan aktivasi deposit yang sama persis dengan approve manual: slot FIFO, bonus referral, aktivasi konsultan, kode unik ke Developer, biaya bank ke Developer, ledger lengkap, audit log, notifikasi.
7. Webhook dobel, nominal salah, token salah, tagihan kedaluwarsa, atau deposit sudah aktif tidak boleh membuat slot/bonus/saldo dobel.
8. Rekonsiliasi: endpoint/aksi admin untuk cek status tagihan pending ke gateway bila webhook tertunda; hasil paid tetap lewat jalur aktivasi idempoten yang sama.
9. Admin tetap dapat melihat antrean manual dan transaksi otomatis di Panel Korporat/Panel Keuangan dengan label metode dan status gateway.

## Alur WD otomatis

1. User memilih sumber saldo dan nominal; UI menampilkan gross, biaya admin 10%, biaya bank, bersih diterima, rekening tujuan tersamar.
2. Server memvalidasi saldo, rekening terkunci, freeze/suspend, masa tunggu, minimum, syarat siklus, dan maker-checker nominal besar.
3. Saldo di-hold atomik saat pengajuan agar tidak dobel.
4. Bila tidak perlu maker-checker dan gateway aktif, server langsung membuat disbursement ke rekening terkunci.
5. Bila maker-checker diperlukan, disbursement baru dibuat sesudah persetujuan kedua; sebelum itu status menunggu pemeriksaan.
6. Webhook disbursement sukses menyelesaikan WD: fee admin dibagi perusahaan/Developer, biaya bank masuk Developer, ledger dan audit lengkap.
7. Disbursement gagal/refund mengembalikan hold utuh dan memberi alasan Bahasa Indonesia; user dapat mengajukan ulang.
8. Webhook dobel dan status tidak dikenal tidak boleh menggandakan fee, biaya bank, atau refund.
9. Bila gateway belum aktif, WD tidak boleh hilang: status menunggu gateway/admin dengan pesan jujur dan jalur manual admin tetap tersedia sebagai cadangan.
10. Panel Keuangan menampilkan status gateway, external ID tersamar secukupnya, biaya bank, fee admin, bersih, dan rekonsiliasi.

## Data dan ledger

- Tambahkan field yang perlu pada Deposit dan Withdrawal: metode, provider, external ID unik, status gateway, nominal rincian biaya bank, waktu kedaluwarsa, waktu paid/completed, payload ringkas aman tanpa secret.
- Tambahkan bucket ledger biaya bank Developer dan agregasi dashboard/Panel Korporat dari ledger yang sama agar tidak selisih lagi.
- Pengaturan admin/developer: biaya bank deposit, biaya bank WD, aktif/nonaktif QRIS, VA, disbursement, bank VA yang ditawarkan. Perubahan pengaturan hanya berlaku tagihan/WD baru, tidak mengubah transaksi pending lama.
- Migrasi/baseline dan backfill aman untuk data lama: biaya bank lama 0, metode lama manual.

## Keamanan dan anti-fraud

- Verifikasi webhook token/signature constant-time.
- Idempotency key external ID unik dan transaksi database atomik.
- Cocokkan nominal persis; jangan percaya nominal dari client.
- Rate limit buat tagihan, cek status, webhook, dan WD.
- Jangan tampilkan secret, nomor rekening penuh, atau payload gateway mentah ke user.
- Audit log untuk buat tagihan, webhook paid/gagal, disbursement dibuat/sukses/gagal/refund, perubahan pengaturan biaya bank.
- Freeze deposit/WD dan maintenance tetap menghentikan metode otomatis sesuai kontrol kritikal.

## UI bahasa user

- Deposit: tiga kartu pilihan jelas Manual, QRIS Otomatis, VA Otomatis; rincian biaya sebelum bayar; status menunggu pembayaran, terbayar, kedaluwarsa, gagal.
- Dompet/WD: rincian gross, biaya admin, biaya bank, bersih diterima; status diproses gateway, berhasil, gagal dan saldo dikembalikan, menunggu pemeriksaan nominal besar.
- Dashboard Developer: pendapatan biaya bank terpisah dari kode unik dan 20% fee WD; Saldo Pengembang gabungan.
- Panel Korporat/Keuangan: metode, status gateway, biaya bank, rekonsiliasi seimbang.
- Semua label Bahasa Indonesia informatif, bukan bahasa kode.

## Verifikasi wajib

- Unit/integration test: hitung total deposit, hitung bersih WD, biaya bank masuk Developer, pembagian fee admin, idempotency webhook, nominal salah ditolak, token salah ditolak, disbursement gagal refund, maker-checker tetap jalan, freeze menghentikan otomatis, gateway belum terkonfigurasi jujur.
- E2E database terisolasi mode sandbox/mock: register -> QRIS paid webhook -> aktif FIFO -> bonus/aktivasi/kode unik/biaya bank benar; VA paid webhook; manual tetap jalan; WD otomatis sukses; WD gagal refund; WD besar maker-checker lalu disbursement.
- Rekonsiliasi ledger selisih Rp0.
- Typecheck, seluruh test, build.
- Visual Chrome 414x896 dan 1440x900: Deposit tiga metode, QRIS, VA, Dompet/WD, Dashboard Developer, Panel Korporat/Keuangan, pengaturan biaya bank.
- Dokumentasi environment dan langkah aktivasi Xendit sandbox/production, webhook URL, dan ceklis go-live gateway di panduan deploy.
- Jangan commit, push, atau deploy. Jangan mengubah data keuangan utama selain skema lokal yang diperlukan dan backfill aman yang dijelaskan.
