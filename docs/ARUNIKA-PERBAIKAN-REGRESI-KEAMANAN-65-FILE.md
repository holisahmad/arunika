# Perbaikan Temuan Audit Regresi & Keamanan 65 Perubahan Lokal — Arunika

- **Tanggal**: 30 Desember 2026
- **Sumber Temuan**: `docs/audit-regresi-keamanan-65-file-2026-12-30/LAPORAN.md`
- **Batasan**: Tidak mengubah logika bisnis, `prisma/schema.prisma`, maupun database utama; 10 berkas PNG bukti audit tetap dipertahankan sebagai bukti resmi.

---

## 1. Perbaikan yang Diterapkan

1. **Sinkronisasi `prisma/migrations/0001_baseline/migration.sql` untuk `PromoBatch` (Temuan Mayor)**
   - Menambahkan dua indeks dan satu foreign key agar identik dengan `prisma/schema.prisma`:
     - `CREATE INDEX "PromoBatch_workerStatus_createdAt_idx" ON "PromoBatch"("workerStatus", "createdAt");`
     - `CREATE INDEX "PromoBatch_parentBatchId_subBatchIndex_idx" ON "PromoBatch"("parentBatchId", "subBatchIndex");`
     - `ALTER TABLE "PromoBatch" ADD CONSTRAINT "PromoBatch_parentBatchId_fkey" FOREIGN KEY ("parentBatchId") REFERENCES "PromoBatch"("id") ON DELETE CASCADE ON UPDATE CASCADE;`

2. **Perbaikan Quoting `Compress-Archive` di `scripts/backup-arunika.mjs` (Temuan Minor)**
   - Menghilangkan interpolasi mentah `cfg.storageDir` dan `zipPath` ke string `-Command` PowerShell.
   - Mengoper path melalui environment variable proses anak (`ARUNIKA_BACKUP_SRC` dan `ARUNIKA_BACKUP_DST`) dengan `Get-ChildItem -LiteralPath $env:ARUNIKA_BACKUP_SRC -Force | Compress-Archive -DestinationPath $env:ARUNIKA_BACKUP_DST -Force` serta menjaga `shell: false`.
   - Menambahkan penjagaan bila direktori `storageDir` kosong agar tidak gagal saat membuat arsip.

3. **Pemeliharaan Bukti Resmi**
   - 10 berkas PNG bukti audit pada `docs/audit-operasional-admin-2026-12-30/` dan `docs/audit-privasi-retensi-data-2026-12-29/` tetap dipertahankan.
