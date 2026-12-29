# Audit Auto-Split & Worker Ringan Member Promosi — Arunika

Dokumen ini berisi ruang lingkup dan skenario audit **read-only** terhadap arsitektur **Auto-Split (`> 25` akun)** dan **Worker Ringan Berurutan** pada fitur Member Promosi Perusahaan (tanpa mengubah kode aplikasi, tanpa mengubah database utama, dan tanpa commit/push/deploy).

## Skenario Uji Terisolasi (`arunika_audit_worker`)
1. **Program 200 Akun (`8 × 25`)**: Pembuatan program maksimal 200 akun, pemecahan otomatis menjadi 8 sub-batch (`25 × 8`), satu persetujuan kedua (`PENDING_SECOND_APPROVAL`), dan eksekusi berurutan hingga `200/200`.
2. **Simulasi Restart Server di Tengah Sub-Batch**: Sub-batch tertinggal berstatus `RUNNING` dengan sebagian deposit `APPROVED` dan sebagian `PENDING`, lalu dilanjutkan kembali tanpa duplikasi akun, deposit, maupun bonus.
3. **Konkurensi Dua Worker / Request Bersamaan**: Dua panggilan `RESUME_WORKER` paralel (`Promise.all`) membuktikan hanya satu worker memegang `pg_try_advisory_lock` (`busy: true` untuk yang kedua) dan tidak memproses sub-batch yang sama.
4. **Status `RUNNING` Basi & Timeout**: Evaluasi mekanisme pelepasan lock session PostgreSQL saat proses mati mendadak dan identifikasi risiko bila koneksi hang tanpa batas waktu basi.
5. **Reservasi Anggaran (Ditolak / Gagal / Dibatalkan)**: Uji `CANCEL_PROGRAM` pada program yang sebagian sub-batch-nya `DONE` dan sebagian `FAILED`/`QUEUED` — memverifikasi sisa anggaran tereservasi dilepas dan hanya `totalActualCost` yang terpakai yang dipertahankan.
6. **Idempotency Klik Dobel**: Uji `idempotencyKey` ganda pada `CREATE_BATCH`, `APPROVE_BATCH_SECOND`, dan `WITHDRAW_BATCH`.
7. **WD Batch Lintas Sub-Batch**: Uji `WITHDRAW_BATCH` pada program induk dengan saldo tersebar di beberapa sub-batch (`sub-batch #1` dan `#8`), maker-checker `>= Rp2.000.000`, dan kredit `PROMO_RETURN`.
8. **Polling & Beban Request UI**: Verifikasi di Chrome `414×896` & `1440×900` jumlah request `/api/corporate/promo` saat halaman idle (worker selesai) serta metrik layout.
9. **Laporan 3-View, Rekonsiliasi `Rp0`, dan Isolasi Role**.
