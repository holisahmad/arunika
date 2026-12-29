# Laporan Audit Member Promosi Perusahaan

- **Tanggal**: 29 Desember 2026
- **Mode Audit**: Read-only terhadap kode aplikasi & database utama; seluruh pengujian aktif dijalankan pada database terisolasi `arunika_audit_promo2` + server Next.js terisolasi (port `3025`) + Chrome Headless (`414×896` dan `1440×900`), lalu database uji dihapus bersih.
- **Bukti Visual**:
  - `docs/audit-member-promosi-2026-12-29/corporate-promo-1440.png`
  - `docs/audit-member-promosi-2026-12-29/corporate-promo-414.png`
  - `docs/audit-member-promosi-2026-12-29/member-network-414.png`

---

## 1. Ringkasan Hasil Uji Terisolasi

| Skenario Uji | Hasil | Bukti Nyata |
| :--- | :--- | :--- |
| Isolasi role (`MEMBER`, `ADMIN_MEMBER`, `COMPANY_MAIN`) ke `CREATE_BATCH` | **Lolos** | Ditolak HTTP `403` untuk ketiga role. |
| Klik nyata UI `Buat & Aktifkan Batch` di `/corporate/promo` | **Lolos** | Toast sukses tampil, akun natural dibuat & masuk antrean. |
| Klik nyata UI `Tarik Hasil Batch` (`>= Rp2.000.000`) | **Lolos** | Otomatis masuk `Menunggu Persetujuan Kedua`. |
| Maker-checker WD batch (`dev_audit2` vs `admin_audit2`) | **Lolos** | Approver sama ditolak `400`; `admin_audit2` disetujui `200`, bersih `Rp1.975.000` masuk `PROMO_RETURN` Developer. |
| Reaktivasi batch (`RESET_AWAITING_DEPOSIT`) + idempotency | **Lolos** | Batch `PROMO-RE-20261229-C6AB` aktif `200`; `idempotencyKey` ganda → `alreadyProcessed: true`. |
| **Race condition batas 10% kas bebas (`Promise.all` 2x `CREATE_BATCH`)** | **TEMUAN KRITIS** | `race1=200`, `race2=200`; `activePromoUsed` naik ke `Rp6.109.166` menembus batas `Rp4.277.600` (`exceeded10Pct: true`). |
| Laporan 3-view `Global = Organik + Promosi` & `COMPANY_MAIN` | **Lolos** | `globalMembers (93) === organic + promo (93)`; `developerMetrics` tidak bocor ke `COMPANY_MAIN`. |
| Rekonsiliasi Keuangan (`/api/corporate/finance`) | **Lolos** | `walletVsLedgerDiff = 0` (`Rp0`). |
| Tampilan Jaringan Member (`/dashboard?tab=network`) | **Lolos** | Badge `"Posisi Promosi"` tampil di viewport `414×896`. |

---

## 2. Daftar Temuan & Bukti

### Kritis
1. **Race Condition pada Batas Anggaran 10% Kas Bebas (`createPromoBatch` & `CREATE_REACTIVATION_BATCH`)**
   - **Lokasi**: `src/lib/promo-service.ts` (`createPromoBatch`), `src/app/api/corporate/promo/route.ts` (`CREATE_REACTIVATION_BATCH`).
   - **Bukti**: Pada uji paralel `Promise.all` dua request `CREATE_BATCH` masing-masing `maxRecommendedAccounts = 4`, kedua request lolos `getPromoBudgetContext()` karena pembacaan `activePromoUsed` dilakukan di luar lock database, sehingga total pemakaian menjadi `Rp6.109.166` (melampaui batas 10% `Rp4.277.600`).
   - **Rekomendasi**: Gunakan PostgreSQL advisory transaction lock (`pg_advisory_xact_lock`) di dalam `prisma.$transaction` sebelum menghitung `activePromoUsed` dan membuat record `PromoBatch`.

2. **Kondisi Tidak Pernah Salah (Dead Guard) pada `approveSecondPromoBatch`**
   - **Lokasi**: `src/lib/promo-service.ts` (`approveSecondPromoBatch`).
   - **Bukti**: `if (batch.totalEstimatedCost > ctx.remainingBudget + batch.totalEstimatedCost)` selalu bernilai `false` karena `ctx.remainingBudget >= 0`. Akibatnya, persetujuan kedua batch `PENDING_SECOND_APPROVAL` tetap lolos meski kas bebas perusahaan sudah turun.
   - **Rekomendasi**: Karena `PENDING_SECOND_APPROVAL` sudah dihitung dalam `activePromoUsed`, validasi yang benar cukup memeriksa `ctx.activePromoUsed <= ctx.budgetLimit10Pct` (dengan advisory lock).

### Mayor
3. **Risiko Kegagalan Sebagian Batch (*Partial Failure*)**
   - **Lokasi**: `src/lib/promo-service.ts` (`createPromoBatch` & `activatePromoBatchInternal`).
   - **Bukti**: `PromoBatch` dibuat dengan status `ACTIVE` sebelum loop `user.create` + `deposit.create` + `approveDepositAndPlaceSlot`. Karena setiap pemanggilan `approveDepositAndPlaceSlot` membuka transaksi sendiri, error di tengah loop (misalnya akun ke-3 gagal) meninggalkan sebagian akun sudah aktif di FIFO dan bonus terlanjur masuk, sementara `PromoBatch.totalActualCost` tertinggal `0`.
   - **Rekomendasi**: Buat `PromoBatch` dengan status sementara (mis. `PENDING_ACTIVATION` atau baru set `ACTIVE` setelah loop sukses), catat jumlah akun berhasil vs target, dan sediakan aksi *retry* idempoten untuk deposit/slot yang belum teraktivasi.

4. **Reaktivasi Batch `>= Rp2.000.000` Melewati Maker-Checker**
   - **Lokasi**: `src/app/api/corporate/promo/route.ts` (`CREATE_REACTIVATION_BATCH`).
   - **Bukti**: Tidak seperti `CREATE_BATCH` baru, `CREATE_REACTIVATION_BATCH` langsung membuat batch `ACTIVE` meskipun `accountCount * perAccountCost >= 2_000_000`.
   - **Rekomendasi**: Terapkan ambang batas `LARGE_WD_THRESHOLD` (`Rp2.000.000`) dan alur `PENDING_SECOND_APPROVAL` secara konsisten pada `CREATE_REACTIVATION_BATCH`.

### Minor
5. **Risiko Operasional Sebelum Go-Live**
   - **Ketergantungan Rekening Developer**: Semua akun promosi me-mirror rekening Developer; jika Developer membuka/mengganti rekening di masa depan, rekening lama pada akun promosi tidak ikut ter-update (tidak masalah untuk WD batch karena WD batch memakai rekening Developer saat ini, tetapi perlu dicatat di SOP).
   - **Pengawasan Porsi Antrean FIFO**: Pastikan SOP internal membatasi frekuensi pembuatan batch agar antrean organik tetap seimbang dan tidak didominasi posisi promosi berturut-turut meskipun masih di bawah 10% kas bebas.
   - **Konsumsi Memori/Waktu Batch Besar (50 Akun)**: Karena `activatePromoBatchInternal` melakukan 50 kali `approveDepositAndPlaceSlot` sekuensial dalam satu request HTTP, untuk batch 30–50 akun pertimbangkan timeout server/reverse-proxy (atau batasi per batch mis. maksimal 20–25 akun).

---

## 3. Kesimpulan Audit
- Mekanisme inti **isolasi akun promosi**, **maker-checker WD batch**, **rekonsiliasi `Rp0`**, **3-view laporan**, **label `"Posisi Promosi"`**, serta **tampilan `414×896` & `1440×900`** sudah berjalan baik.
- Disarankan memperbaiki **2 temuan Kritis** (advisory lock race batas 10% dan dead guard `approveSecondPromoBatch`) serta **2 temuan Mayor** (*partial failure* dan maker-checker reaktivasi `>= Rp2.000.000`) sebelum fitur ini dipakai di produksi.
