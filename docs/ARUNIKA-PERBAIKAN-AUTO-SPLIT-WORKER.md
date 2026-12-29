# Perbaikan Temuan Audit Auto-Split & Worker Ringan Member Promosi

Dokumen ini mencatat perbaikan atas seluruh temuan pada [LAPORAN.md](file:///d:/project-code/www/arunika/docs/audit-auto-split-worker-2026-12-29/LAPORAN.md):

1. **Worker Tidak Bergantung pada `setTimeout` Semata (Aman di Serverless & Node Persisten)**:
   - `createPromoBatchLocked` (program tanpa persetujuan kedua) dan `approveSecondPromoBatch` memproses **maksimal 1 sub-batch langsung** di dalam request (`processPromoWorkerQueue({ maxSubBatches: 1 })`) lalu melanjutkan sisanya via `kickPromoWorkerAsync()`.
   - `GET /api/corporate/promo` (termasuk saat polling aktif `?summaryOnly=1`) turut memanggil `processPromoWorkerQueue({ maxSubBatches: 1 })` secara non-duplikatif jika masih terdapat job `QUEUED`/`RUNNING`, sehingga antrean tetap maju di environment serverless maupun server persisten.
2. **Lease / Heartbeat & Auto-Takeover `RUNNING` Basi (`workerHeartbeatAt`)**:
   - Menambahkan kolom `workerHeartbeatAt` pada `PromoBatch` ([schema.prisma](file:///d:/project-code/www/arunika/prisma/schema.prisma) & [migration.sql](file:///d:/project-code/www/arunika/prisma/migrations/0001_baseline/migration.sql)).
   - Setiap deposit yang selesai diaktivasi memperbarui `workerHeartbeatAt`.
   - `recoverStaleRunningBatches` (`PROMO_WORKER_STALE_MS = 180_000` ms / 3 menit) otomatis mengembalikan sub-batch `RUNNING` basi ke `QUEUED` saat lock worker bebas, dan `cancelPromoProgram` kini dapat membatalkan sub-batch `RUNNING` yang sudah basi.
3. **Polling Ringan `?summaryOnly=1`**:
   - Saat ada pekerjaan `QUEUED`/`RUNNING`, `/corporate/promo` melakukan polling ke `/api/corporate/promo?summaryOnly=1` tanpa memuat daftar akun lengkap, hitungan `fifoDominance`, atau query saldo wallet per akun.
4. **Visibilitas `ADMIN_MEMBER` Read-Only**:
   - `ADMIN_MEMBER` kini dapat melihat daftar riwayat dan progres sub-batch (`batches`) pada `/corporate/promo` secara **hanya baca** tanpa metrik anggaran Developer (`budgetContext: null`), tanpa saldo siap WD, dan tanpa tombol buat/reaktivasi/retry/cancel/WD.
