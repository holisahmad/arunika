# Audit Operasional & SOP Go-Live — Arunika

- **Tanggal**: 30 Desember 2026
- **Fase**: Fase 3 Audit Terakhir
- **Laporan Hasil**: `docs/audit-operasional-sop-go-live-2026-12-30/LAPORAN.md`
- **Runbook Dihasilkan**: `docs/ARUNIKA-RUNBOOK-OPERASIONAL.md`

---

## 1. Ruang Lingkup Audit
Memeriksa keselarasan fitur aplikasi aktual terhadap SOP harian dan prosedur go-live pada 14 area:
1. Approve deposit/WD (manual & gateway QRIS/VA) + bukti transfer WD + riwayat transaksi.
2. Maker-checker WD `>= Rp2.000.000` (dua pemeriksa berbeda).
3. Snapshot kas bank riil & ambang indikator kas (`1,15x` / `1,05x`, basi `> 24 jam`).
4. Rekonsiliasi wallet-ledger (`Selisih Rp0`).
5. Kontrol freeze/maintenance (`FREEZE_*`, kata konfirmasi `BEKUKAN`).
6. Refund / gagal WD (`GATEWAY_FAILED` otomatis & penolakan manual).
7. Reset password bantuan (`ARN-XXXX-XXXX`, WA, `mustChangePassword`) & Mode Bantuan (*read-only*).
8. Buka kunci rekening berbukti + cooldown WD 24 jam.
9. Dashboard tugas terpadu (`/corporate/tasks`) & SLA/eskalasi chat (`/corporate/chat`).
10. Member Promosi (batas 10%, auto-split, worker, `PROMO_RETURN`).
11. Backup-restore terenkripsi (`scripts/backup-arunika.mjs`, termasuk `storage/wd-proofs/`).
12. Insiden keamanan (IDOR, lockout, anonimisasi, audit log).
13. Observability & alert (`/api/health`, `x-request-id`, logger JSON terredaksi, `OPS_ALERT_WEBHOOK_URL`).
14. Gerbang go/no-go dan rollback (`docs/ARUNIKA-GERBANG-DEPLOY.md`).
