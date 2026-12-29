# Audit Aksesibilitas dan Pengalaman Perangkat Nyata Arunika

Tanggal: 2026-12-29
Sifat: audit saja. Jangan mengubah kode aplikasi, database utama, pending changes, commit, push, atau deploy.

## Tujuan

Memastikan Arunika nyaman dipakai member kurang paham teknologi, pengguna HP layar kecil, pengguna keyboard, pembaca layar, mode gerak dikurangi, dan jaringan lambat, tanpa menambah beban server.

## Cakupan

- Halaman publik: landing, referral, login, register, ketentuan, bantuan, pratinjau eBook.
- Member: Beranda, Jaringan, Dompet/WD, Deposit manual/QRIS/VA, eBook katalog/reader, Profil, Help/chat, Materi & Promosi.
- Korporat: Panel Korporat, Panel Keuangan, antrean deposit/WD gateway, pengaturan biaya bank, direktori member, Bantu Reset Password, Mode Bantuan, ruang chat admin, kelola eBook.
- Viewport: 360x740, 414x896, 768x1024, 1440x900.
- Zoom teks 200%, keyboard saja, fokus terlihat, urutan Tab, Escape menutup dialog, dialog mengembalikan fokus.
- Label form, aria-label tombol ikon, alt gambar, heading berurutan, landmark, status/toast diumumkan pembaca layar.
- Kontras teks merah/putih/abu, target sentuh minimal 44px, jarak tombol berbahaya.
- prefers-reduced-motion, animasi parallax, loading skeleton, pesan error Bahasa Indonesia.
- Jaringan lambat dan offline singkat: halaman tidak putih kosong, tombol tidak dobel kirim, status pembayaran/WD jelas.
- HP Android Chrome: keyboard virtual tidak menutup tombol penting, bottom navigation tidak menutup konten, safe-area.

## Metode

- Server dan database terisolasi bila perlu login; jangan mengubah database utama.
- Uji keyboard nyata dan inspeksi aksesibilitas browser.
- Screenshot temuan penting mobile dan desktop.
- Catat temuan kritis/mayor/minor, halaman, langkah reproduksi, dampak member, rekomendasi perbaikan ringan.
- Pisahkan yang terbukti, yang hanya inspeksi kode, dan yang belum terverifikasi perangkat fisik.
- Laporan ke `docs/audit-aksesibilitas-perangkat-nyata-2026-12-29/LAPORAN.md`.
- Jangan commit/push/deploy.
