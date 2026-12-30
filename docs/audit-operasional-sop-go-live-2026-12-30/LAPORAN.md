# Laporan Audit Operasional & SOP Go-Live — Arunika

- **Tanggal**: 30 Desember 2026
- **Acuan**: `docs/ARUNIKA-AUDIT-OPERASIONAL-SOP-GO-LIVE.md`
- **Putusan**: **Seluruh Fitur Operasional Selaras dengan SOP**; gap dokumentasi operasional ditutup melalui `docs/ARUNIKA-RUNBOOK-OPERASIONAL.md` dan pembaruan `docs/ARUNIKA-GERBANG-DEPLOY.md` (tidak ada perubahan kode aplikasi yang diperlukan).

---

## 1. Klasifikasi Temuan

| Tingkat | ID | Temuan & Status |
| --- | --- | --- |
| **Kritis** | — | **0 temuan.** Seluruh kontrol kritikal (maker-checker >= Rp2.000.000, rekonsiliasi Rp0, freeze `BEKUKAN`, refund `GATEWAY_FAILED`, cooldown unlock 24 jam, IDOR bukti deposit/WD) sudah aktif di kode dan teruji. |
| **Mayor** | **M1** | *(Diperbaiki langsung)* **Belum tersedia satu dokumen Runbook Operasional Harian & Insiden terpadu** yang menggabungkan SOP admin/keuangan terbaru (termasuk unggah bukti transfer WD, SLA chat, snapshot kas, worker Member Promosi, backup `wd-proofs`, dan `x-request-id`). **Perbaikan**: dibuat `docs/ARUNIKA-RUNBOOK-OPERASIONAL.md`. |
| **Minor** | **m1** | *(Diperbaiki langsung)* `docs/ARUNIKA-GERBANG-DEPLOY.md` belum merujuk ke `docs/ARUNIKA-RUNBOOK-OPERASIONAL.md` serta belum menyebut cakupan `storage/wd-proofs/` dan perilaku `mustChangePassword` otomatis saat `db:seed` di produksi. **Perbaikan**: ditambahkan pada `docs/ARUNIKA-GERBANG-DEPLOY.md`. |

---

## 2. Matriks Keselarasan Fitur vs SOP

| Area Operasional | Endpoint / Halaman Nyata | Status Keselarasan |
| --- | --- | --- |
| Approve Deposit/WD & Bukti WD | `/corporate`, `/corporate/finance`, `/api/withdrawals/[id]/review`, `/api/withdrawals/proof/[file]` | Selaras penuh (WebP, SHA-256, IDOR 401/403). |
| Maker-Checker `>= Rp2.000.000` | `evaluateWithdrawalApprovalStep` (`ADMIN_MEMBER`/`DEVELOPER` berbeda) | Selaras penuh & teruji. |
| Snapshot Kas & Rekonsiliasi `Rp0` | `/corporate/finance`, `evaluateCashCoverageRatio`, `computeFinanceReconciliation` | Selaras penuh (`1,15x` Aman, `1,05x` Waspada, `<1,05x` Kritis, basi `>24j`). |
| Freeze / Maintenance | `/api/admin/controls`, `validateCriticalConfirmWord` (`BEKUKAN`) | Selaras penuh & tercatat di `AuditLog`. |
| Gagal WD Gateway / Tolak | `/api/webhooks/xendit`, `wallet-service.ts` | Saldo otomatis dikembalikan saat gagal/ditolak. |
| Reset Password & Mode Bantuan | `/api/admin/controls`, `mustChangePassword`, cookie `Secure` | Selaras penuh (*read-only* saat Mode Bantuan). |
| Unlock Rekening & Cooldown 24j | `/api/admin/controls`, `isBankCooldownActive` | Wajib bukti & cooldown 24 jam aktif. |
| Chat SLA & Dashboard Tugas | `/corporate/tasks`, `/corporate/chat` | Prioritas `Tinggi` (`>= 6 jam` / kategori kritis) terkelompok otomatis. |
| Member Promosi | `/corporate/promo`, `/api/corporate/promo` | Batas 10%, auto-split `<=25`, `summaryOnly`, `PROMO_RETURN`. |
| Backup, Health & Observability | `scripts/backup-arunika.mjs`, `/api/health`, `src/lib/observability.ts` | AES-256-GCM, SHA-256, `x-request-id`, redaksi secret, alert opsional. |

---

## 3. Keputusan yang Masih Menunggu Owner
1. Penunjukan personil & jadwal shift piket harian (`ADMIN_MEMBER`, `DEVELOPER`, `COMPANY_MAIN`, `CONSULTANT`).
2. Penerima alert webhook (`OPS_ALERT_WEBHOOK_URL` & `BACKUP_ALERT_WEBHOOK_URL`) dan lokasi penyimpanan backup off-server.
3. Tanggal/jam go-live serta persetujuan ceklis akhir di `docs/ARUNIKA-GERBANG-DEPLOY.md`.
