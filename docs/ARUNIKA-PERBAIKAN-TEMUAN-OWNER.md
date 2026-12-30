# Perbaikan Temuan Owner & Kesenjangan Riwayat Transaksi — Arunika

- **Tanggal**: 30 Desember 2026
- **Sumber Temuan**: `docs/audit-temuan-owner-2026-12-30/LAPORAN.md`
- **Batasan**: Tidak mengubah logika bisnis FIFO maupun saldo; baseline migrasi `0001_baseline` disinkronkan dengan `prisma/schema.prisma`.

---

## 1. Perbaikan yang Diterapkan

1. **Perbaikan `RpNaN` Estimasi Biaya Batch Member Promosi & Formatter Rupiah Aman**
   - `src/app/corporate/promo/page.tsx`: Memperbaiki ketidakcocokan nama field `requestedEstimatedCost` menjadi `totalEstimatedCost` agar kartu **Estimasi Biaya Batch** menampilkan nominal Rupiah sebenarnya dan peringatan persetujuan kedua (`>= Rp2.000.000`) muncul dengan benar.
   - `src/lib/ui-labels.ts`: Menambahkan `formatRupiahSafe(value)` dengan penjagaan `Number.isFinite` (fallback aman `"Rp0"`) dan menerapkannya pada `corporate/promo/page.tsx`, `corporate/finance/page.tsx`, `corporate/page.tsx`, serta `corporate/chat/page.tsx`.

2. **Riwayat Deposit Member Lengkap & Lihat Bukti Aman Pemilik**
   - `src/app/api/member/dashboard/route.ts` & `src/app/api/deposits/route.ts`: Menambahkan `baseAmount`, `activationFee`, `externalId`, dan `proofViewUrl` (khusus pemilik & admin, tanpa membocorkan path filesystem server).
   - `src/components/dashboard/DepositTab.tsx`: Menambahkan kartu **Riwayat Deposit** lintas siklus (terbaru di atas) lengkap dengan tanggal, siklus, metode, rincian komponen (pokok, aktivasi, bank, kode unik), total, referensi gateway, alasan tolak, dan modal **Lihat Bukti**.

3. **Riwayat WD Lengkap & Bukti Transfer WD Manual**
   - `prisma/schema.prisma` & `prisma/migrations/0001_baseline/migration.sql`: Menambahkan kolom `transferProofUrl` dan `transferProofHash` pada tabel `Withdrawal` (sinkron 0 drift).
   - `src/app/api/withdrawals/[id]/review/route.ts` & `src/components/ConfirmDialog.tsx` & `src/app/corporate/page.tsx`: Mendukung unggah bukti transfer WD opsional (`multipart/form-data`, terkompresi `.webp` maks. 5 MB, hash SHA-256, tercatat di `AuditLog`, disimpan di `storage/wd-proofs/` yang ikut tercadangkan oleh `scripts/backup-arunika.mjs`).
   - `src/app/api/withdrawals/proof/[file]/route.ts`: Endpoint privat terautentikasi (`401`/`403`) yang hanya mengizinkan pemilik WD atau `ADMIN_MEMBER`/`DEVELOPER`.
   - `src/components/dashboard/WalletTab.tsx`: Menampilkan tanggal pengajuan/selesai, sumber, rekening tersamar, gross, fee admin, biaya bank, bersih, referensi gateway, alasan gagal/tolak, modal **Lihat Bukti Transfer**, serta tombol **Unduh CSV** riwayat transaksi pribadi.

4. **Kejelasan Label Panel Keuangan & Banner Konfigurasi Awal**
   - `src/app/corporate/finance/page.tsx`: Mengubah label `"Selisih Bersih Periode"` menjadi `"Arus Kas Bersih Periode"` dengan keterangan *"Arus masuk dikurangi WD bersih keluar (bukan laba/rugi & bukan saldo kas)"* serta menyelaraskan subtitel `Arus Masuk` per role.
   - `src/app/corporate/page.tsx`: Menambahkan banner pengingat konfigurasi awal bagi `ADMIN_MEMBER`/`DEVELOPER` bila rekening perusahaan atau Google Client ID belum diisi.
