# 02 — Business Logic & Matrix Engine Specification

> Dokumen ini mengunci aturan matematis dan algoritma antrean jaringan 3-tahap agar **bebas bug, bebas race-condition, dan konsisten 100%** dengan [ketentuansistem.md](file:///d:/project-code/www/arunika/docs/ketentuansistem.md).

---

## 1. Struktur Biaya Pendaftaran & Distribusi Dana Awal

Setiap kali member mendaftar **Tahap 1** (baik member baru maupun member yang baru saja mengalami **Auto-Reset** dari Tahap 3):

| Komponen | Nominal (Rp) | Tujuan / Ledger | Visibilitas Perusahaan (`COMPANY_MAIN`) |
|---|---:|---|---|
| Biaya Pendaftaran Tahap 1 | 500.000 | Pool Sistem + Referral | **Ya** (dihitung sebagai dana masuk perusahaan) |
| └─ Bonus Referral Langsung | 100.000 | `Wallet.referralBalance` milik Pereferral | **Ya** (bagian dari alokasi Rp 500.000) |
| └─ Dana Bersih Pendaftaran | 400.000 | Pool Siklus Tahap 1 | **Ya** |
| Biaya Aktivasi | 50.000 | `Wallet.consultantBalance` milik **Akun Konsultan** | **Tidak** |
| Kode Unik (3 digit, mis. `666`) | 1 – 999 | Pool Kode Unik (Developer) | **Tidak** |
| **Total Transfer Member** | **550.001 – 550.999** | Contoh: `Rp 550.666` | — |

> **Catatan Developer %**: Akun Developer menerima persentase tertentu sesuai konfigurasi dinamis (`SystemSetting.developerFeePercent`). Pada dashboard `COMPANY_MAIN`, dana bersih perusahaan ditampilkan setelah dikurangi % Developer tanpa mengekspos rincian internal akun Developer.

---

## 2. Algoritma Antrean Global FIFO (1 Parent : Max 5 Children)

### Aturan Penempatan (Global Time-Ordered Spillover)
1. Urutan di setiap tahap ditentukan oleh **waktu konfirmasi pembayaran/kelolosan** (`qualifiedAt`, presisi microsecond + `queueSeq` auto-increment).
2. **Tahap 1**:
   - Member yang baru dikonfirmasi depositnya mendapat `queueSeq` di Tahap 1.
   - Sistem mencari **1 member aktif paling awal di Tahap 1** yang jumlah slot anaknya masih `< 5` (`childrenCount < 5`).
   - Member baru ditempatkan di bawah member tersebut (`parentSlotId`).
   - **Invariant Anti-Double**: Setiap `MatrixSlot` hanya memiliki **tepat 1 `parentSlotId`**. Contoh:
     - Akun A membawahi urutan 1, 2, 3, 4, 5.
     - Urutan 6, 7, 8, 9, 10 masuk ke bawah Member 1.
     - Urutan 11, 12, 13, 14, 15 masuk ke bawah Member 2, dst.
3. **Kualifikasi & Lock Tahap 1 -> Tahap 2**:
   - Ketika `Akun A` memiliki **5 member** di bawahnya pada Tahap 1 -> muncul pendapatan **Rp 2.000.000**:
     - **Rp 1.000.000 (50%)**: **LOCKED** untuk modal wajib masuk Tahap 2 (tidak bisa ditarik).
     - **Rp 1.000.000 (50%)**: **Siap WD** (dapat ditarik jika syarat referensi terpenuhi).
   - **Syarat Referensi Tahap 1**: Minimal **1 orang** referral langsung yang sudah membayar Tahap 1 (boleh dari urutan 1–5 di bawahnya atau urutan manapun di jaringan).
   - **Auto-Upgrade ke Tahap 2**: Jika 5 member di bawahnya sudah terpenuhi **DAN** syarat referensi `>= 1` terpenuhi, akun **otomatis masuk Tahap 2** membawa Rp 1.000.000 yang terkunci, mendapat `queueSeq` Tahap 2 berdasarkan jam kelolosan.
   - *Catatan*: Member di bawah bisa saja masuk Tahap 2 lebih dulu daripada upline-nya jika member di bawah tersebut lebih dulu memenuhi syarat referensi minimal 1 orang.

4. **Tahap 2 -> Tahap 3**:
   - Di Tahap 2, sistem kembali memasangkan 5 member yang masuk Tahap 2 berdasarkan jam kelolosan ke member Tahap 2 terawal yang slot Tahap 2-nya `< 5`.
   - Ketika di bawahnya sudah ada **5 member** di Tahap 2 -> muncul pendapatan **Rp 5.000.000**:
     - **Rp 2.500.000 (50%)**: **LOCKED** untuk modal wajib masuk Tahap 3.
     - **Rp 2.500.000 (50%)**: **Siap WD**.
   - **Syarat WD & Naik Tahap 3**: Selain 5 member Tahap 2 di bawahnya, harus memiliki **minimal 2 referral baru Tahap 1** (total kumulatif atau per tahap sesuai counter `stage2ReferralCount >= 2`, dicatat eksplisit per siklus).
   - Ketika kedua syarat terpenuhi -> **otomatis masuk Tahap 3** membawa Rp 2.500.000 yang terkunci.

5. **Tahap 3 & Auto-Reset Akun**:
   - Di Tahap 3, 5 member yang lolos ke Tahap 3 (berdasarkan jam lolos) ditempatkan di bawah member Tahap 3 terawal yang slotnya `< 5`.
   - Ketika sudah ada **5 member** di Tahap 3 di bawahnya -> muncul pendapatan **Rp 12.500.000**.
   - **Syarat WD Tahap 3**: Memiliki **minimal 5 referral Tahap 1**.
   - **Tidak ada dana yang di-lock** karena Tahap 3 adalah tahap terakhir: seluruh **Rp 12.500.000** masuk ke saldo siap WD.
   - **Auto-Reset**:
     - Setelah mencapai Tahap 3, status siklus akun di-reset ke **Tahap 1 (menunggu aktivasi ulang)** seakan-akan member baru (`cycleNumber + 1`).
     - **Dana WD Rp 12.500.000 tetap aman dan dapat ditarik kapan saja** walaupun akun sudah di-reset.
     - **Akses eBook yang sudah diperoleh tetap aktif** dan tidak hilang saat reset.
     - Untuk aktif kembali di Tahap 1 pada siklus baru, member cukup melakukan **deposit ulang Rp 500.000 + Rp 50.000 + kode unik** (misal `Rp 550.666`).

---

## 3. Aturan Penarikan Dana (Withdraw / WD)

1. **Biaya Admin WD**: Setiap penarikan dikenakan **potongan 10%**.
   - Contoh: Pengajuan WD `Rp 1.000.000` -> Biaya 10% (`Rp 100.000`) -> Transfer bersih ke rekening member (`Rp 900.000`).
2. **Jenis Saldo yang Bisa Di-WD**:
   - **Saldo Referral**: Bisa di-WD kapan saja tanpa menunggu 5 member penuh (kecuali akun di-freeze/suspend).
   - **Saldo Siap WD Siklus (Tahap 1 / 2 / 3)**: Bisa di-WD kapan saja setelah syarat 5 member + syarat jumlah referral tahap tersebut terpenuhi.
   - **Saldo Konsultan**: Khusus `CONSULTANT`, min WD `Rp 50.000`, bisa kapan saja.
3. **Validasi Keamanan WD**:
   - Rekening bank tujuan harus sudah diisi dan sesuai nama pemilik.
   - Status modul `FREEZE_WD` global dan `user.isWdFrozen` harus `false`.
   - Pemotongan saldo dilakukan **saat pengajuan WD (hold/pending)** di dalam transaksi database atomik (`$transaction`) agar tidak bisa double-spend. Jika ditolak Admin, saldo dikembalikan utuh ke dompet terkait.

---

## 4. State Machine Siklus Member

```mermaid
stateDiagram-v2
    [*] --> REGISTERED_UNPAID: Daftar Manual / Google
    REGISTERED_UNPAID --> STAGE_1_ACTIVE: Deposit Approved (500k+50k+unik)
    STAGE_1_ACTIVE --> STAGE_1_QUALIFIED: 5 Anak Tahap 1 Terpenuhi (2jt -> 1jt WD, 1jt Lock)
    STAGE_1_QUALIFIED --> STAGE_2_ACTIVE: Syarat Ref >= 1 Terpenuhi (Auto-Naik)
    STAGE_2_ACTIVE --> STAGE_2_QUALIFIED: 5 Anak Tahap 2 Terpenuhi (5jt -> 2.5jt WD, 2.5jt Lock)
    STAGE_2_QUALIFIED --> STAGE_3_ACTIVE: Syarat Ref >= 2 Terpenuhi (Auto-Naik)
    STAGE_3_ACTIVE --> STAGE_3_COMPLETED: 5 Anak Tahap 3 Terpenuhi (12.5jt Siap WD)
    STAGE_3_COMPLETED --> RESET_AWAITING_DEPOSIT: Auto-Reset ke Tahap 1 (Saldo & eBook Aman)
    RESET_AWAITING_DEPOSIT --> STAGE_1_ACTIVE: Re-Deposit 500k+50k+unik Approved
```
