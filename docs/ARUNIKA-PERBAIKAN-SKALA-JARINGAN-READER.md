# Perbaikan Temuan Audit Skala Dataset Besar, Jaringan Lambat, & Reader eBook — Arunika

- **Tanggal**: 30 Desember 2026
- **Sumber Temuan**: `docs/audit-skala-jaringan-reader-2026-12-30/LAPORAN.md`
- **Batasan**: Tidak mengubah logika bisnis, kontrak API yang sudah ada, `prisma/schema.prisma`, maupun database utama.

---

## 1. Perbaikan yang Diterapkan

1. **Pembatasan Query Antrean `PENDING` Panel Keuangan (`src/app/api/corporate/finance/route.ts`)**
   - Menambahkan `orderBy: { createdAt: "asc" }` dan `take: 300` pada query `pendingDepositsAll` dan `pendingWithdrawalsAll` agar antrean tertua tetap diprioritaskan dan penggunaan memori/payload tetap terkendali ketika antrean pending melebihi 300 baris.
   - Menambahkan agregasi terpisah (`pendingDepAllAgg` dan `pendingWdAllAgg`) langsung di PostgreSQL agar total nominal kewajiban WD (`allPendingWd`) dan `pendingQueueMeta` (`pendingDepositTotal`, `pendingWithdrawalTotal`, `sampleLimit: 300`) tetap akurat 100% tanpa memuat seluruh baris ke memori Node.js.

2. **Pembacaan Halaman eBook Asinkron (`src/app/api/ebooks/[id]/pages/[page]/route.ts`)**
   - Mengubah `fs.statSync` dan `fs.readFileSync` menjadi `await fs.promises.stat` dan `await fs.promises.readFile` agar I/O gambar WebP tidak memblokir event loop Node.js saat konkurensi baca meningkat.
   - Seluruh pengamanan autentikasi, alokasi fase/Starter, batas halaman (`1..2000` & `manifest.pageCount`), `ETag` (`304 Not Modified`), serta `Cache-Control: private, max-age=31536000, immutable` dipertahankan utuh.

3. **Optimasi Pencarian Direktori Member (`src/app/api/admin/members/route.ts`)**
   - **Keputusan Teknis (`pg_trgm` vs Prefix/@-Shortcut)**: Penambahan `CREATE EXTENSION pg_trgm` pada migrasi baseline berisiko gagal di managed PostgreSQL tanpa hak superuser dan menambah kompleksitas drift Prisma. Karena pengujian `10.000` member mencatat latensi `18.7 ms` dengan `limit=50`, dipilih pendekatan paling aman tanpa risiko deploy:
     - Membatasi panjang query pencarian (`q.slice(0, 64)`).
     - Mendukung pencarian prefix cepat `username` (`startsWith`, insensitive) saat query diawali `@` (mis. `@budi`), sambil mempertahankan perilaku pencarian `contains` insensitive pada `username`, `fullName`, dan `city` untuk pencarian biasa agar pengalaman admin tidak berubah secara mengejutkan.
     - *Catatan skala >100.000*: Jika basis pengguna melampaui `100.000` akun, jalankan `CREATE EXTENSION IF NOT EXISTS pg_trgm;` dan indeks GIN trigram secara terpisah melalui akun DBA/migrasi manual.
