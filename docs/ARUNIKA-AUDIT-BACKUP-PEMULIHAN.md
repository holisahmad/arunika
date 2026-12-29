# Audit Backup, Pemulihan Bencana, & Keberlangsungan Layanan — Arunika

Dokumen ini menjadi pedoman audit **read-only** untuk memverifikasi kesiapan backup database, backup storage (`ebooks/`, `proofs/`, `chat/`), integritas *checksum* SHA-256, pemulihan bencana (*disaster recovery*), kelangsungan worker Member Promosi & webhook gateway pasca-restore, rekonsiliasi `Rp0`, RPO/RTO, serta SOP insiden sebelum deploy.

## Ruang Lingkup Drill Terisolasi (`arunika_audit_dr_src` → `arunika_audit_dr_dst`)
1. **Backup Database & Storage Terisolasi**:
   - `pg_dump` dari database sumber terisolasi berisi data organik, deposit/WD, snapshot kas, dan worker `PromoBatch` tertunda (`RUNNING` basi).
   - Arsip storage bukti transfer/chat/eBook tiruan dalam folder scratch terisolasi.
   - Pembuatan dan verifikasi *checksum* SHA-256 untuk file dump SQL dan arsip storage.
2. **Restore & Pemulihan Pasca-Bencana**:
   - Restore ke database kosong baru `arunika_audit_dr_dst`, ekstrak arsip storage ke lokasi restore terisolasi, verifikasi integritas SHA-256 & byte-for-byte.
   - Jalankan server Next.js terisolasi terhadap `arunika_audit_dr_dst`, verifikasi `/api/health`, resume otomatis worker Member Promosi tanpa duplikasi, dan rekonsiliasi `walletVsLedgerDiff === 0`.
3. **Evaluasi RPO/RTO, Retensi, Backup Off-Server, & Skala `100 / 1.000 / 10.000` Member**.
