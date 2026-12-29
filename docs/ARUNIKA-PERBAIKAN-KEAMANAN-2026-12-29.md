# Perbaikan Keamanan Arunika

Tanggal: 2026-12-29
Sumber: `docs/audit-keamanan-2026-12-29/LAPORAN.md`

## Tujuan

Menutup dua temuan mayor pra-deploy tanpa mengubah logika bisnis/keuangan Arunika:

1. Dependency rentan dari `npm audit`.
2. Header `Content-Security-Policy` dan `Strict-Transport-Security` belum ada.

## Batas

- Jangan deploy, jangan commit, jangan push sebelum Cak Holis memilih Accept all/commit.
- Jangan mengubah logika bisnis, nominal, role, FIFO, saldo, WD, eBook, atau chat.
- Jangan mencetak secret/token/password/data sensitif.
- Upgrade dependency secara terkontrol dan kompatibel. Utamakan patch/minor aman; bila harus major, buktikan kompatibilitas lewat typecheck/test/build dan catat risiko. Jangan asal `npm audit fix --force` bila memaksa major yang merusak.
- Pertahankan prinsip server ringan dan request minimal.

## Pekerjaan wajib

### 1. Dependency

- Periksa versi terpasang dan advisory `npm audit` saat ini.
- Perbarui dependency rentan yang relevan produksi dan build: Next, Sharp, PostCSS, Zod, Prisma/@prisma/client, serta transitive yang dapat diperbaiki aman.
- Sinkronkan `package.json` dan `package-lock.json`.
- Jalankan ulang `npm audit`; laporkan sisa kerentanan apa adanya, bedakan produksi vs dev/build, dan jangan mengklaim bersih bila masih ada.
- Jalankan typecheck, seluruh test, dan build.
- Bila upgrade mengubah perilaku Next/React/Prisma/Zod/Sharp, uji jalur terkait: halaman publik, dashboard, upload/kompresi gambar, eBook cover/halaman, API auth/dashboard.

### 2. CSP dan HSTS

- Tambahkan `Content-Security-Policy` yang ketat tetapi tidak merusak aplikasi.
- Izinkan hanya origin yang benar-benar dibutuhkan, termasuk Google Sign-In (`accounts.google.com`) dan aset/font/gambar yang dipakai aplikasi. Hindari `unsafe-inline`/`unsafe-eval` bila memungkinkan; bila Next/runtime membutuhkannya, jelaskan alasannya dan batasi seketat mungkin.
- Tambahkan `Strict-Transport-Security` hanya untuk production HTTPS, dengan `max-age` yang aman. Jangan memaksa HSTS pada localhost/development.
- Pertahankan header yang sudah ada: nosniff, frame denial, Referrer-Policy, Permissions-Policy, COOP.
- Uji nyata header pada halaman publik dan halaman aplikasi lokal; pastikan tidak ada console CSP error yang merusak login Google widget, gambar, font, script, style, atau koneksi API.

### 3. Verifikasi

- Typecheck lolos.
- Seluruh test lolos.
- Build lolos.
- `npm audit` sesudah perbaikan dilaporkan jujur.
- Header CSP/HSTS terbukti dari respons nyata; HSTS production dibuktikan dari konfigurasi/kondisi environment bila tidak dapat diuji HTTPS lokal.
- Laporkan file berubah, versi dependency sebelum/sesudah, sisa risiko, dan bagian belum terverifikasi.
