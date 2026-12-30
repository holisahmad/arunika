# Audit Beban Konkurensi Single-Instance — Arunika

- **Tanggal**: 30 Desember 2026
- **Fase**: Fase 4 Audit Terakhir
- **Sifat Audit**: *Read-only* terhadap kode aplikasi existing dan database utama (uji beban dijalankan pada database & server terisolasi lalu dibersihkan).
- **Laporan Hasil**: `docs/audit-beban-konkurensi-2026-12-30/LAPORAN.md`

---

## 1. Ruang Lingkup Audit
1. **Uji Beban Bertahap (`50 / 100 / 250 / 500` Request Bersamaan)** pada satu instance `next start`:
   - Endpoint publik: `GET /r/[username]`, `GET /api/health`
   - Endpoint member & polling: `GET /api/member/dashboard`, `GET /api/notifications`, `GET /api/tickets?checkSince=...`
   - Endpoint korporat: `GET /api/corporate/finance`, `GET /api/corporate/tasks`, `GET /api/corporate/promo?summaryOnly=1`
2. **Uji Race Condition & Idempotensi Transaksi**:
   - Dua persetujuan deposit bersamaan memperebutkan posisi Tahap 1 terakhir.
   - Lima pengajuan WD bersamaan pada saldo yang sama (`REFERRAL`).
   - Lima permintaan pembuatan batch Member Promosi bersamaan dengan `idempotencyKey` identik.
3. **Metrik yang Diukur**:
   - Tingkat error (`4xx`, `5xx`, `netErr`)
   - Latensi `p50`, `p95`, `p99` (ms)
   - Ukuran rata-rata payload (byte)
   - Konsumsi memori proses Node.js (`WorkingSet64` / RSS)
   - Rekonsiliasi `Wallet vs Ledger` (`Selisih Rp0`) & cek visual singkat `414x896` serta `1440x900`.
