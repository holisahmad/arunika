# Perbaikan Temuan Audit Backend, Ringan, dan Clean Arunika

Tanggal: 2026-12-29

Baca laporan `docs/audit-backend-database-ringan-clean-2026-12-29/LAPORAN.md` sebelum mengubah kode.

## Kerjakan

1. Tambahkan penanda `turbopackIgnore` yang tepat pada `src/lib/ebook-pages.ts:94` agar build Next 16 tidak men-tracing ribuan file WebP. Buktikan warning hilang atau berkurang nyata dan reader/pratinjau eBook tetap bekerja.
2. Tambahkan `GET /api/health` ringan untuk monitoring uptime: cek koneksi PostgreSQL dengan query sangat ringan dan timeout singkat, balas 200 bila sehat dan 503 bila database tidak terjangkau, tanpa secret, tanpa data user, dan tanpa membuka informasi sensitif. Tambahkan test.
3. Perbaiki `loginFailStore` di rate limiter agar entri kedaluwarsa dibersihkan dan memori bounded, tanpa melemahkan lockout/brute-force protection. Dokumentasikan batas single-instance vs multi-instance dengan jelas di kode/dokumentasi deploy.
4. Siapkan baseline `prisma/migrations/` formal untuk skema saat ini tanpa mengubah database utama dan tanpa menjalankan migrasi destruktif. Dokumentasikan prosedur deploy database, backup `pg_dump`, restore, dan rollback yang aman. Bila baseline migrasi tidak dapat dibuat aman dari skema saat ini, laporkan alasannya dan siapkan langkah manual yang tepat, jangan memaksa.
5. Sinkronkan `README.md`, `PROJECT_STATUS.md`, dan dokumen status verifikasi ke kondisi nyata: Next 16.5.3, Zod 4.6.7, jumlah test terbaru, fitur Member UX, Materi Marketing, Panel Keuangan, Bagikan Pratinjau eBook, perbaikan WD Tahap 3, rekonsiliasi Seimbang, dan gerbang deploy yang masih tersisa.
6. Optimalkan ranking eBook agar agregasi dilakukan di database/Prisma `groupBy` atau query agregat aman, bukan mengambil semua baris progres ke memori. Pertahankan hasil ranking, filter periode/segmen, dan isolasi role. Tambahkan atau sesuaikan test.
7. Jangan refactor besar file UI korporat/chat pada tugas ini; itu pekerjaan pemeliharaan bertahap terpisah.

## Verifikasi wajib

- Typecheck, seluruh test, dan build lolos.
- Warning tracing eBook hilang atau bukti jelas berkurang.
- `/api/health` terbukti 200 saat database uji sehat dan tidak membocorkan secret/data.
- Lockout login tetap bekerja dan entri kedaluwarsa dibersihkan.
- Ranking eBook menghasilkan hasil yang sama pada data uji terisolasi.
- Dokumentasi sesuai kode dan tidak mengklaim deploy selesai.
- Bersihkan database/server uji.
- Jangan commit, push, atau deploy.

## Laporan wajib

- Perubahan per file dan alasan.
- Bukti build/test/health/ranking/lockout.
- Status baseline migrasi dan prosedur backup/restore.
- Hal yang belum terverifikasi.
