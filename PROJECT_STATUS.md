# PROJECT_STATUS — Pelacak Status Proyek ARUNIKA

> **Terakhir Diperbarui:** 30 Desember 2026  
> **Repositori:** https://github.com/holisahmad/arunika  
> **Status Aktif:** Seluruh Fase Implementasi, Gateway Xendit, Anti-Fraud & Maker-Checker, Member Promosi + Worker, Operasional Kas/Privasi/Tugas/Backup/Notifikasi, serta Audit Visual/Skala/Ketentuan Selesai (Siap Review Pra-Deploy — Belum Deploy)

| Fase / Area | Status | Ringkasan Hasil |
|---|---|---|
| **Fase 1–7 & Verifikasi Lintas Halaman** | Selesai | Auth fail-closed, Dashboard, Deposit/WD FIFO, Profil/Lock Rekening, eBook WebP watermark, Help/Chat Admin 3-kolom, Panel Korporat RBAC |
| **Audit Keamanan & Bantuan Admin** | Selesai | Header CSP/HSTS, reset password bantuan admin 24 jam, Mode Bantuan, unlock rekening berbukti + masa tunggu WD 24 jam |
| **Pengalaman Member, Marketing, & Pratinjau eBook** | Selesai | Ringkasan perjalanan 3-poin, checklist onboarding, `/marketing` (slide, one-pager, template WA), `/preview/[token]` (maks. 15% / 7 hari) |
| **Panel Keuangan & Saldo Pengembang** | Selesai | `/corporate/finance` (filter periode, batas antrean `take: 300` + agregasi total, rekonsiliasi **Seimbang** `Rp0`, ekspor CSV), Saldo Pengembang 0% fee |
| **Anti-Fraud, Maker-Checker, & Payment Gateway Xendit** | Selesai | Blokir duplikat WA/rekening, hash bukti SHA-256, maker-checker 2 pemeriksa WD `>= Rp2.000.000`, deposit QRIS/VA & disbursement Xendit + mock lokal, biaya bank bawaan `Rp5.000` |
| **Member Promosi Perusahaan & Worker Ringan** | Selesai | `/corporate/promo` (batas anggaran kumulatif 10%, auto-split `<=25`, worker berurutan DB dengan heartbeat & stale takeover, badge Promosi, tanpa toast palsu) |
| **Indikator Kas, Privasi, Tugas Admin, Backup, & Notifikasi** | Selesai | Snapshot kas bank riil & rasio `1,15x`/`1,05x`, ekspor JSON & anonimisasi aman ledger, `/corporate/tasks`, `scripts/backup-arunika.mjs` (AES-256-GCM + SHA-256), notifikasi sinkron DB (`lastNotifSeenAt`) & adapter email opsional |
| **Upgrade, Ketentuan/Klaim, Performa/Visual, & Skala/Reader** | Selesai | Next.js `16.5.3` + Zod `4.6.7`, baseline `0001_baseline` sinkron (`0` drift), redaksi ketentuan/FAQ/marketing selaras, single-fetch notifikasi `AppShell`, target sentuh `44px`, reader `fs.promises.readFile`, uji skala `10.000` data & Slow 4G/3G |

---

## Ringkasan Verifikasi Teknis Terakhir
- **Cakupan Aplikasi**: `18` halaman (`page.tsx`) · `53` API route (`route.ts`) · `49` rute production build
- `npm run typecheck` (`tsc --noEmit`): **Lolos** (0 error)
- `npm test` (`npx tsx --test tests/*.test.mjs`): **Lolos** (**119/119** test pass pada `32` berkas)
- `npm run build` (`next build` Next.js 16.5.3 Turbopack): **Lolos**
- `prisma migrate diff` terhadap `prisma/migrations/0001_baseline/migration.sql`: **0 drift**
- **Gerbang Pra-Deploy (Menunggu Keputusan & Konfigurasi Produksi Cak Holis)**: Live Google OAuth di domain produksi, akun/rekening/QRIS resmi produksi, aktivasi kunci Xendit produksi, konfigurasi cron `scripts/backup-arunika.mjs`, serta pengisian `docs/PANDUAN-ISIAN-KEPUTUSAN-DEPLOY.md`.
