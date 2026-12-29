# Audit Kesiapan Deploy dan Operasional Produksi Arunika

Tanggal: 2026-12-29

## Tujuan

Menilai apakah Arunika siap deploy produksi secara aman dan ringan, apa yang masih menjadi gerbang go-live, dan urutan langkah deploy yang paling aman. Audit ini menggabungkan sisa verifikasi operasional: environment, database/migrasi/backup-restore, storage eBook, health/monitoring/logging, keamanan HTTPS/cookie/header, Google/WA/CSV/Open Graph, beban, dan prosedur rollback.

## Batas aman

1. Ini audit. Jangan deploy, commit, push, mengubah kode aplikasi, pending changes, atau database utama.
2. Jangan mencetak nilai secret, token, password, connection string berkredensial, nomor rekening, atau WA penuh. Periksa keberadaan/format konfigurasi tanpa menampilkan nilainya.
3. Uji backup/restore, health database mati, beban, dan alur lain hanya pada database/server terisolasi, lalu bersihkan.
4. Jangan membuat akun produksi, mengubah DNS/domain, atau menghubungi layanan eksternal berbayar.
5. Bila menemukan masalah, jangan langsung memperbaiki; laporkan bukti, risiko go-live, prioritas, dan rekomendasi agar Cak Holis memilih.
6. Simpan laporan dan evidence di `docs/audit-kesiapan-deploy-2026-12-29/` bila perlu, tanpa secret.

## Yang diaudit

### Environment dan konfigurasi produksi

- Daftar environment variable wajib dan opsional: database, JWT/session, Google OAuth, URL publik, storage, rekening/QRIS perusahaan, persen fee, dan konfigurasi lain.
- Periksa fail-closed production, nilai bawaan berbahaya, akun test/seed yang tidak boleh ikut produksi, dan eBook starter aktif.
- Nilai keputusan single-instance vs multi-instance untuk rate limit, lockout, reservasi kode unik, cache, dan konversi eBook.

### Database, migrasi, backup, restore

- Periksa baseline migrasi Prisma, prosedur `migrate deploy`, backfill Saldo Pengembang, dan urutan deploy database yang aman.
- Lakukan drill backup dan restore pada database terisolasi: buat data uji, backup `pg_dump`, restore ke database lain, verifikasi jumlah baris/relasi/saldo contoh, lalu bersihkan.
- Nilai retensi backup, lokasi penyimpanan, enkripsi, dan prosedur pemulihan bencana yang realistis untuk server ringan.

### Storage dan eBook

- Periksa kebutuhan storage PDF asli, halaman WebP, cover, bukti transfer, lampiran chat; izin akses, backup, pertumbuhan ukuran, dan pemindahan ke server produksi.
- Pastikan PDF asli tidak publik, halaman pratinjau terbatas, dan konversi eBook tidak membebani request member.

### Health, logging, monitoring, dan beban

- Uji `GET /api/health` saat database sehat dan simulasi database mati pada lingkungan terisolasi untuk memastikan HTTP 503 aman tanpa secret.
- Periksa logging error, audit log, notifikasi kegagalan, dan metrik minimum yang perlu dipantau sesudah go-live.
- Nilai kesiapan uji beban lebih dari 100 request konkuren dan pengukuran FCP/LCP seluler; lakukan uji ringan terisolasi bila aman, atau jelaskan batasnya.
- Periksa ranking eBook lewat HTTP server produksi lokal dengan sesi yang benar bila memungkinkan.

### HTTPS, cookie, header, dan integrasi eksternal

- Periksa CSP, HSTS, cookie secure/httpOnly/sameSite, reverse proxy, dan URL publik/Open Graph.
- Daftar verifikasi yang hanya bisa dilakukan di domain produksi: Google OAuth live, scraping Open Graph WhatsApp/Meta, pengiriman WhatsApp nyata, cetak/PDF materi marketing, unduhan CSV panel keuangan.
- Periksa kesiapan rekening/QRIS resmi dan konfigurasi pembayaran manual.

### Prosedur deploy dan rollback

- Susun urutan deploy yang aman: backup, migrasi, backfill, build, start single-instance, smoke test per role, verifikasi header/cookie/health, aktivasi starter, akun produksi, dan pemantauan awal.
- Nilai rollback aplikasi dan database, termasuk kapan rollback database berbahaya karena transaksi uang sudah masuk.
- Tentukan gerbang go/no-go yang harus diputuskan Cak Holis: domain, server/VPS, rekening/QRIS, email/OTP lupa password mandiri, maker-checker nominal besar, izin bagikan eBook per judul, dan waktu go-live.

## Laporan wajib

- Status kesiapan: siap, siap bersyarat, atau belum siap, dengan alasan.
- Temuan kritis/mayor/minor berbukti dan risiko go-live.
- Hasil drill backup/restore, health 200/503, dan uji beban/visual yang dilakukan.
- Ceklis deploy berurutan dan gerbang keputusan Cak Holis.
- Hal yang hanya bisa diverifikasi di domain/server produksi.
- Konfirmasi tidak ada deploy, commit, push, kode aplikasi, pending changes, atau database utama yang diubah.
