# Laporan Audit Backend, Database, Ringan, dan Clean Code

Tanggal: 2026-12-29

## 1. Ringkasan Kesiapan

- **Database & Indeks**: Sangat baik. Seluruh tabel inti memiliki indeks komposit sesuai pola query utama. Pada uji benchmark terisolasi (`arunika_audit_perf` dengan 1.000 user, 1.000 slot, 500 deposit, 300 WD, 1.500 ledger, 200 tiket), query FIFO `placeSlotInStage` memakai `Index Scan` (`MatrixSlot_stage_isFull_qualifiedAt_queueSeq_idx`) dengan waktu eksekusi **0,023 ms**, agregat keuangan **29,7 ms**, inbox tiket **15,99 ms**, dan dashboard member **8,65 ms**.
- **Keringanan Request & Bundle**: Shared JS build Next 16 (`103 kB`), halaman member/korporat ringan (`2.19 kB – 25.4 kB` per rute), polling hanya berjalan pada halaman chat/konversi eBook saat tab `visible`.
- **Kesiapan Sebelum Deploy**: Ada beberapa temuan **Mayor** terkait produksi multi-instance, migrasi Prisma formal, health check/monitoring, serta peringatan `ebook-pages.ts:94` dan dokumentasi yang perlu diperbarui.

---

## 2. Temuan Audit

### [MAYOR] 1. Belum Ada `prisma/migrations/` Formal (Masih `db push`)
- **Bukti**: `Test-Path prisma/migrations` bernilai `False`; folder `prisma/` hanya berisi `schema.prisma`.
- **Dampak**: Perubahan skema di produksi tidak memiliki riwayat migrasi versi yang dapat dilacak atau di-rollback terstruktur, dan berisiko bila ada penyesuaian tabel/indeks.
- **Rekomendasi**: Sebelum deploy produksi pertama, buat baseline migrasi dengan `npx prisma migrate dev --init` / `migrate deploy` di pipeline deploy.

### [MAYOR] 2. Rate Limiter, Lockout Login, & Cache Kode Unik Masih In-Memory (`Map`)
- **Bukti**:
  - `src/lib/rate-limit.ts`: `buckets` dan `loginFailStore` memakai `Map` proses lokal (dan `loginFailStore` belum membersihkan entri kedaluwarsa secara berkala).
  - `src/lib/deposit-invoice.ts`: `getReservedDepositInvoice` memakai `getFromCache` (`Map` lokal) dengan TTL 6 jam.
- **Dampak**: Aman pada deploy **single-instance / VPS Node tunggal**, tetapi pada **serverless / multi-instance** batas brute-force login & kode unik ter-cache tidak terbagi antar-instance (meski kode unik tetap divalidasi ulang terhadap baris `Deposit` `PENDING` saat submit).
- **Rekomendasi**: Pertahankan arsitektur single-instance untuk fase awal (paling ringan), tambahkan pembersihan `loginFailStore` kedaluwarsa, atau migrasikan ke Redis/tabel DB bila nanti scale ke multi-instance.

### [MAYOR] 3. Belum Ada Endpoint `/api/health` untuk Monitoring Uptime
- **Bukti**: `Test-Path src/app/api/health/route.ts` bernilai `False`.
- **Dampak**: Load balancer / uptime monitor eksternal (UptimeRobot, Railway/VPS healthcheck) belum memiliki endpoint ringan yang memverifikasi koneksi PostgreSQL tanpa menyentuh sesi/auth.
- **Rekomendasi**: Tambahkan `GET /api/health` ringan (`SELECT 1` dengan timeout singkat, status `200`/`503`, tanpa secret).

### [MAYOR] 4. Peringatan Turbopack `src/lib/ebook-pages.ts:94` (Tracing 13.344 File)
- **Bukti**: Build Next.js 16.5.3 mengeluarkan warning pada `src/lib/ebook-pages.ts:94` (`path.join(dir, match)`) yang mencocokkan `13.344` file di `storage/ebooks-pages/`.
- **Dampak**: Jika deploy menggunakan tracing/serverless bundle (bukan VPS dengan disk terpisah), Turbopack berpotensi membundel ribuan file WebP ke output server sehingga memperlambat build & memperbesar artefak.
- **Rekomendasi**: Tambahkan komentar `/*turbopackIgnore: true*/` pada `path.join(/*turbopackIgnore: true*/ dir, match)` di `src/lib/ebook-pages.ts:94` (usaha sangat kecil, dampak besar untuk ukuran build).

### [MINOR] 5. Agregasi Ranking eBook Masih Mengambil Semua Baris `EbookReadProgress`
- **Bukti**: `src/app/api/corporate/ebooks/ranking/route.ts:51-75` menjalankan `prisma.ebookReadProgress.findMany(...)` tanpa `take` lalu menghitung `sumPct` dan `completionRate` di memori JS.
- **Dampak**: Pada skala ratusan hingga ribuan pembaca masih cepat, namun jika `EbookReadProgress` mencapai puluhan ribu baris, payload memori ke Node.js akan membesar.
- **Rekomendasi**: Ubah ke agregat `groupBy` / `SELECT ... COUNT(*), AVG("maxPercent")` di PostgreSQL saat jumlah pembaca membesar.

### [MINOR] 6. Dokumentasi `README.md` & `PROJECT_STATUS.md` Belum Mutakhir
- **Bukti**: `README.md:5` dan `PROJECT_STATUS.md:3-25` masih mencatat tanggal `28 Desember 2026`, `Next.js 15`, `34 routes`, dan `43/43 test`, padahal kondisi terkini adalah **Next.js 16.5.3**, **Zod 4.6.7**, **85/85 test**, plus fitur Member UX, `/marketing`, `/corporate/finance`, dan `/preview/[token]`.
- **Rekomendasi**: Perbarui `README.md` dan `PROJECT_STATUS.md` sesudah seluruh perbaikan/commit disepakati.

### [MINOR] 7. Ukuran File UI Korporat & Chat Sangat Besar
- **Bukti**: `src/app/corporate/page.tsx` (`2.366` baris), `src/app/corporate/chat/page.tsx` (`2.037` baris), `src/app/help/page.tsx` (`956` baris).
- **Dampak**: Tidak memengaruhi runtime/keamanan, tetapi menyulitkan pemeliharaan kode ke depan.
- **Rekomendasi**: Pecah secara bertahap menjadi sub-komponen saat ada perubahan fitur di halaman tersebut (hindari refactor besar tanpa kebutuhan).

---

## 3. Daftar Rekomendasi Perbaikan Berurutan (Dampak Terbesar · Usaha Terkecil)

1. **[Usaha Kecil · Dampak Besar]** Tambahkan `/*turbopackIgnore: true*/` di `src/lib/ebook-pages.ts:94` untuk menghilangkan warning tracing `13.344` file pada build Next 16.
2. **[Usaha Kecil · Dampak Besar]** Tambahkan endpoint `GET /api/health` ringan (`SELECT 1`) untuk monitoring uptime & kesiapan deploy.
3. **[Usaha Kecil · Dampak Sedang]** Tambahkan pembersihan entri kedaluwarsa pada `loginFailStore` di `src/lib/rate-limit.ts` agar memori selalu bounded.
4. **[Usaha Sedang · Dampak Besar]** Inisialisasi `prisma/migrations` baseline sebelum deploy produksi pertama dan dokumentasikan prosedur backup/restore `pg_dump`.
5. **[Usaha Kecil · Dampak Dokumentasi]** Sinkronkan `README.md` & `PROJECT_STATUS.md` ke Next 16.5.3, Zod 4.6.7, 85/85 test, dan fitur baru.
6. **[Opsional Saat Skala Besar]** Pindahkan agregasi `corporate/ebooks/ranking` ke SQL/Prisma `groupBy` dan store rate-limit ke Redis bila keluar dari single-instance.

---

## 4. Hal yang Belum Terverifikasi

- Uji beban konkuren tinggi (mis. >100 request HTTP bersamaan) pada lingkungan produksi atau server VPS aktual belum dijalankan.
- Pengukuran *First Contentful Paint* / *Largest Contentful Paint* pada jaringan seluler nyata (3G/4G) belum diukur langsung.

---

## 5. Konfirmasi Batas Aman

- Tidak ada kode aplikasi, pending changes, maupun database utama yang diubah selama audit ini.
- Database benchmark `arunika_audit_perf` telah dihapus (`DROP DATABASE ... WITH (FORCE)`).
- Tidak ada commit, push, maupun deploy yang dilakukan.
