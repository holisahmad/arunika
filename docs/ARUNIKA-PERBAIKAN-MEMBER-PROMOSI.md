# Perbaikan Temuan Audit Member Promosi Perusahaan

Dokumen ini mencatat perbaikan atas seluruh temuan pada [LAPORAN.md](file:///d:/project-code/www/arunika/docs/audit-member-promosi-2026-12-29/LAPORAN.md):

1. **Serialisasi Anggaran 10% Kas Bebas (`pg_advisory_xact_lock`)**:
   - `createPromoBatchLocked` (dipakai oleh `CREATE_BATCH` dan `CREATE_REACTIVATION_BATCH`) dan `approveSecondPromoBatch` kini mengunci transaksi PostgreSQL dengan `pg_advisory_xact_lock(928374651)` sebelum menghitung `activePromoUsed` dan membuat/mengubah status `PromoBatch`.
   - Batch yang belum selesai aktivasi (`activatedAt === null`) atau berstatus `PENDING_SECOND_APPROVAL` mengunci estimasi penuh (`totalEstimatedCost`) agar permintaan paralel tidak menembus batas 10%.
2. **Perbaikan Dead Guard Persetujuan Kedua (`approveSecondPromoBatch`)**:
   - Mengganti kondisi salah `batch.totalEstimatedCost > ctx.remainingBudget + batch.totalEstimatedCost` dengan `ctx.activePromoUsed > ctx.budgetLimit10Pct` di dalam lock transaksi.
3. **Keamanan Kegagalan Sebagian Batch & Retry Idempoten**:
   - `activatePromoBatchInternal` kini melanjutkan deposit `PENDING` yang sudah ada dan hanya membuat akun/deposit kekurangan hingga mencapai `batch.accountCount`.
   - Setiap kali satu deposit selesai `approveDepositAndPlaceSlot`, `syncBatchActualCost` langsung menyinkronkan `totalActualCost` dari aggregate deposit `APPROVED` milik batch, lalu `activatedAt` diisi setelah seluruh akun sukses.
   - Tersedia aksi `RETRY_ACTIVATION` (`retryPromoBatchActivation`) dan tombol **Lanjutkan Aktivasi** di UI bila `status === ACTIVE` dan `activatedAt === null`.
4. **Maker-Checker Reaktivasi `>= Rp2.000.000`**:
   - `CREATE_REACTIVATION_BATCH` kini memakai `createPromoBatchLocked` bersama `CREATE_BATCH`, sehingga reaktivasi bernilai `>= Rp2.000.000` otomatis berstatus `PENDING_SECOND_APPROVAL` dan wajib disetujui admin/pengembang lain.
5. **Batas Batch Maksimal 25 Akun & Peringatan Dominasi FIFO**:
   - Batas jumlah akun per batch ditetapkan maksimal `25` (`PROMO_MAX_ACCOUNTS_PER_BATCH = 25`) dengan pesan Bahasa Indonesia.
   - Halaman `/corporate/promo` menampilkan peringatan dominasi antrean FIFO apabila posisi promosi mengisi `>= 30%` slot Tahap 1 yang belum penuh.
