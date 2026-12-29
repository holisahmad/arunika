# Laporan Audit Backup, Pemulihan Bencana, & Keberlangsungan Layanan — Arunika

- **Tanggal**: 30 Desember 2026
- **Mode Audit**: Read-only terhadap kode aplikasi & database utama; drill dijalankan pada database & storage terisolasi (`arunika_audit_dr_src` → `arunika_audit_dr_dst`, server port `3036`), lalu seluruh artefak uji dibersihkan.

---

## 1. Hasil Drill Backup & Restore Terisolasi

| Komponen Drill | Hasil | Bukti Nyata |
| :--- | :--- | :--- |
| Backup Database (`pg_dump`) + Checksum SHA-256 | **Lolos** | `51.799 bytes` dalam **`288 ms`**, SHA-256 prefix `285572b582a0bf3f...`. |
| Arsip & Restore Storage (`proofs/`, `ebooks/`) | **Lolos** | `storageZipBytes = 307`, `restoredProofChecksumMatch: true` (SHA-256 identik byte-for-byte). |
| Restore DB + Storage Total | **Lolos** | Selesai dalam **`1.900 ms`** ke database baru `arunika_audit_dr_dst`. |
| Kesehatan Server & Pemulihan Worker Pasca-Restore | **Lolos** | `/api/health` HTTP `200`; `PROMO-DR-1` (`RUNNING` basi) otomatis pulih menjadi `DONE` (`processedCount: 1`). |
| Rekonsiliasi Ledger/FIFO/Saldo Pasca-Restore | **Lolos** | `walletVsLedgerDiff = 0` (`Rp0`). |

---

## 2. Target RPO / RTO, Retensi, & Estimasi Kapasitas (`100 / 1.000 / 10.000` Member)

- **Target RPO (*Recovery Point Objective*)**:
  - **Maksimal 24 jam** dengan backup harian terjadwal (`pg_dump` + storage sync), atau **<= 15 menit** bila mengaktifkan WAL archiving / *Point-in-Time Recovery* (PITR) PostgreSQL.
- **Target RTO (*Recovery Time Objective*)**:
  - **15–45 menit** pada VPS/Docker persisten (restore `pg_dump`, ekstrak storage, pasang `.env`, dan jalankan `next start`).
- **Estimasi Ukuran & Waktu Backup**:
  | Skala Member | Estimasi Dump DB (`pg_dump` terkompresi) | Estimasi Storage (`proofs` + `chat` WebP + `ebooks-pages`) | Estimasi Waktu Backup |
  | :--- | ---: | ---: | ---: |
  | **`100` Member** | ~`1 – 3 MB` | ~`150 – 300 MB` | `< 5 detik` |
  | **`1.000` Member** | ~`10 – 25 MB` | ~`500 MB – 1,5 GB` | `15 – 45 detik` |
  | **`10.000` Member** | ~`80 – 200 MB` | ~`3 – 10 GB` (inkremental/rsync direkomendasikan) | `1 – 4 menit` |
- **Retensi & Rotasi Backup**:
  - Harian selama `7 hari`, mingguan selama `4 minggu`, dan backup pre-migrasi disimpan hingga rilis berikutnya stabil (`maks. 30 hari` sesuai kebijakan privasi di `/ketentuan`).

---

## 3. Pemulihan Layanan Spesifik & Prosedur Insiden
1. **Webhook Gateway Pasca-Restore**: Webhook Xendit bersifat idempoten terhadap `externalId` dan status `APPROVED`; bila ada transaksi paid selama *downtime*, gunakan tombol rekonsiliasi `/api/deposits/[id]/reconcile` atau proses retry webhook dari dashboard Xendit setelah server hidup.
2. **Worker Member Promosi Pasca-Restore**: Sub-batch `RUNNING` yang terputus saat server mati otomatis diambil alih kembali (`recoverStaleRunningBatches`) setelah `3 menit` saat halaman `/corporate/promo` dibuka atau polling berjalan, tanpa duplikasi deposit/slot.
3. **Rollback Deploy / Migrasi**:
   - Simpan tag commit Git rilis sebelumnya + snapshot `pg_dump` sebelum `npx prisma migrate deploy`.
   - Jika terjadi kegagalan pasca-deploy: hentikan traffic/aktifkan mode pemeliharaan, kembalikan build ke commit stabil sebelumnya, dan restore snapshot DB bila ada perubahan skema yang tidak kompatibel.
4. **Pemulihan Akun Korporat & Secret**:
   - Secret (`DATABASE_URL`, `JWT_SECRET`, `XENDIT_SECRET_KEY`, `XENDIT_WEBHOOK_TOKEN`) **tidak pernah** masuk Git maupun dump DB; simpan salinan terenkripsi di password manager / vault tim pengelola.
   - Rotasi `JWT_SECRET` otomatis memaksa seluruh pengguna login ulang tanpa merusak saldo.

---

## 4. Temuan Audit & Rekomendasi Ringan Sebelum Deploy

### Kritis
- **Tidak ada temuan Kritis** pada arsitektur backup/restore aplikasi; data transaksi & ledger pulih utuh (`walletVsLedgerDiff = 0`).

### Mayor
1. **Belum Ada Skrip Otomasi Backup Off-Server & Checksum Terjadwal di Repo**:
   - Saat ini belum ada skrip standar backup terenkripsi + unggah off-server (S3/R2/VPS cadangan) + verifikasi *checksum* otomatis, sehingga sangat bergantung pada setup manual operator server saat deploy.
2. **Pertumbuhan Folder `storage/proofs/` dan `storage/chat/` Saat Disk Terbatas**:
   - Jika server kehabisan disk, upload bukti transfer dan penulisan WAL PostgreSQL akan gagal. Perlu pemantauan ruang disk (`< 80%`) dan pembersihan berkala arsip bukti lama sesuai batas retensi.

### Minor
3. **Monitoring & Alert Otomatis**: Pasang uptime monitor pada `GET /api/health` (alert Telegram/email bila HTTP `503` atau timeout) dan pengecekan ukuran disk harian.
4. **SOP Komunikasi Member Saat Gangguan**: Siapkan template pengumuman status pemeliharaan (alasan singkat, estimasi waktu pulih, dan jaminan keamanan saldo/antrean FIFO tetap terjaga).
