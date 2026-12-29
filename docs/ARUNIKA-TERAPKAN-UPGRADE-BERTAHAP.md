# Terapkan Upgrade Bertahap Arunika

Tanggal: 2026-12-29

Cak Holis memilih menerapkan upgrade bertahap sesudah audit salinan terisolasi.

## Tahap 1 — Zod 4

1. Upgrade hanya Zod ke versi target hasil audit `^4.6.7` di project utama.
2. Sesuaikan breaking change sintaks pesan error yang ditemukan audit, terutama register dan test auth, tanpa mengubah perilaku validasi atau pesan Bahasa Indonesia untuk user.
3. Jangan mengubah Next/PostCSS pada tahap ini.
4. Jalankan npm audit, typecheck, seluruh test, dan build. Laporkan hasil tahap 1 sebelum lanjut tahap 2.

## Tahap 2 — Next 16 dan PostCSS

1. Sesudah tahap 1 lolos, upgrade Next ke `^16.5.3` dan PostCSS terkait yang menutup kerentanan.
2. Terapkan penanda `turbopackIgnore` yang ditemukan audit pada converter/API eBook bila memang diperlukan, tanpa mengubah perilaku eBook.
3. Periksa breaking changes Next 16 yang berdampak pada App Router, route handler, header keamanan, image, build, dan server ringan.
4. Jalankan npm audit, typecheck, seluruh test, build, smoke test HTTP halaman publik/login/help, dan header keamanan.
5. Pastikan npm audit akhir 0 kerentanan atau jelaskan sisa yang tidak dapat ditutup.

## Batas

- Jangan commit/push/deploy sebelum Cak Holis memilih.
- Jangan mengubah nominal, FIFO, saldo, hak eBook, role, atau perilaku bisnis.
- Jangan menyentuh secret atau database utama selain membaca konfigurasi yang memang diperlukan aplikasi lokal.
- Bila satu tahap gagal, berhenti, jelaskan penyebab dan rollback tahap itu, jangan lanjut tahap berikutnya.
- Laporkan file berubah per tahap, versi akhir, hasil audit/test/build/smoke, dan belum terverifikasi.
