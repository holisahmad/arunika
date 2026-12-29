# Auto-Split & Worker Ringan Member Promosi — Arunika

## 1. Arsitektur Auto-Split (`> 25` Akun)
- Developer dapat meminta hingga **200 akun** dalam satu program promosi baru maupun reaktivasi (`PROMO_MAX_PROGRAM_ACCOUNTS = 200`).
- Sebelum antrean dibuat, `createPromoBatchLocked` mengunci transaksi PostgreSQL (`pg_advisory_xact_lock(928374651)`) untuk mengecek batas kumulatif **10% kas bebas** terhadap total estimasi program dan mereservasi anggaran secara atomik.
- Total program otomatis dipecah menjadi sub-batch berukuran maksimal **25 akun** (`splitPromoIntoSubBatches`, misalnya `100` → `4 × 25`).
- Bila estimasi total program `>= Rp2.000.000`, cukup **satu persetujuan kedua** di program induk (`PENDING_SECOND_APPROVAL`) sebelum seluruh sub-batch masuk antrean worker (`QUEUED`).

## 2. Worker Berurutan Berbasis Database (Tanpa Redis)
- `processPromoWorkerQueue` memakai `pg_try_advisory_lock(928374652)` agar hanya satu worker berjalan pada satu waktu sehingga urutan FIFO deterministik dan beban server ringan.
- Progres tiap sub-batch (`processedCount`, `totalActualCost`, `workerStatus`, `failureReason`, `activatedAt`) disimpan di PostgreSQL.
- **Tahan Restart & Retry Idempoten**:
  - Jika server restart saat `RUNNING`, pemanggilan `GET /api/corporate/promo` atau `RESUME_WORKER` otomatis melanjutkan sub-batch `RUNNING`/`QUEUED` berikutnya tanpa duplikasi akun/deposit/bonus.
  - Bila satu sub-batch gagal, sub-batch sebelumnya yang `DONE` tetap utuh; sub-batch gagal ditandai `FAILED` beserta alasan Bahasa Indonesia dan dapat diulang lewat `RETRY_SUBBATCH`.
- **Pembatalan Aman (`CANCEL_PROGRAM`)**:
  - Program yang belum selesai penuh dapat dibatalkan; sub-batch yang belum aktif diubah ke `CANCELLED` dan sisa anggaran tereservasi otomatis dilepas, sedangkan biaya aktual sub-batch yang sudah `DONE` tetap dihitung.

## 3. UI & Polling Ringan (`/corporate/promo`)
- Menampilkan total diminta, pembagian sub-batch (`done/total sub-batch`), progres akun (`processed/total`), status berbahasa Indonesia, alasan gagal, dan tombol **Lanjutkan / Coba Ulang** serta **Batalkan Sisa**.
- Polling otomatis (`2.5 detik`) **hanya aktif** saat `document.visibilityState === "visible"` dan terdapat program berstatus `QUEUED` atau `RUNNING`.
