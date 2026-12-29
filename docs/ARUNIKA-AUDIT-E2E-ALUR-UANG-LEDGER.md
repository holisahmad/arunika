# Audit E2E Alur Uang + Rekonsiliasi Ledger Arunika

Tanggal: 2026-12-29
Status: AUDIT SAJA. Jangan mengubah kode aplikasi, jangan commit, jangan push, jangan deploy.

## Tujuan

Membuktikan alur uang Arunika benar ujung ke ujung di database lokal: deposit disetujui masuk FIFO, bonus dan pembagian dana benar, WD semua sumber benar saat diajukan/disetujui/ditolak, dan ledger dapat direkonsiliasi tanpa selisih.

## Batas aman

- Hanya database lokal. Jangan sentuh produksi.
- Utamakan database uji terpisah/clone lokal agar antrean simulasi tidak tercemar. Bila tidak feasible, gunakan akun test khusus audit, catat jumlah/saldo sebelum-sesudah, lalu bersihkan data audit dan buktikan hitungan kembali seperti semula.
- Jangan mencetak password, token, secret, nomor rekening penuh, atau data pribadi ke laporan.
- Jangan aktifkan freeze/suspend/maintenance global. Uji penolakan freeze/suspend hanya pada akun test atau lewat unit/API terisolasi bila aman.
- File yang boleh dibuat hanya laporan, skrip audit, dan bukti di `docs/audit-e2e-alur-uang-2026-12-29/`.
- Bila menemukan bug, jangan perbaiki dulu. Catat reproduksi, bukti, dampak, dan rekomendasi.

## Skenario wajib

### 1. Register referral + deposit approve

- Buat pengajak aktif dan member baru lewat referral.
- Member membuat tagihan deposit: komponen Rp500.000 + aktivasi Rp50.000 + kode unik, total benar, kode unik stabil dan tidak bentrok.
- Upload bukti, status pending.
- Admin approve satu kali. Buktikan:
  - status member aktif Tahap 1;
  - tepat satu slot FIFO/parent terisi, queueSeq benar, tidak dobel;
  - bonus referral pengajak Rp100.000 masuk saldo referral dan ledger;
  - aktivasi konsultan Rp50.000 masuk saldo/riwayat konsultan;
  - kode unik masuk Saldo Pengembang dan rincian kode unik;
  - komponen perusahaan Rp500.000 tercatat sesuai hak Perusahaan;
  - notifikasi/toast/status member dan admin konsisten.
- Coba approve ulang deposit yang sama dan klik/API dobel bersamaan: tidak boleh ada slot, bonus, aktivasi, atau kode unik dobel.

### 2. Deposit reject

- Member test lain membuat deposit lalu Admin reject dengan alasan.
- Buktikan tidak ada slot FIFO, bonus, aktivasi, kode unik, atau saldo berubah; member melihat alasan dan dapat membuat tagihan baru sesuai aturan.

### 3. Tahap dan saldo terkunci

- Dengan data simulasi/uji terisolasi, buktikan penyelesaian Tahap 1 menghasilkan Rp1.000.000 siap WD + Rp1.000.000 terkunci Tahap 2 dan syarat referral ditegakkan.
- Bila feasible tanpa mencemari data, buktikan Tahap 2 dan Tahap 3/auto-reset. Bila tidak feasible di E2E, bedakan bukti unit test dari yang belum terverifikasi E2E.

### 4. WD Member referral dan siklus

- Rekening belum terkunci: WD ditolak.
- Setelah rekening test terkunci: ajukan WD referral dan WD siklus.
- Buktikan hold saldo saat pending, fee 10%, bersih, riwayat, dan ledger.
- Admin reject satu WD: saldo kembali utuh, tidak ada fee/ledger ganda.
- Admin approve satu WD: saldo berkurang tepat, totalWithdrawn benar, pembagian fee perusahaan/developer benar dan bagian developer masuk Saldo Pengembang + rincian 20% fee WD.
- Coba approve/reject ulang dan pengajuan melebihi saldo/klik dobel: tidak boleh dobel atau saldo negatif.

### 5. WD Konsultan

- Ajukan WD aktivasi di bawah Rp50.000: ditolak.
- Ajukan nominal valid, buktikan hold, fee 10%, reject refund, dan approve mengurangi saldo aktivasi dengan ledger benar.

### 6. WD Saldo Pengembang

- Developer dengan rekening test terkunci mengajukan WD Saldo Pengembang minimum Rp10.000.
- Buktikan fee Rp0/0%, bersih sama nominal, hold saat pending, reject refund utuh, approve mengurangi Saldo Pengembang dan totalWithdrawn benar.
- Rincian pendapatan kode unik dan 20% fee WD tetap terpisah dan tidak ikut berkurang sebagai pendapatan historis.
- Role lain tidak dapat mengajukan/melihat sumber ini lewat UI maupun API.

### 7. Chat lintas role

- Member membuat tiket, Admin membalas publik dan menulis catatan internal.
- Member membuka tiket dengan ticketId yang benar: hanya balasan publik terlihat, catatan internal tidak bocor lewat UI/API/notifikasi/lampiran.

### 8. Rekonsiliasi ledger

Untuk setiap akun test dan akun penerima dana, buat tabel sebelum/sesudah:

- saldo referral, siklus siap WD, terkunci, konsultan, Saldo Pengembang;
- pending WD, totalWithdrawn;
- jumlah ledger per bucket/jenis;
- deposit disetujui, bonus referral, aktivasi, kode unik, fee WD perusahaan/developer, hold, refund, WD terbayar.

Buktikan persamaan rekonsiliasi yang relevan dan laporkan selisih apa pun, termasuk ledger lama/backfill Saldo Pengembang. Periksa tidak ada saldo negatif, mutasi yatim, atau mutasi dobel.

### 9. Konkurensi dan idempotensi

Sejauh aman di lokal, uji permintaan bersamaan:

- approve deposit yang sama;
- approve/reject WD yang sama;
- dua WD yang bersama-sama melebihi saldo;
- dua deposit memperebutkan slot FIFO terakhir bila data uji memungkinkan.

Catat hasil nyata. Jangan mengklaim aman hanya dari membaca kode.

## Laporan

Tulis `docs/audit-e2e-alur-uang-2026-12-29/LAPORAN.md` berisi:

- ringkasan lolos/gagal per skenario;
- tabel nominal sebelum/sesudah dan rekonsiliasi;
- temuan kritis/mayor/minor dengan reproduksi dan bukti;
- console/network/API error;
- bagian belum terverifikasi dan alasannya;
- rekomendasi perbaikan berurutan;
- konfirmasi data audit dibersihkan/database uji terpisah, tidak ada kode aplikasi berubah, tidak commit/push/deploy, dan status server lokal.
