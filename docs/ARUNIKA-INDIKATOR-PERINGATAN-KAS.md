# Indikator Peringatan Dini Kas & Kewajiban FIFO — Arunika

Dokumen ini menjelaskan implementasi indikator peringatan dini kas di Panel Keuangan (`/corporate/finance` dan `/api/corporate/finance`) berdasarkan hasil audit [LAPORAN.md](file:///d:/project-code/www/arunika/docs/audit-keberlanjutan-kas-fifo-2026-12-29/LAPORAN.md).

## Komponen Utama
1. **Snapshot Kas Bank Riil Teraudit (`REAL_BANK_CASH_SNAPSHOT`)**:
   - Disimpan di `SystemSetting` tanpa mengubah `LedgerTransaction` atau saldo wallet.
   - Hanya `DEVELOPER` dan `ADMIN_MEMBER` yang dapat menginput/memperbarui via `POST /api/corporate/finance`; setiap pembaruan dicatat ke `AuditLog` (`REAL_BANK_CASH_SNAPSHOT_UPDATED`).
   - `COMPANY_MAIN` dan `MEMBER` ditolak HTTP `403` jika mencoba mengubah snapshot.
2. **Rasio Kas Bank Riil vs Kewajiban Siap WD (`src/lib/cash-health.ts`)**:
   - **Aman**: `>= 1,15x`
   - **Waspada**: `1,05x` sampai `< 1,15x`
   - **Kritis**: `< 1,05x` (menampilkan peringatan tegas untuk menunda penarikan kas perusahaan/dividen dan batch promosi baru)
3. **Umur Snapshot & Peringatan Basi**:
   - Snapshot yang berumur `> 24 jam` atau belum diisi otomatis ditandai basi agar admin segera memverifikasi ulang saldo bank riil.
4. **Porsi Posisi Promosi Tahap 1**:
   - Memantau persentase slot Tahap 1 yang belum penuh milik akun `PROMO` dengan peringatan otomatis pada `>= 30%`.
5. **Isolasi Role (`COMPANY_MAIN`)**:
   - Untuk `COMPANY_MAIN`, `withdrawableLiability` hanya menghitung saldo member/konsultan + `withdrawal.PENDING` non-developer (tidak membocorkan `developerBalance`).
