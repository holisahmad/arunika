# Perbaikan Temuan Audit E2E Tahap dan Race FIFO Arunika

Tanggal: 2026-12-29

Baca laporan `docs/audit-e2e-tahap-race-fifo-2026-12-29/LAPORAN.md` sebelum mengubah kode.

## Temuan 1 — Kritis: deadlock WD Tahap 3 sesudah auto-reset

Perbaiki akar masalahnya, bukan hanya gejalanya:

- Bila member menyelesaikan Tahap 3 dan auto-reset sebelum genap 5 referral Tahap 3, referral Tahap 1 baru yang disetujui sesudah reset harus tetap dapat memenuhi syarat WD bonus Tahap 3 siklus sebelumnya.
- Terapkan secara atomik dan idempoten. Referral yang sama tidak boleh dihitung dua kali, approve ulang tidak boleh menambah hitungan, dan referral sesudah syarat genap tidak boleh mengacaukan hitungan siklus baru.
- Periksa juga kondisi member sudah deposit reaktivasi siklus baru sebelum syarat referral Tahap 3 lama genap. Syarat lama tetap harus dapat dipenuhi tanpa mengunci WD selamanya, dan hitungan referral siklus baru harus tetap benar sesuai aturan tahap.
- Jangan melemahkan syarat minimal 5 referral. Sebelum genap WD tetap ditolak dengan pesan Bahasa Indonesia yang informatif; sesudah genap WD dapat diajukan dan disetujui.
- Periksa dashboard/dompet agar status syarat WD yang ditampilkan selaras dengan server.
- Tambahkan test regresi untuk skenario audit: Tahap 3 selesai dengan 4 referral, auto-reset, referral kelima sesudah reset, lalu WD berhasil diajukan dan disetujui dengan fee/pembagian benar.

## Temuan 2 — Mayor: rekonsiliasi Panel Keuangan Selisih palsu

- Seragamkan perhitungan rekonsiliasi `/api/corporate/finance` agar semua mutasi ledger yang benar-benar masuk ke saldo wallet ikut dihitung, termasuk bucket kode unik dan fee developer yang masuk Saldo Pengembang.
- Transaksi normal harus menghasilkan status **Seimbang** dengan selisih Rp0.
- Jangan menyembunyikan selisih nyata. Bila ada mutasi ledger/wallet yang benar-benar tidak cocok, status tetap **Selisih**.
- Pertahankan isolasi role: Perusahaan Utama tetap tidak melihat kode unik, aktivasi, atau detail developer.
- Tambahkan test regresi rekonsiliasi dengan deposit berkode unik dan WD berfee developer.

## Verifikasi wajib

1. Jalankan ulang skenario audit E2E di database dan server terisolasi, termasuk WD Tahap 3 yang diajukan dan disetujui sesudah referral kelima pasca-reset.
2. Buktikan fee WD, nominal bersih, pembagian perusahaan/developer, saldo akhir, dan ledger benar.
3. Buktikan rekonsiliasi Panel Keuangan **Seimbang** selisih Rp0 sesudah deposit berkode unik dan WD berfee.
4. Jalankan typecheck, seluruh test, dan build.
5. Periksa halaman terdampak: Dompet member, dashboard, dan Panel Keuangan pada 414×896 serta 1440×900 tanpa overflow dan tanpa bahasa kode mentah.
6. Bersihkan database/server uji.
7. Jangan commit, push, atau deploy. Jangan mengubah pending changes upgrade di luar file yang memang perlu disentuh untuk perbaikan ini; bila file yang sama harus disentuh, jelaskan.

## Laporan wajib

- Akar masalah dan perubahan per file.
- Bukti skenario sebelum/sesudah, termasuk WD Tahap 3 disetujui.
- Hasil typecheck, test, build, visual, dan rekonsiliasi.
- Hal yang belum terverifikasi.
