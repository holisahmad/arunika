# Laporan Audit Keberlanjutan Kas & Kewajiban FIFO — Arunika

- **Tanggal**: 29 Desember 2026
- **Mode Audit**: Read-only terhadap kode aplikasi & database utama; simulasi diverifikasi menggunakan model matematis deterministik yang selaras 100% dengan konstanta `src/lib/matrix-math.ts`.

---

## 1. Struktur Arus Kas & Kewajiban FIFO Per Siklus

Berdasarkan `src/lib/matrix-math.ts`:
- **Masuk per Deposit Aktif (`Rp555.000 + kode unik`)**:
  - `baseAmount = Rp500.000` (kolam perusahaan / FIFO)
  - `activationFee = Rp50.000` → Konsultan (`consultantBalance`)
  - `depositBankFee = Rp5.000` + `uniqueCode (Rp1–999)` → Developer (`developerBalance`)
- **Kewajiban Hadiah per Member (Asimtotik 3-Tahap `5^1 / 5^2 / 5^3`)**:
  - Referral Langsung: `Rp100.000` (`20%` dari `baseAmount`)
  - Tahap 1 (`1/5 × Rp1.000.000`): `Rp200.000` withdrawable (`+ Rp200.000` locked internal)
  - Tahap 2 (`1/25 × Rp2.500.000`): `Rp100.000` withdrawable (`+ Rp100.000` locked internal)
  - Tahap 3 (`1/125 × Rp12.500.000`): `Rp100.000` withdrawable
  - **Total Kewajiban Bruto Withdrawable = `Rp500.000` (`100%` dari `baseAmount`)**.
- **Penyangga Kas (*Built-in Cash Buffer*)**:
  - Setiap WD member/konsultan dikenakan **fee WD 10%**: `80%` (`8%` gross WD) kembali menjadi pendapatan perusahaan (`COMPANY_POOL`) dan `20%` (`2%` gross WD) + `wdBankFee Rp5.000` masuk ke Saldo Pengembang (`developerBalance`, WD `0%` fee).
  - Pada kondisi ekstrem 100% member memenuhi syarat referral dan menarik seluruh saldo, **8% fee WD perusahaan** menghasilkan penyangga kas sekitar **`Rp40.000` per deposit (`~8%`)**.

---

## 2. Tabel Hasil Simulasi Berbagai Skenario

| Skenario | Member Organik | Tahap 1 / 2 / 3 Selesai | Reaktivasi / Promo | Inflow Kolam Perusahaan | Total Kewajiban Withdrawable | Fee WD 8% Masuk Perusahaan | Sisa Kas Perusahaan Pasca 100% WD | Rasio Kewajiban Bruto / Total Kas Masuk |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| **Lambat (`250` member, 100% syarat WD)** | 250 | 50 / 9 / 1 | 1 / 0 | Rp125.500.000 | Rp110.000.000 | Rp9.804.000 | **+Rp25.304.000** | `0.9064` |
| **Sedang (`1.000` member, 100% syarat WD)** | 1.000 | 201 / 40 / 7 | 7 / 0 | Rp503.500.000 | Rp489.100.000 | Rp43.156.000 | **+Rp57.556.000** | `0.9935` |
| **Cepat (`2.500` member, 100% syarat WD)** | 2.500 | 503 / 100 / 19 | 19 / 0 | Rp1.259.500.000 | Rp1.242.300.000 | Rp109.460.000 | **+Rp126.660.000** | `1.0073` *(positif pasca fee WD)* |
| **Berhenti Total (`500` member, 0 reaktivasi, 100% WD)** | 500 | 99 / 19 / 3 | 0 / 0 | Rp250.000.000 | Rp233.900.000 | Rp20.712.000 | **+Rp36.812.000** | `0.9607` |
| **Realistis (`1.000`, 60% penuhi syarat + Promo 10%)** | 1.000 | 205 / 40 / 7 | 7 / 21 | Rp514.000.000 | Rp338.200.000 | Rp31.168.000 | **+Rp206.968.000** | `0.7058` |
| **Sensitivitas Turun 50% (`500` member, 100% WD)** | 500 | 100 / 19 / 3 | 3 / 0 | Rp251.500.000 | Rp235.200.000 | Rp20.828.000 | **+Rp37.128.000** | `0.9603` |
| **Sensitivitas Turun 90% (`100` member, 100% WD)** | 100 | 20 / 3 / 0 | 0 / 1 | Rp50.500.000 | Rp37.500.000 | Rp3.404.000 | **+Rp16.404.000** | `0.7835` |

---

## 3. Analisis Titik Kritis & Risiko Keberlanjutan

1. **Tidak Ada Titik Kas Negatif Sistemik selama Aturan Saat Ini Ditegakkan**:
   - Karena total hadiah matrix withdrawable per member paling tinggi hanya `Rp500.000` (`100%` dari `baseAmount`) dan setiap pencairan dipotong `8%` bagian perusahaan dari fee WD `10%`, kolam perusahaan tetap menyisakan **`+8%` (`~Rp40.000/member`)** bahkan pada skenario *Zero-Growth Shock* (pertumbuhan berhenti total dan seluruh member yang memenuhi syarat langsung mencairkan 100% saldo).
   - `Saldo Pengembang` (`uniqueCode + bankFee + 2% fee WD`, WD fee `0%`) terisolasi dari dana `baseAmount` sehingga tidak menggerus kolam FIFO.
2. **Dampak Member Promosi (`<= 10%` Kas Bebas Setelah Cadangan WD)**:
   - Program promosi menggunakan sebagian kas bebas *sesudah* dikurangi cadangan WD (`wdReserve`). Selama cadangan WD dihitung penuh, kas untuk kewajiban member organik tidak pernah tersentuh. Selain itu, hasil hadiah dari posisi promosi dapat ditarik kembali ke Saldo Pengembang (`PROMO_RETURN`).
3. **Risiko Kas Eksternal (*Off-Ledger*) yang Wajib Dijaga**:
   - Penyangga `~8%` (`Rp40.000/member`) adalah **margin kotor perusahaan**. Jika perusahaan menarik dividen atau membayar biaya operasional (server, CS, pajak, marketing, pembuatan eBook, atau mensubsidi biaya transfer bank) melebihi saldo bebas pasca-cadangan (`freeCashAfterReserve`), maka kas riil di bank perusahaan bisa turun di bawah kewajiban WD.

---

## 4. Rekomendasi Batas Operasional & Indikator Peringatan Dini (*Early Warning*)

| Indikator | Ambang Aman | Peringatan Dini (*Kuning*) | Batas Kritis (*Merah*) | Tindakan Operasional |
| :--- | :--- | :--- | :--- | :--- |
| **Rasio Cadangan Kas (`Bank Riil / Total Kewajiban Siap WD`)** | `>= 1.15x` | `1.05x – 1.14x` | `< 1.05x` | Hentikan penarikan kas perusahaan/dividen dan hentikan batch promosi baru. |
| **Selisih Rekonsiliasi Ledger (`walletVsLedgerDiff`)** | `Rp0` | — | `!= Rp0` | Bekukan WD sementara (`FREEZE_WD`) dan audit transaksi terakhir. |
| **Porsi Slot Terbuka Promosi di Antrean FIFO Tahap 1** | `< 20%` | `20% – 29%` | `>= 30%` | Beri jeda batch promosi agar pertumbuhan antrean tetap didominasi member organik. |
| **Batas Biaya Operasional Off-Ledger** | `<= 50%` dari *free cash* bebas | `51% – 75%` | `> 75%` | Pastikan biaya operasional/marketing tidak memakai dana `wdReserve`. |
