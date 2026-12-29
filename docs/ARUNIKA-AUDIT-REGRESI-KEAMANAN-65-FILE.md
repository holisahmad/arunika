# Audit Regresi & Keamanan 65 Perubahan Lokal Sejak Commit `be13ed2` — Arunika

- **Tanggal**: 30 Desember 2026
- **Basis Perbandingan**: Commit `be13ed2` (`git status --short`, `git diff --stat be13ed2`, `git ls-files --others --exclude-standard`)
- **Mode**: Read-only terhadap kode aplikasi & database utama; uji E2E & migrasi hanya dijalankan pada database terisolasi (`arunika_audit_65`) lalu dibersihkan.
- **Laporan Hasil**: `docs/audit-regresi-keamanan-65-file-2026-12-30/LAPORAN.md`

---

## Ruang Lingkup Pemeriksaan

1. **Kelayakan & Kebersihan Git (65 file)**: 21 file termodifikasi (`M`) dan 44 file baru (`??`), memastikan tidak ada `.env`, kredensial, token, storage upload, database lokal, `backups/`, atau cache build yang ikut ter-track.
2. **Pemindaian Secret**: Memindai seluruh file teks perubahan terhadap pola key produksi (`sk_live_`, `pk_live_`, `xnd_production_`, `AIza`, `ghp_`, `PRIVATE KEY`, hardcoded `password`/`jwt_secret`) tanpa mencetak nilai secret.
3. **Sinkronisasi Skema Prisma & Baseline Migration**: Membandingkan hasil eksekusi `prisma/migrations/0001_baseline/migration.sql` pada database kosong `arunika_audit_65` terhadap `prisma/schema.prisma` menggunakan `prisma migrate diff`.
4. **Authz, IDOR, & Isolasi Role Endpoint Baru**:
   - `GET /api/profile/export`
   - `POST /api/profile/anonymize-request`
   - `POST /api/admin/controls` (`ADMIN_ANONYMIZE_USER`)
   - `GET /api/corporate/tasks`
   - `GET` & `POST /api/corporate/finance` (snapshot kas bank riil)
   - `GET /api/notifications` & `POST /api/notifications/read`
   - `PATCH /api/profile` (preferensi opt-out notifikasi)
5. **Keamanan Skrip Backup (`scripts/backup-arunika.mjs`)**: Cek `shell: false` pada `spawn`, manajemen `BACKUP_ENCRYPTION_KEY`, `dry-run`, dan risiko path/quoting.
6. **Regresi & E2E Smoke Lintas Role**: `npm run typecheck`, `npm test` (118 test), `npm run build`, dan uji HTTP nyata lintas role (`Guest`, `MEMBER`, `COMPANY_MAIN`, `ADMIN_MEMBER`, `DEVELOPER`) pada database terisolasi `arunika_audit_65` termasuk rekonsiliasi saldo `Rp0`.
7. **Visual Spot-Check**: Pengujian ketersediaan Chrome DevTools pada viewport `414x896` & `1440x900`.
