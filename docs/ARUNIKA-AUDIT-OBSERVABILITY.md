# Audit Observability — Arunika

- **Tanggal**: 30 Desember 2026
- **Mode**: *Read-only* terhadap kode aplikasi, dokumen existing, dan database utama. Seluruh simulasi dijalankan pada server & database terisolasi (`arunika_audit_obs` pada port `3110` dan server simulasi DB-down pada port `3111`), lalu dihentikan & di-DROP setelah audit.
- **Ruang Lingkup**:
  1. Logging server, API, worker, gateway, backup, & email adapter (struktur JSON, `requestId`/korelasi, redaksi PII/secret).
  2. Error handling API & batas error UI (`error.tsx`, `not-found.tsx`, `global-error.tsx`).
  3. `/api/health` (`200` vs `503`), `AuditLog`, dan Dashboard Tugas Admin (`/corporate/tasks`).
  4. Alert eksternal, log rotation, metrik latensi/error rate ringan, kesiapan error-tracking opsional (`SENTRY_DSN`), dan runbook insiden.
- **Laporan Hasil**: `docs/audit-observability-2026-12-30/LAPORAN.md`
