# Audit Skala Dataset Besar, Jaringan Lambat, & Reader eBook — Arunika

- **Tanggal**: 30 Desember 2026
- **Metode**: Audit *read-only* terhadap kode aplikasi dan database utama. Seluruh pengujian dijalankan pada database PostgreSQL terisolasi (`arunika_audit_scale`) dan server produksi lokal (`next start -p 3108`), lalu database & proses uji dibersihkan setelah selesai.
- **Skala Uji Sintetis**:
  - Tahap 1: `1.000` member sintetis + wallet + cycle + slot + deposit + WD + ledger + 200 tiket + 500 progres eBook.
  - Tahap 2: `10.000` member sintetis (`10.004` total user di `arunika_audit_scale`) beserta `10.000` slot, deposit, WD, ledger, `2.000` tiket, dan `5.000` progres eBook.
- **Simulasi Jaringan Lambat & Reader**: Chrome Headless (`414x896`) dengan throttling jaringan setara Slow 4G/3G (`400 ms` RTT, `~500 Kbps` download, `~250 Kbps` upload) pada `/`, `/login`, `/dashboard`, `/corporate/tasks`, dan `/ebooks/scale-ebook-1/read` (`114` halaman WebP).
- **Laporan Hasil**: `docs/audit-skala-jaringan-reader-2026-12-30/LAPORAN.md`
