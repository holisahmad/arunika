# Audit Visual & Performa Request-Minimal — Arunika

- **Tanggal**: 30 Desember 2026
- **Metode**: Audit read-only menggunakan server Next.js terisolasi (`next start -p 3107`), database PostgreSQL terisolasi (`arunika_audit_perf`, di-DROP setelah audit), dan Chrome Headless lokal via Chrome DevTools Protocol (CDP) tanpa menambah dependency baru dan tanpa mengubah kode aplikasi atau database utama.
- **Viewport Uji**: `414x896` (Mobile) dan `1440x900` (Desktop).
- **Halaman Uji (12 rute × 2 viewport = 24 skenario)**:
  - Publik (guest): `/`, `/login`, `/register`, `/ketentuan`, `/help`
  - Member (`perfmember1`): `/marketing`, `/dashboard`, `/ebooks`
  - Korporat (`developer`): `/corporate`, `/corporate/finance`, `/corporate/tasks`, `/corporate/promo`
- **Laporan Hasil & Bukti**: `docs/audit-visual-performa-2026-12-30/LAPORAN.md` beserta 20 screenshot PNG (`414x896` & `1440x900`) dan `metrics.json`.
