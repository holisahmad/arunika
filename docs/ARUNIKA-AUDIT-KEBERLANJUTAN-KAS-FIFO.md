# Audit Keberlanjutan Kas & Kewajiban FIFO — Arunika

Dokumen ini menjadi pedoman audit **read-only** terhadap model ekonomi, arus kas masuk/keluar, rasio kewajiban FIFO 3-Tahap, dan ketahanan likuiditas Arunika tanpa mengubah kode aplikasi, database utama, ataupun aturan bisnis.

## Parameter Bisnis Aktual (`src/lib/matrix-math.ts`)
- **Deposit Tahap 1**: `baseAmount = Rp500.000`, `activationFee = Rp50.000` (Konsultan), `depositBankFee = Rp5.000` (Developer), `uniqueCode = Rp1..999` (Developer).
- **Bonus Referral Langsung**: `Rp100.000` per deposit aktif (jika memiliki pengajak).
- **Hadiah Matrix 3-Tahap (5 anak/slot)**:
  - Tahap 1: `Rp2.000.000` (`Rp1.000.000` withdrawable + `Rp1.000.000` locked, syarat `>= 1` referral).
  - Tahap 2: `Rp5.000.000` (`Rp2.500.000` withdrawable + `Rp2.500.000` locked, syarat `>= 2` referral).
  - Tahap 3: `Rp12.500.000` (`Rp12.500.000` withdrawable, syarat `>= 5` referral, auto-reset).
- **Biaya WD 10%**: `80%` kembali ke kas perusahaan (`8%` gross), `20%` ke Developer (`2%` gross) + `wdBankFee = Rp5.000` ke Developer. WD Saldo Pengembang `0%` fee.
- **Member Promosi**: dibatasi kumulatif `<= 10%` dari kas bebas setelah cadangan WD.

## Skenario Simulasi
1. Pertumbuhan Lambat (`5`/siklus s.d. `250`), Sedang (`25`/siklus s.d. `1.000`), Cepat (`100`/siklus s.d. `2.500`).
2. Berhenti Total (*Zero-Growth Shock*) & Penarikan Penuh (*Bank-Run / All Eligible WD*).
3. Reaktivasi Pasca Auto-Reset vs Tanpa Reaktivasi.
4. Dampak Member Promosi (`10%` Kas Bebas) terhadap kas bebas & antrean FIFO.
5. Sensitivitas Penurunan Pertumbuhan `-50%` dan `-90%`, serta identifikasi rasio kewajiban terhadap kas & titik kritis kas.
