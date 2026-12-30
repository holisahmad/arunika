# Audit Regresi Menyeluruh 20 Pending Changes Perbaikan Temuan Owner & Kesiapan Presentasi/Deploy — Arunika

- **Tanggal**: 30 Desember 2026
- **Sifat Audit**: *Read-only* terhadap seluruh kode aplikasi existing dan database utama (tidak ada modifikasi kode, tidak ada `commit`, `push`, atau `deploy`).
- **Laporan Hasil**: `docs/audit-regresi-temuan-owner-2026-12-30/LAPORAN.md`

---

## 1. Ruang Lingkup 20 Pending Changes yang Diaudit
1. **Skema & Baseline Migrasi**: `prisma/schema.prisma`, `prisma/migrations/0001_baseline/migration.sql` (`transferProofUrl`, `transferProofHash` pada `Withdrawal`).
2. **Formatter Aman & Perbaikan `RpNaN`**: `src/lib/ui-labels.ts` (`formatRupiahSafe`), `src/app/corporate/promo/page.tsx` (`totalEstimatedCost`), `src/app/corporate/finance/page.tsx`, `src/app/corporate/page.tsx`, `src/app/corporate/chat/page.tsx`.
3. **Riwayat Deposit, WD, & Bukti Transfer WD**: `src/app/api/deposits/route.ts`, `src/app/api/member/dashboard/route.ts`, `src/app/api/withdrawals/route.ts`, `src/app/api/withdrawals/[id]/review/route.ts`, `src/app/api/withdrawals/proof/[file]/route.ts`, `src/components/ConfirmDialog.tsx`, `src/components/dashboard/DepositTab.tsx`, `src/components/dashboard/WalletTab.tsx`, `src/components/dashboard/types.ts`.
4. **Test & Dokumentasi**: `tests/ui-labels.test.mjs`, `docs/ARUNIKA-AUDIT-TEMUAN-OWNER-RIWAYAT-TRANSAKSI.md`, `docs/ARUNIKA-PERBAIKAN-TEMUAN-OWNER.md`, `docs/audit-temuan-owner-2026-12-30/`.

---

## 2. Daftar Pemeriksaan Audit
1. Pemeriksaan `git status`, `git diff --stat`, kelayakan file untuk commit, dan *secret scan* tanpa mencetak nilai rahasia.
2. Verifikasi `prisma migrate diff` pada database kosong terisolasi (`0` drift terhadap `prisma/schema.prisma`).
3. Verifikasi `npm run typecheck`, `npm test` (seluruh test suite), dan `npm run build`.
4. Audit keamanan endpoint bukti transfer WD (`/api/withdrawals/proof/[file]`): *path traversal*, validasi ekstensi `.webp`, autentikasi (`401`), dan matriks IDOR lintas role (`MEMBER` lain `403`, `COMPANY_MAIN` `403`, pemilik `200`, `ADMIN_MEMBER`/`DEVELOPER` `200`).
5. Audit isolasi role `COMPANY_MAIN` pada `/api/corporate/finance` (tidak membocorkan `activationFee`, `uniqueCode`, `developerFee`, `developerBalance`, maupun `proofImageUrl`).
6. Audit formatter `formatRupiahSafe`, ekspor CSV pribadi (`WalletTab.tsx` — proteksi *CSV formula injection*), banner konfigurasi awal (`/corporate`), dan cakupan backup `storage/wd-proofs/` (`scripts/backup-arunika.mjs`).
7. Audit visual Headless Chrome `414x896` dan `1440x900` di semua halaman utama (publik, member, korporat) + verifikasi sinkronisasi paket presentasi `D:\arunika-screenshot-owner-presentasi-2026-12-30.zip`.
8. Inventarisasi fitur yang sengaja nonaktif (*placeholder* / belum dikonfigurasi produksi) serta gerbang deploy terbuka (`docs/ARUNIKA-GERBANG-DEPLOY.md`).
