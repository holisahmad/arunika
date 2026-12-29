# Audit Backend, Database, Ringan, dan Clean Code Arunika

Tanggal: 2026-12-29

## Tujuan

Menilai kesiapan Arunika dari sisi backend, database, keringanan server/request, dan kebersihan kode sebelum deploy, dengan prinsip Cak Holis: server ringan dari sistem sampai database, request minimal.

## Batas aman

1. Ini audit. Jangan mengubah kode aplikasi, pending changes, database utama, commit, push, atau deploy.
2. Gunakan database dan server terisolasi bila perlu uji beban/query, lalu bersihkan.
3. Jangan mencetak password, token, secret, nomor rekening, atau WA penuh.
4. Bila menemukan masalah, jangan langsung memperbaiki; laporkan bukti, dampak, prioritas, dan rekomendasi agar Cak Holis memilih.
5. Simpan laporan dan evidence di `docs/audit-backend-database-ringan-clean-2026-12-29/` bila perlu, tanpa secret.

## Backend dan database

- Periksa indeks Prisma/PostgreSQL untuk query yang sering dipakai: login/session, dashboard, jaringan/FIFO, deposit, WD, ledger, chat/tiket, notifikasi, eBook/progres/ranking, pratinjau eBook, panel korporat, panel keuangan, pencarian/filter/pagination.
- Cari query N+1, query tanpa batas/pagination, `findMany` besar, agregat mahal, transaksi terlalu panjang, row locking yang berpotensi deadlock, dan query yang mengambil field sensitif berlebihan.
- Periksa migrasi/schema produksi, backfill Saldo Pengembang, seed akun produksi, dan langkah deploy database yang masih manual atau berisiko.
- Periksa kode unik dan rate limit in-memory: dampak single-instance vs multi-instance/serverless, rekomendasi paling ringan yang aman.
- Periksa backup/restore, log/monitoring, error handling, health check, dan pemulihan bila database/server mati di tengah transaksi uang.
- Uji query penting dengan data uji yang cukup besar secara wajar di database terisolasi; laporkan waktu dan rencana query bila relevan.

## Ringan dan request minimal

- Ukur bundle halaman utama, jumlah request awal, payload API, polling/refresh, dan aset gambar/WebP untuk landing, login/register, dashboard member, Dompet, eBook, Help/chat, panel korporat, materi marketing, panel keuangan, dan pratinjau publik.
- Cari request berulang, polling terlalu sering, data yang dimuat sebelum dibutuhkan, komponen client yang seharusnya server, dan aset yang terlalu besar.
- Periksa cache yang aman: data publik, cover/halaman eBook, materi marketing, dan data yang tidak boleh di-cache karena uang/role.
- Nilai peringatan pola dinamis `src/lib/ebook-pages.ts:94` dan dampaknya ke build/runtime.
- Beri rekomendasi penghematan request/payload yang paling berdampak tanpa mengorbankan keamanan atau pengalaman member.

## Clean code dan dokumentasi

- Cari kode mati, duplikasi helper/label/validasi, file terlalu besar, fungsi terlalu panjang, penamaan membingungkan, dan logika bisnis yang tersebar.
- Periksa konsistensi error/toast Bahasa Indonesia, label UI, dan pemisahan role di backend.
- Periksa dokumentasi status/README/ceklist deploy apakah masih sesuai kode sesudah upgrade Next 16/Zod 4 dan fitur terbaru.
- Periksa test: area kritis yang belum ter-cover, test rapuh, dan test yang bergantung database utama.

## Laporan wajib

- Ringkasan kesiapan backend/database/ringan/clean.
- Temuan kritis/mayor/minor dengan bukti file/query/ukuran/waktu, dampak, dan rekomendasi.
- Daftar perbaikan yang disarankan berurutan dari dampak terbesar dan usaha terkecil.
- Hal yang belum terverifikasi.
- Konfirmasi tidak ada kode aplikasi, pending changes, database utama, commit, push, atau deploy yang diubah.
