# Laporan Audit Auto-Split & Worker Ringan Member Promosi

- **Tanggal**: 29 Desember 2026
- **Mode Audit**: Read-only terhadap kode aplikasi & database utama; seluruh pengujian aktif dijalankan pada database terisolasi `arunika_audit_worker` + server Next.js terisolasi (port `3028`) + Chrome Headless (`414×896` dan `1440×900`), lalu database uji dihapus bersih.
- **Bukti Visual**:
  - `docs/audit-auto-split-worker-2026-12-29/worker-200-414x896.png`
  - `docs/audit-auto-split-worker-2026-12-29/worker-200-1440x900.png`

---

## 1. Ringkasan Hasil Uji Terisolasi (`arunika_audit_worker`)

| Skenario Uji | Hasil | Bukti Nyata |
| :--- | :--- | :--- |
| Program maksimal **200 akun** (`8 × 25`) + 1 persetujuan kedua | **Lolos** | `subBatchTotal = 8`, `processedCount = 200`, `totalActualCost = Rp111.113.655`, selesai `7.348 ms`. |
| WD Batch lintas sub-batch (`sub-batch #1` s/d `#8`) + maker-checker | **Lolos** | `grossAmount = Rp41.200.000`, `netReturned = Rp37.075.000` setelah approval kedua `admin_w`. |
| Restart server di tengah `RUNNING` + dua `RESUME_WORKER` paralel | **Lolos** | `resumedStatus = "DONE"`, `approvedDepositsNoDuplicate = 2` (0 duplikasi). |
| Pembatalan sisa program (`CANCEL_PROGRAM`) melepas reservasi 10% | **Lolos** | `usedBeforeCancel = Rp117.774.312` → `usedAfterCancel = Rp112.214.322` (dilepas `Rp5.559.990`). |
| Rekonsiliasi Keuangan & Laporan 3-View | **Lolos** | `walletVsLedgerDiff = 0`; `globalMembers (203) === organic + promo (203)`. |
| Isolasi Role (`MEMBER`, `COMPANY_MAIN`) ke `/api/corporate/promo` | **Lolos** | Keduanya ditolak HTTP `403`. |
| Polling UI saat halaman idle (worker selesai) | **Lolos** | `idlePollingRequestsIn5500ms = 0` (polling berhenti total saat idle). |
| Visual Chrome `414×896` & `1440×900` | **Lolos** | `overflowX: false`, badge `8/8 sub-batch` & progres `200/200` tampil. |

---

## 2. Temuan Audit & Risiko Operasional Sebelum Go-Live

### Kritis
- **Tidak ada temuan Kritis.** Seluruh mekanisme lock anggaran (`pg_advisory_xact_lock`), eksklusi worker (`pg_try_advisory_lock`), idempotensi deposit/slot, WD lintas sub-batch, serta rekonsiliasi `Rp0` berjalan konsisten.

### Mayor / Operasional
1. **Ketergantungan Background `setTimeout` pada `kickPromoWorkerAsync()` (`src/lib/promo-service.ts`)**
   - **Bukti**: `CREATE_BATCH`, `APPROVE_BATCH_SECOND`, dan `GET /api/corporate/promo` memanggil `kickPromoWorkerAsync()` (`setTimeout(..., 10)`). Pada server Node persisten (`next start` / VPS / PM2) seluruh 200 akun selesai dalam ~7,3 detik, namun pada platform *serverless* murni proses background dapat terhenti setelah HTTP response dikirim; pemulihan baru berjalan saat halaman `/corporate/promo` dibuka lagi atau `RESUME_WORKER` dipanggil.
   - **Rekomendasi**: Jalankan produksi pada Node.js server persisten (atau tambahkan `after()` / endpoint cron internal ringan bila memakai serverless).

2. **`CANCEL_PROGRAM` Tidak Mengubah Sub-Batch yang Masih `RUNNING` (`src/lib/promo-service.ts`)**
   - **Bukti**: `cancelPromoProgram` membatalkan sub-batch dengan `workerStatus IN ('PENDING_APPROVAL', 'QUEUED', 'FAILED')`, namun melewati sub-batch yang masih `RUNNING`.
   - **Rekomendasi**: Jika ada sub-batch `RUNNING` basi akibat proses mati mendadak, jalankan resume terlebih dahulu (melalui reload `/corporate/promo`) sebelum membatalkan sisa program.

### Minor
3. **Payload Polling Penuh Saat Worker Aktif (`GET /api/corporate/promo`)**: Saat terdapat program `QUEUED`/`RUNNING`, interval `2.5s` memuat ulang daftar akun dan seluruh konteks selain status progres; untuk beban sangat rendah dapat dipertimbangkan mode ringkas `?summaryOnly=1`.
4. **Tidak Ada Auto-Stale Timeout untuk Status `RUNNING`**: Jika koneksi database hang tanpa putus, belum ada batas waktu otomatis (mis. `> 15 menit`) untuk menandai `RUNNING` sebagai gagal agar admin dapat langsung retry.
5. **Visibilitas `ADMIN_MEMBER`**: Di `/corporate/promo`, `ADMIN_MEMBER` hanya melihat antrean `PENDING_SECOND_APPROVAL`, bukan riwayat sub-batch (sesuai isolasi, namun perlu dicatat pada SOP operasional).
