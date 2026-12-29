# Audit Upgrade Major Dependency Arunika

Tanggal: 2026-12-29

## Tujuan

Menilai sisa 3 kerentanan yang memerlukan upgrade major Next, PostCSS, dan Zod, lalu membuktikan apakah upgrade aman untuk Arunika sebelum diterapkan ke working tree utama.

## Batas aman

1. Ini audit, bukan penerapan upgrade ke project utama.
2. Jangan mengubah 28 pending changes yang sudah di-Accept all, jangan commit/push/deploy, dan jangan mengubah database utama.
3. Buat salinan/worktree terisolasi di luar project utama, tanpa `.env`, secret, storage, `.next`, cache, atau data pribadi. Gunakan environment dummy yang aman bila perlu.
4. Catat versi saat ini, versi target yang menutup kerentanan, advisory/kerentanan yang relevan, dan apakah kerentanan benar-benar dapat dieksploitasi pada cara Arunika memakai dependency.
5. Periksa breaking changes resmi dan pemakaian Arunika yang terdampak: Next App Router, React, middleware/header, image, route handler, build, Prisma, Tailwind/PostCSS, validasi Zod, dan test.
6. Di salinan terisolasi, coba upgrade satu per satu dan kombinasi yang diperlukan. Jangan memakai `--force` membabi buta; jelaskan setiap perubahan package/lockfile dan penyesuaian kode yang dibutuhkan.
7. Jalankan `npm audit`, typecheck, seluruh test, dan build di salinan terisolasi. Bila memungkinkan tanpa menyentuh database utama, smoke test halaman publik/login/help dan header keamanan.
8. Nilai dampak server ringan: ukuran bundle/build, jumlah request, kompatibilitas Node, dan kebutuhan migrasi kode.
9. Hapus salinan terisolasi sesudah audit atau nyatakan lokasi dan alasan bila harus dipertahankan untuk pemeriksaan Cak Holis. Jangan meninggalkan server uji berjalan.

## Laporan wajib

- Tabel dependency: versi sekarang, versi target, kerentanan yang ditutup, tingkat risiko nyata untuk Arunika.
- Hasil percobaan upgrade terisolasi per dependency dan kombinasi.
- File kode yang harus berubah bila upgrade diterapkan, beserta alasan breaking change.
- Hasil npm audit, typecheck, test, build, dan smoke test.
- Rekomendasi urutan penerapan paling aman, apakah dapat sekaligus atau harus bertahap.
- Risiko regresi dan rencana rollback.
- Hal yang belum terverifikasi.
- Rekomendasi keputusan untuk Cak Holis: terapkan sekarang, tunda sampai sesudah commit/push, atau jangan upgrade dengan alasan bukti.
