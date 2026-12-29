# Laporan Audit E2E Tahap 2–3, Auto-Reset, dan Race FIFO

Tanggal: 2026-12-29

## 1. Lingkungan Audit & Pembersihan

- **Database terisolasi**: `arunika_audit_tahap_race` (PostgreSQL 17 lokal port `5436`, schema `prisma migrate diff --from-empty`).
- **Server terisolasi**: `node node_modules/next/dist/bin/next start -p 3014 -H 127.0.0.1` (Next.js 16.5.3).
- **Pembersihan**: server uji dihentikan dan database `arunika_audit_tahap_race` telah dihapus (`DROP DATABASE ... WITH (FORCE)`). Database utama dan kode aplikasi tidak diubah.
- **Skrip & Evidence**:
  - `docs/audit-e2e-tahap-race-fifo-2026-12-29/run-audit.mjs`
  - `docs/audit-e2e-tahap-race-fifo-2026-12-29/evidence.json`

---

## 2. Ringkasan Hasil Per Skenario (E2E HTTP Nyata)

### Skenario 1 — Tahap 2 menuju Tahap 3
- **Setup**: `aud_member_a` (Tahap 2 aktif, 4/5 slot terisi, `stage2RefCount = 1`, saldo awal siklus `Rp500.000` siap WD + `Rp500.000` terkunci) dan `aud_a_ch2_5` (Tahap 1 aktif, 4/5 slot terisi, `stage1RefCount = 1`).
- **Uji 1 (5 slot terpenuhi, 1 referral — belum memenuhi syarat 2 referral)**:
  - `aud_ref_a_trig` mengajukan deposit (`POST /api/deposits` -> `200`) dan disetujui Admin (`POST /api/deposits/[id]/review` -> `200`).
  - `aud_a_ch2_5` naik ke Tahap 2 dan mengisi slot ke-5 `aud_member_a`.
  - Status `aud_member_a`: `STAGE_2_QUALIFIED` (`currentStage: 2`, tidak langsung naik ke Tahap 3).
  - Saldo `aud_member_a`: `cycleWithdrawableBalance` naik `+Rp2.500.000` (menjadi `Rp3.000.000`), `lockedStageBalance` naik `+Rp2.500.000` (menjadi `Rp3.000.000`).
- **Uji 2 (Referral ke-2 disetujui via HTTP)**:
  - `aud_ref_a_2` (dengan `referredById = aud_member_a`) deposit & disetujui (`200`).
  - `aud_member_a` otomatis naik ke `STAGE_3_ACTIVE` (`currentStage: 3`, `stage2RefCount: 2`), alokasi eBook menjadi `50` judul, dan `/api/member/dashboard` mengembalikan `activeCycle.currentStage: 3`.

### Skenario 2 — Tahap 3 Selesai, Auto-Reset, Syarat WD & Reaktivasi
- **Setup**: `aud_member_b` (Tahap 3 aktif, 4/5 slot terisi, `stage3RefCount = 4`, saldo awal siklus `Rp3.000.000` siap WD + `Rp3.000.000` terkunci).
- **Uji 1 (5 slot Tahap 3 terpenuhi & Auto-Reset)**:
  - Deposit pemicu disetujui via HTTP -> child Tahap 2 naik ke Tahap 3 dan mengisi slot ke-5 `aud_member_b`.
  - `cycleNumber: 1` berubah menjadi `STAGE_3_COMPLETED` (`completedAt` terisi), dan otomatis tercipta `cycleNumber: 2` berstatus `RESET_AWAITING_DEPOSIT` (`currentStage: 0`).
  - Saldo `aud_member_b`: `cycleWithdrawableBalance` naik `+Rp12.500.000` menjadi `Rp15.500.000`, `lockedStageBalance` tetap `Rp3.000.000`.
- **Uji 2 (Syarat WD Tahap 3 sebelum memenuhi 5 referral)**:
  - `POST /api/withdrawals` (`sourceType: "CYCLE"`, `grossAmount: 1000000`) saat `stage3RefCount === 4` ditolak dengan HTTP `400`: `"Syarat WD Tahap 3: minimal 5 referral Tahap 1."` (sesuai aturan).
- **Uji 3 (Referral ke-5 pasca Auto-Reset — DITEMUKAN BUG KRITIS)**:
  - `aud_ref_b_5` (`referredById = aud_member_b`) mengajukan deposit dan disetujui (`200`).
  - Saat `aud_member_b` mengajukan `POST /api/withdrawals` (`CYCLE`) setelah referral ke-5 disetujui, server **tetap menolak (`400`: `"Syarat WD Tahap 3: minimal 5 referral Tahap 1."`)**! (Detail di bagian Temuan #1).
- **Uji 4 (Deposit Reaktivasi Siklus 2)**:
  - `aud_member_b` mengirim deposit reaktivasi (`POST /api/deposits` -> `200`) dan disetujui Admin (`200`).
  - `cycleNumber: 2` langsung aktif ke `STAGE_1_ACTIVE` (`currentStage: 1`), sementara `cycleNumber: 1` tetap `STAGE_3_COMPLETED`.

### Skenario 3 — Race Konkuren Slot FIFO Terakhir (3 Putaran)
- Untuk 3 putaran berturut-turut, parent disiapkan dengan tepat 1 slot tersisa (`childrenCount = 4, isFull = false`), lalu 2 `POST /api/deposits/[id]/review` dijalankan konkuren via `Promise.all`:
  - **Putaran 1**: kedua HTTP `200`, `parentChildrenCount = 5`, `parentIsFull = true`, `actualChildRows = 1` (slot lain masuk antrean berikutnya), `parentWithdrawable = Rp1.000.000`.
  - **Putaran 2**: kedua HTTP `200`, `parentChildrenCount = 5`, `parentIsFull = true`, `actualChildRows = 1`, `parentWithdrawable = Rp1.000.000`.
  - **Putaran 3**: kedua HTTP `200`, `parentChildrenCount = 5`, `parentIsFull = true`, `actualChildRows = 1`, `parentWithdrawable = Rp1.000.000`.
- Tidak ada parent melebihi 5 child, tidak ada slot ganda, tidak ada bonus ganda.

### Skenario 4 — Rekonsiliasi & Isolasi Role
- `overfullSlots`: `0`, `negativeWallets`: `0`.
- `COMPANY_MAIN` pada `/api/corporate/finance`: `depositUniqueCodeTotal` = `false` (tidak ada), `depositActivationTotal` = `false` (tidak ada).
- `DEVELOPER` pada `/api/corporate/finance`: `reconciliation.statusLabel` mengembalikan `"Selisih"` dengan `walletVsLedgerDiff: 2636` (Detail di bagian Temuan #2).

---

## 3. Temuan Audit

### [KRITIS] Temuan #1 — Deadlock WD Siklus Tahap 3 Jika Referral ke-5 Masuk Setelah Auto-Reset
- **Bukti**: Pada Skenario 2, `aud_member_b` menyelesaikan Tahap 3 dengan `stage3RefCount = 4` -> otomatis reset ke `Cycle 2` (`RESET_AWAITING_DEPOSIT`, `currentStage: 0`). Setelah referral ke-5 (`aud_ref_b_5`) disetujui via HTTP, `POST /api/withdrawals` (`CYCLE`) masih ditolak `400` (`"Syarat WD Tahap 3: minimal 5 referral Tahap 1."`).
- **Dampak**: Member yang lebih dulu terisi 5 slot Tahap 3 lalu auto-reset sebelum genap 5 referral Tahap 3 tidak akan pernah bisa mencairkan bonus siklus `Rp12.500.000` meskipun ia terus mengajak referral baru sesudah reset.
- **Akar Masalah**:
  - `src/lib/matrix-engine.ts` (`approveDepositAndPlaceSlot`, baris ~360–373) mengambil `refCycle` terbaru (`orderBy: { cycleNumber: "desc" }`) yaitu `Cycle 2` yang berstatus `RESET_AWAITING_DEPOSIT` (`currentStage: 0`), lalu hanya menginkremen `stage3RefCount` jika `refCycle.currentStage >= 3` (`false`).
  - Sementara `src/lib/wallet-service.ts` (baris ~94–103) saat `latestCycle.status === "RESET_AWAITING_DEPOSIT"` memeriksa `prevCycle.stage3RefCount` (`Cycle 1`, yang tetap `4`).
- **Rekomendasi Perbaikan**: Saat referral baru terverifikasi pada kondisi `refCycle.status === "RESET_AWAITING_DEPOSIT"` (atau bila `prevCycle` berstatus `STAGE_3_COMPLETED` dengan `stage3RefCount < 5`), ikut inkremen `stage3RefCount` pada `prevCycle` (atau izinkan pemenuhan syarat referral Tahap 3 dari `prevCycle` / referral baru pasca-reset) agar saldo `Rp12.500.000` tidak terkunci permanen.

### [MAYOR] Temuan #2 — False Positive `Selisih` pada Rekonsiliasi Ledger Panel Keuangan (`walletVsLedgerDiff = jumlah kode unik`)
- **Bukti**: Pada Skenario 4, seluruh transaksi berjalan lewat jalur normal tanpa mutasi manual, `overfullSlots = 0`, `negativeWallets = 0`, `wdMathDiff = 0`, `depositComponentDiff = 0`, namun `walletVsLedgerDiff` bernilai `2636` — persis sama dengan total `uniqueCode` dari seluruh deposit disetujui (`101+102+201+202+203+302+303+304+305+306+307 = 2636`).
- **Dampak**: Panel Keuangan (`/corporate/finance`) menampilkan status rekonsiliasi `"Selisih"` palsu setiap kali ada deposit disetujui yang mengkreditkan `uniqueCode` ke `developerBalance`.
- **Akar Masalah**:
  - `src/lib/matrix-engine.ts` (baris ~336–341) mencatat kredit `uniqueCode` ke `wallet.developerBalance` menggunakan `bucket: LedgerBucket.UNIQUE_CODE_POOL` (dan pembagian fee WD ke developer menggunakan `DEVELOPER_FEE` atau `DEVELOPER_BALANCE` tergantung alur).
  - Namun `src/app/api/corporate/finance/route.ts` (baris ~242–251) menjumlahkan `ledgerNetSumTotal` hanya dari 5 bucket (`REFERRAL_BALANCE`, `CYCLE_WITHDRAWABLE`, `LOCKED_STAGE`, `CONSULTANT_BALANCE`, `DEVELOPER_BALANCE`) tanpa menyertakan mutasi `UNIQUE_CODE_POOL`/`DEVELOPER_FEE` yang masuk ke `developerBalance`.
- **Rekomendasi Perbaikan**: Seragamkan perhitungan rekonsiliasi di `/api/corporate/finance` (hitung kredit `UNIQUE_CODE_POOL` & `DEVELOPER_FEE` yang memang masuk ke `wallet.developerBalance`, atau gunakan query agregat per bucket yang tepat) sehingga transaksi normal selalu menghasilkan status `"Seimbang"` (`diff = 0`).

---

## 4. Hal yang Belum Terverifikasi

- Pengujian WD aktual yang **disetujui** (`POST /api/withdrawals/[id]/review`) pasca Tahap 3 belum tercapai pada Skenario 2 karena terblokir oleh **Temuan #1** (deadlock syarat referral pasca auto-reset).
- Pengujian UI browser langsung untuk skenario ini tidak dijalankan karena fokus audit adalah alur API/transaksi E2E HTTP dan rekonsiliasi database.

---

## 5. Konfirmasi Batas Aman

- Tidak ada kode aplikasi yang diubah selama audit ini.
- Pending changes hasil upgrade (`Zod 4` + `Next 16`) tidak disentuh.
- Database utama tidak diubah; tidak ada commit, push, maupun deploy.
