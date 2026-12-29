# Dashboard Tugas Terpadu Admin — Arunika

Dokumen ini menjelaskan implementasi dashboard tugas terpadu harian tim admin (`/corporate/tasks` dan `GET /api/corporate/tasks`) berdasarkan rekomendasi [LAPORAN.md](file:///d:/project-code/www/arunika/docs/audit-operasional-admin-2026-12-30/LAPORAN.md).

## Fitur Utama
1. **Ringkasan Lintas Halaman dalam Satu Layar**:
   - **Verifikasi Deposit Manual**: jumlah pending + umur antrean tertua (`/corporate/finance?kind=DEPOSIT&status=PENDING`).
   - **Antrean WD & Maker-Checker**: jumlah WD menunggu pemeriksa ke-1 (`firstCheckedById = null`) vs ke-2 (`FIRST_CHECKED`) + umur tertua (`/corporate/finance?kind=WITHDRAWAL&status=PENDING`).
   - **Chat Bantuan & Tiket Prioritas**: tiket belum dibaca + prioritas tinggi (`/corporate/chat`).
   - **Persetujuan & Worker Promosi**: batch/WD menunggu persetujuan kedua + sub-batch gagal (`/corporate/promo`).
   - **Permintaan Anonimisasi Akun**: jumlah tiket permintaan privasi aktif (`/corporate/chat`).
   - **Snapshot Kas & Rekonsiliasi**: kesegaran snapshot kas bank riil, rasio kas, dan status rekonsiliasi (`/corporate/finance`).
2. **Isolasi Role Ketat (`COMPANY_MAIN` / `ADMIN_MEMBER` / `DEVELOPER`)**:
   - `COMPANY_MAIN` hanya melihat indikator perusahaan & antrean umum (tidak melihat `walletVsLedgerDiff` Developer, tidak melihat saldo pengembang, dan tidak melihat kartu operasional khusus admin/promo).
   - `DEVELOPER` dan `ADMIN_MEMBER` melihat kartu operasional lengkap; `walletVsLedgerDiff` hanya dikirim ke `DEVELOPER`.
3. **Ringan & Tanpa Polling Otomatis**:
   - Query agregat ringan sekali muat dengan tombol **Muat Ulang Ringkasan** manual.
