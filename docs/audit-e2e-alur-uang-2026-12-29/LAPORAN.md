# Laporan Audit E2E Alur Uang & Rekonsiliasi Ledger ARUNIKA

- **Tanggal Audit**: 2026-12-29
- **Commit `HEAD` yang Diaudit**: `cdef4796e22d7cb9f85795803c3b483f4df158d7` (`cdef479`) + perbaikan audit visual sebelumnya pada working tree lokal
- **Lingkungan Uji**: Server Next.js lokal terisolasi (`127.0.0.1:3003`) terhubung ke database uji terisolasi **`arunika_audit_e2e`** di PostgreSQL lokal (`127.0.0.1:5436`). Database utama `arunika` tidak disentuh dan `arunika_audit_e2e` sudah dihapus (`DROP DATABASE`) setelah audit selesai.
- **Skrip & Bukti Audit**:
  - `docs/audit-e2e-alur-uang-2026-12-29/run-e2e-audit.mjs`
  - `docs/audit-e2e-alur-uang-2026-12-29/evidence.json`

---

## 1. Ringkasan Hasil per Skenario

| Skenario | Status | Ringkasan Bukti Nyata |
|---|---|---|
| **1. Register referral + deposit approve** | **Lolos** | Tagihan `m1` stabil (`Rp550.460`, kode unik `460`), status jadi `APPROVED`, slot FIFO Tahap 1 terisi, bonus referral `Rp100.000`, aktivasi konsultan `Rp50.000`, dan kode unik masuk `Saldo Pengembang`. Approve ulang konkuren ditolak (`400`, `"Deposit ini sudah diproses sebelumnya."`). |
| **2. Deposit reject** | **Lolos** | `m_reject` ditolak admin (`200`), status `REJECTED`, alasan tampil di dashboard member (`"Nominal tidak sesuai kode unik audit"`), dapat membuat tagihan baru (`200`), dan seluruh saldo/slot tetap `0`. |
| **3. Tahap 1 selesai & saldo terkunci** | **Lolos (Tahap 1 -> 2)** | Setelah 5 referral (`member_01`..`member_05`) di-approve, `referrer1` naik ke `STAGE_2_ACTIVE` (`currentStage: 2`) dengan `cycleWithdrawableBalance = Rp1.000.000`, `lockedStageBalance = Rp1.000.000`, dan `referralBalance = Rp500.000`. *(Tahap 2->3 & auto-reset: belum diuji E2E di skrip ini, teruji di `tests/integration-fifo.test.mjs`).* |
| **4. WD Member (referral & siklus)** | **Lolos** | Tanpa rekening terkunci ditolak (`400`). Setelah lock rekening: WD referral `Rp50.000` di-reject -> refund utuh; WD siklus `Rp500.000` di-approve -> fee `Rp50.000` (10%), bersih `Rp450.000`, `totalWithdrawn = Rp500.000`, pembagian fee `Rp40.000` (80% Perusahaan) & `Rp10.000` (20% Developer). |
| **5. WD Konsultan** | **Lolos** | Pengajuan `Rp20.000` (< `Rp50.000`) ditolak (`400`, `"Minimal penarikan Konsultan adalah Rp 50.000."`). WD `Rp50.000` reject -> refund utuh; WD `Rp200.000` approve -> fee `Rp20.000`, bersih `Rp180.000`, sisa `consultantBalance = Rp100.000`, `totalWithdrawn = Rp200.000`. |
| **6. WD Saldo Pengembang** | **Lolos** | `CONSULTANT` mencoba sumber `DEVELOPER` ditolak (`400`); `DEVELOPER` mengajukan `Rp10.000` reject -> refund utuh; `Rp10.000` approve -> `feePercent: 0`, `feeAmount: 0`, `netAmount: 10000`, `developerBalance = Rp6.857`, `totalWithdrawn = Rp10.000`. Rincian historis di dashboard/korporat tetap terpisah (`uniqueCodeTotal: Rp2.857`, `wdFeeShareTotal: Rp14.000`). Payload `COMPANY_MAIN` tidak mengandung field developer/aktivasi/kode unik. |
| **7. Chat lintas role** | **Lolos** | Member membuka `/api/chat?ticketId=...`: `seesPublicReply: true`, `leaksInternalNote: false` (catatan internal admin terisolasi). |
| **8. Rekonsiliasi ledger** | **Lolos (Selisih Rp0)** | Seluruh 11 akun di database uji menunjukkan saldo nol/positif (`negativeField: false`), mutasi per bucket cocok 100% dengan saldo wallet & riwayat WD, dan `devReconcileDiff = 0`. |
| **9. Konkurensi & idempotensi** | **Lolos** | Double-approve deposit bersamaan -> keduanya `400`; double-approve WD bersamaan -> tepat 1x `200` & 1x `400`; dua WD simultan masing-masing `Rp300.000` melebihi saldo `Rp500.000` -> tepat 1x `200` & 1x `400` (`okCount: 1`). |

---

## 2. Tabel Nominal Sebelum / Sesudah & Rekonsiliasi Ledger

Semua akun pada database uji terisolasi `arunika_audit_e2e` dimulai dengan saldo **`Rp0`** sebelum transaksi. Berikut posisi akhir sesudah seluruh skenario:

| Akun | Role | Referral | Siklus (Siap WD) | Terkunci | Konsultan | Saldo Pengembang | Total Ditarik | Ledger per Bucket (Net) | Status Rekonsiliasi |
|---|---|---:|---:|---:|---:|---:|---:|---|---|
| `perusahaan` | `COMPANY_MAIN` | `Rp0` | `Rp0` | `Rp0` | `Rp0` | `Rp0` | `Rp0` | `COMPANY_POOL: Rp56.000` | Sesuai (`40.000 + 16.000`) |
| `adminmember` | `ADMIN_MEMBER` | `Rp0` | `Rp0` | `Rp0` | `Rp0` | `Rp0` | `Rp0` | `—` | Bersih |
| `konsultan` | `CONSULTANT` | `Rp0` | `Rp0` | `Rp0` | `Rp100.000` | `Rp0` | `Rp200.000` | `CONSULTANT_BALANCE: +Rp100.000` | **Selisih Rp0** (`6×50rb - 200rb`) |
| `developer` | `DEVELOPER` | `Rp100.000` | `Rp0` | `Rp0` | `Rp0` | `Rp6.857` | `Rp10.000` | `UNIQUE_CODE_POOL: +Rp2.857`, `DEVELOPER_FEE: +Rp14.000`, `DEVELOPER_BALANCE: -Rp10.000`, `REFERRAL_BALANCE: +Rp100.000` | **Selisih Rp0** (`devReconcileDiff: 0`) |
| `referrer1` | `MEMBER` | `Rp500.000` | `Rp500.000` | `Rp1.000.000` | `Rp0` | `Rp0` | `Rp500.000` | `REFERRAL_BALANCE: +Rp500.000`, `CYCLE_WITHDRAWABLE: +Rp500.000`, `LOCKED_STAGE: +Rp1.000.000` | **Selisih Rp0** |
| `member_01`..`member_05` (5 akun) | `MEMBER` | `Rp0` | `Rp0` | `Rp0` | `Rp0` | `Rp0` | `Rp0` | `—` | Aktif Tahap 1, bersih |
| `m_reject` | `MEMBER` | `Rp0` | `Rp0` | `Rp0` | `Rp0` | `Rp0` | `Rp0` | `—` | Deposit ditolak, bersih |

### Persamaan Rekonsiliasi Kunci
1. **Dana Aktivasi Konsultan**: `6 deposit disetujui × Rp50.000 = Rp300.000` -> dikurangi WD disetujui `Rp200.000` = **`Rp100.000`** (`wallet.consultantBalance = Rp100.000`, selisih **Rp0**).
2. **Saldo Pengembang (`DEVELOPER`)**: `UNIQUE_CODE_POOL (Rp2.857) + DEVELOPER_FEE (Rp14.000 = 20% × [Rp50.000 + Rp20.000]) - WD DEVELOPER disetujui (Rp10.000) = Rp6.857` (`wallet.developerBalance = Rp6.857`, `devReconcileDiff = 0`).
3. **Bagian Biaya WD Perusahaan (`COMPANY_POOL`)**: `80% × (Rp50.000 + Rp20.000) = Rp56.000` (selisih **Rp0**).
4. **Saldo Member `referrer1`**: `5 referral × Rp100.000 = Rp500.000` referral; `Rp1.000.000` siap WD Tahap 1 + `Rp1.000.000` terkunci Tahap 2 - `Rp500.000` WD siklus disetujui = `Rp500.000` siap WD + `Rp1.000.000` terkunci (selisih **Rp0**).

---

## 3. Temuan Audit

- **Temuan Kritis**: **0**
- **Temuan Mayor**: **0**
- **Temuan Minor**: **1**
  1. **Pengujian `MEMBER` mencoba sumber WD `DEVELOPER` terkena Rate Limit (`429`) lebih dulu pada skrip uji**: Karena `referrer1` telah mengirim 5 request `POST /api/withdrawals` dalam 60 detik pada Skenario 4, request ke-6 dari akun yang sama ditolak oleh rate limiter (`429`) sebelum mencapai role guard `DEVELOPER` (`400`, yang sudah terbukti pada akun `konsultan`). *Dampak: keamanan tetap terjaga (ditolak), hanya catatan urutan middleware di skrip uji.*

---

## 4. Console / Network / API Error yang Teramati

- **API Error tak terduga**: **0** (`evidence.errors = []`).
- **Penolakan API negatif yang memang diharapkan**: `400` pada WD tanpa rekening terkunci, WD konsultan di bawah `Rp50.000`, `CONSULTANT` mencoba sumber `DEVELOPER`, double-approve deposit/WD, dan salah satu dari 2 WD konkuren melebihi saldo; serta `429` karena rate limit `5 req/menit` pada `referrer1`.

---

## 5. Bagian yang Belum Terverifikasi di E2E Skrip Ini & Alasannya

1. **Alur Tahap 2 → Tahap 3 → Auto-Reset Penuh via HTTP API**: Diuji pada `tests/integration-fifo.test.mjs` dan `tests/matrix-engine.test.mjs`, namun tidak disimulasikan penuh lewat HTTP di skrip E2E ini karena membutuhkan minimal 25–30+ akun berjenjang di bawah `referrer1`.
2. **Konkurensi 2 Deposit Memperebutkan Slot FIFO ke-5 Terakhir**: Tidak dijalankan sebagai race condition HTTP paralel khusus pada slot ke-5 di skrip ini (slot 2–5 diisi berurutan); penguncian row `FOR UPDATE` pada slot/matrix telah diuji di `tests/integration-fifo.test.mjs`.
3. **Backfill Ledger Lama (`npm run db:backfill-developer`)**: Tidak perlu dijalankan di `arunika_audit_e2e` yang baru dibuat kosong, karena sudah diuji langsung 2x berturut-turut secara idempoten pada database lokal `arunika` pada tugas Saldo Pengembang sebelumnya.

---

## 6. Rekomendasi Perbaikan

- **Tidak ada perbaikan mendesak pada logika uang maupun ledger** (seluruh rekonsiliasi menghasilkan selisih **Rp0**).
- *(Opsional minor)* Bila ingin menguji skenario `MEMBER` ditolak sumber `DEVELOPER` (`400`) tanpa terkena rate limit `429` pada uji otomatis berikutnya, gunakan akun member kedua (`member_01`) atau beri jeda antar skenario.

---

## 7. Konfirmasi Kepatuhan Audit

- **Database terisolasi**: Seluruh mutasi berjalan di `arunika_audit_e2e` dan database uji tersebut sudah dihapus (`DROP DATABASE IF EXISTS arunika_audit_e2e`) setelah `evidence.json` disimpan; database lokal `arunika` tidak tercemar.
- **Tidak ada kode aplikasi yang diubah** (`src/`, `prisma/`, `package.json` tidak disentuh).
- **Tidak ada commit, push, maupun deploy.**
- **Server uji port `3003`** telah dihentikan otomatis oleh blok `finally` di `run-e2e-audit.mjs`.
