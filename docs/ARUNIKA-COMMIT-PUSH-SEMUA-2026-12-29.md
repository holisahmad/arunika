# Commit dan Push Semua Arunika

Tanggal: 2026-12-29
Perintah Cak Holis: commit dan push semua.

## Batas aman

1. Jangan deploy.
2. Jangan memakai token GitHub. Push memakai akun GitHub `holisahmad` saat popup login muncul.
3. Jangan mencetak password, token, secret, connection string berkredensial, nomor rekening, atau WA penuh.
4. Audit secret sebelum commit: pastikan `.env`, private key, token, storage produksi, `.next`, cache, build, database lokal, dan file kredensial tidak ikut.
5. Bila ada file yang tidak jelas asal-usulnya atau berpotensi secret, berhenti dan laporkan file itu tanpa menampilkan nilainya.
6. Pantau kuota; bila habis, berhenti dan laporkan agar Cak Holis mengganti akun.

## Keadaan awal yang diketahui

- Branch `main`.
- Ada 1 commit lokal belum push: `385a6c24481d92fa0c268c9de71e11164dd01c48` berisi Fase Materi Marketing, Fase Panel Keuangan, Fase Bagikan Pratinjau eBook, dan dokumen audit upgrade.
- Pending changes sesudah commit itu mencakup upgrade Zod 4 dan Next 16/PostCSS, audit/perbaikan E2E tahap/race, audit/perbaikan backend-ringang-clean, audit/perbaikan popularitas-konversi, audit kesiapan deploy, gerbang deploy, dan dokumen instruksi terkait.
- Jumlah pending changes terakhir terlihat sekitar 51, tetapi periksa `git status` nyata sebelum commit dan jangan mengarang komposisi file.

## Cara commit

Buat commit terpisah yang masuk akal bila pemisahan file aman dan jelas, misalnya:

1. Upgrade dependency Zod 4 dan Next 16/PostCSS.
2. Perbaikan E2E tahap/race dan rekonsiliasi keuangan.
3. Perbaikan backend, ringan, dan clean code termasuk health, baseline migrasi, ranking agregasi, dan dokumentasi operasional.
4. Perbaikan popularitas/konversi termasuk robots/sitemap, Open Graph, atribusi pratinjau, dan ringkasan corong.
5. Dokumen audit kesiapan deploy dan gerbang deploy.

Bila pemisahan berisiko mencampur file yang sama atau membuat riwayat tidak konsisten, buat commit gabungan yang rapi dengan pesan jelas. Yang terpenting semua pending changes sah ikut, secret tidak ikut, dan tidak ada file tertinggal tanpa penjelasan.

## Verifikasi sebelum push

- `git status` bersih sesudah commit, kecuali file yang memang sengaja tidak di-commit dan dijelaskan.
- Typecheck, test, dan build terakhir sudah lolos pada perbaikan popularitas/konversi dengan 92/92 test; jalankan ulang bila commit memisahkan perubahan berisiko atau ada file kode yang belum terverifikasi.
- Periksa daftar commit lokal yang akan di-push.

## Push dan laporan

- Push branch `main` ke `origin/main` memakai akun `holisahmad`, bukan token.
- Laporkan hash dan pesan setiap commit yang ter-push, jumlah file, hasil audit secret, status git sesudah push, dan konfirmasi belum deploy.
- Bila push gagal karena kredensial, berhenti dan laporkan tanpa meminta token di chat.
