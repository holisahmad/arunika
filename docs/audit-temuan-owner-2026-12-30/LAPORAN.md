# Laporan Audit Temuan Owner & Kesenjangan Riwayat Transaksi — Arunika

- **Tanggal**: 30 Desember 2026
- **Pemisahan Kategori**: Setiap temuan dipisahkan tegas antara **(A) Bug Nyata di Kode**, **(B) Efek Data Demo Terisolasi**, **(C) Belum Konfigurasi Produksi**, dan **(D) Kebutuhan Fitur yang Terlewat (Member / Admin / Owner)**.

---

## 1. Reproduksi `RpNaN` & Audit Formatter Angka (`NaN` / `undefined` / `Infinity`)

### Temuan Kritis — Bug Nyata: `RpNaN` pada Estimasi Biaya Batch Member Promosi (`/corporate/promo`)
- **Bukti Kode**:
  - `src/app/corporate/promo/page.tsx` mendefinisikan `interface BudgetContext` dengan field `requestedEstimatedCost: number` (baris `39`), lalu merender `{rp(budget.requestedEstimatedCost)}` (baris `627`) dan kondisi `{budget.requestedEstimatedCost >= 2_000_000 && (...)}` (baris `675`).
  - Sebaliknya, `simulatePromoBudget()` di `src/lib/promo-helpers.ts` (baris `96`) dan `getPromoBudgetContext()` di `src/lib/promo-service.ts` mengembalikan field bernama **`totalEstimatedCost`**, bukan `requestedEstimatedCost`.
- **Dampak Nyata**:
  1. `budget.requestedEstimatedCost` selalu bernilai `undefined` di client, sehingga `rp(undefined)` mengeksekusi `Math.round(undefined).toLocaleString("id-ID")` dan tampil sebagai **`RpNaN`** di kartu **Estimasi Biaya Batch**.
  2. Kondisi `undefined >= 2_000_000` selalu bernilai `false`, sehingga peringatan *"Nominal batch Rp2.000.000 ke atas memerlukan persetujuan kedua..."* tidak pernah muncul di UI saat memilih 5+ akun.
- **Audit Formatter Angka Lainnya**:
  - Fungsi `rp(n: number)` di `src/app/corporate/page.tsx` (baris `48`), `src/app/corporate/finance/page.tsx` (baris `142`), `src/app/corporate/promo/page.tsx` (baris `19`), dan `src/app/corporate/chat/page.tsx` (baris `191`) tidak memiliki penjagaan `Number.isFinite(n)`. Jika ada nilai `null`/`undefined`/`NaN`, akan tampil `RpNaN`.
  - Input jumlah akun di `corporate/promo/page.tsx` (`handleSimulateCount`) sudah aman dari input kosong (`Math.max(1, Math.floor(count || 1))`), dan `WalletTab.tsx` (`grossPreview`) memakai `Math.max(0, Math.floor(Number(wdAmount) || 0))` sehingga aman saat input kosong.

---

## 2. Analisis Panel Keuangan (`14-panel-keuangan.png`): Mengapa Arus Masuk < WD Keluar?

- **Data pada Screenshot**:
  - `ARUS MASUK (30 HARI TERAKHIR)`: **`Rp555.345`** (`1 deposit disetujui • bagian fee perusahaan Rp80.000`)
  - `Arus Keluar WD Bersih`: **`Rp895.000`** (`1 WD disetujui (fee Rp100.000)`)
  - `Selisih Bersih Periode`: **`-Rp339.655`** (`Arus masuk dikurangi WD bersih keluar`)
- **Penyebab 1 — Efek Data Demo (Bukan Bug Rumus Matematika)**:
  - Dalam data demo `arunika_owner_shots`, hanya di-seed **1 deposit** (`Rp555.345` = pokok `Rp500.000` + aktivasi `Rp50.000` + bank `Rp5.000` + kode unik `Rp345`), sedangkan saldo siklus Nadia (`Rp2.250.000`) di-seed langsung untuk memperagakan status Tahap 2 + 1 WD disetujui (`gross Rp1.000.000`, `fee 10% Rp100.000`, `bank Rp5.000`, `bersih Rp895.000`). Karena saldo tahap itu tidak berasal dari 5+ deposit mitra di DB demo, WD bersih `Rp895.000` otomatis melampaui 1 deposit `Rp555.345`.
- **Penyebab 2 — Temuan Mayor (Label & Pencampuran Komponen Berisiko Menyesatkan Owner)**:
  - Pada `src/app/api/corporate/finance/route.ts` (baris `600–602`), untuk `DEVELOPER` & `ADMIN_MEMBER`, `periodInflow` memakai `depApproved._sum.totalAmount` (`Rp555.345`, **mencakup** komponen milik Konsultan `Rp50.000` + kode unik `Rp345` + biaya bank `Rp5.000`), sementara subtitel kartu di `corporate/finance/page.tsx` (baris `533–534`) menuliskan `bagian fee perusahaan Rp80.000` yang **tidak** ditambahkan ke `Rp555.345` (sehingga owner bisa bingung saat mencoba menjumlahkan).
  - Untuk `COMPANY_MAIN`, `periodInflow` memakai `companyBaseInflow + rec.companyWdFeeShare` (`Rp500.000 + Rp80.000`), yang justru mencampur pemasukan deposit dengan potongan fee WD dari kas yang sama.
  - Label **"Selisih Bersih Periode"** (`Arus masuk dikurangi WD bersih keluar`) berisiko disalahpahami sebagai *laba/rugi*, padahal itu hanya **Arus Kas Bersih Periode** (perbandingan kas masuk deposit vs kas keluar WD pada rentang tanggal terpilih, bukan posisi saldo kas riil).

---

## 3. Audit Riwayat Deposit & WD Member (Kesenjangan Transparansi Bukti)

| Kebutuhan Riwayat Member | Kondisi Saat Ini (`DepositTab`, `WalletTab`, API) | Status |
| :--- | :--- | :--- |
| **Daftar riwayat seluruh deposit member** (lintas siklus, ditolak/berhasil) | `DepositTab.tsx` hanya menampilkan `latestDeposit = data.deposits[0]`. Tidak ada tabel/daftar riwayat seluruh deposit historis member. | **TEMUAN MAYOR** |
| **Rincian komponen deposit** (pokok, aktivasi, biaya bank, kode unik, metode, tanggal) | `member/dashboard/route.ts` mengirim `cycleNumber`, `bankFee`, `uniqueCode`, `totalAmount`, `paymentMethod`, `status`, `rejectReason`, `createdAt`, `reviewedAt`, **tetapi tidak mengirim** `baseAmount`, `activationFee`, maupun `externalId`. | **TEMUAN MAYOR** |
| **Lihat / unduh bukti screenshot deposit milik sendiri** | `GET /api/deposits/proof/[file]` sudah mengizinkan pemiliknya (`userId === session.userId`), **tetapi** `member/dashboard/route.ts` tidak memilih `proofImageUrl`, dan `/api/deposits` (`route.ts` baris `65`) menulis `proofImageUrl: isAdmin` sehingga **menyembunyikannya dari member pemilik**. UI `DepositTab.tsx` juga belum memiliki tombol *"Lihat Bukti Saya"*. | **TEMUAN MAYOR** |
| **Riwayat WD member + biaya bank + tanggal + referensi gateway** | `WalletTab.tsx` menampilkan daftar WD, namun tabel desktop **tidak menampilkan** kolom tanggal dan `bankFee`; `member/dashboard/route.ts` juga tidak memilih `bankFee`, `provider`, `externalId`, `gatewayStatus`, `gatewayFailureReason`, maupun `reviewedAt` untuk ditampilkan di detail WD. | **TEMUAN MAYOR** |
| **Bukti transfer WD dari perusahaan ke member** | `prisma/schema.prisma` model `Withdrawal` belum memiliki kolom `transferProofUrl` / `transferReference` untuk unggahan bukti transfer manual Admin saat menyetujui WD non-gateway. | **TEMUAN MAYOR** |

---

## 4. Audit Fitur Belum Aktif, Placeholder, & Kesiapan Produksi

1. **Sudah Berfungsi & Bukan Placeholder Kosong**:
   - Seluruh tombol utama di Dashboard, Jaringan, Dompet, eBook Catalog, Reader, Marketing, Help, Panel Korporat, Tugas Terpadu, Panel Keuangan, Chat Admin, dan Member Promosi memiliki handler nyata.
   - `06-deposit-member.png` sempat tampak kosong pada pengambilan pertama hanya karena di DB demo `arunika_owner_shots` `COMPANY_BANK_*` belum diisi di `SystemSetting` (efek data demo).
2. **Belum Aktif Secara Jujur Menunggu Konfigurasi Produksi**:
   - **Payment Gateway Xendit** (`QRIS_AUTO` / `VA_AUTO` / `Disbursement`): di lingkungan lokal/demo berjalan via mode `XENDIT_MOCK` atau menonaktifkan kanal jika env `XENDIT_SECRET_KEY` & `XENDIT_WEBHOOK_TOKEN` kosong.
   - **Google Login**: tombol Google pada `/login` & `/register` nonaktif/tidak muncul bila `NEXT_PUBLIC_GOOGLE_CLIENT_ID` kosong.
   - **Adaptor Email (`EMAIL_NOTIFICATIONS_ENABLED=false`)**: nonaktif jujur hingga kredensial Resend/SMTP diisi.
   - **Cron Backup & Alert Eksternal (`OPS_ALERT_WEBHOOK_URL`)**: siap pakai, menunggu penjadwalan cron dan URL webhook di server VPS.

---

## 5. Klasifikasi Ringkas & Urutan Rekomendasi Perbaikan

### Kritis (1 Temuan — Bug Nyata)
1. **`RpNaN` pada Estimasi Biaya Batch Member Promosi (`corporate/promo/page.tsx`)**: Ubah `requestedEstimatedCost` menjadi `totalEstimatedCost` (atau kembalikan keduanya dengan fallback aman) dan perkuat helper `rp(n)` di seluruh halaman korporat agar mengembalikan `Rp0` bila `!Number.isFinite(n)`.

### Mayor (4 Temuan)
2. **Tambahkan Riwayat Deposit Lengkap & Lihat Bukti Sendiri pada Member (`DepositTab.tsx`, `member/dashboard`, `/api/deposits`)**: Tampilkan daftar seluruh deposit lintas siklus (tanggal, metode, komponen pokok + aktivasi + bank + kode unik, referensi gateway, alasan tolak, dan tombol lihat bukti transfer yang aman khusus pemilik/admin).
3. **Lengkapi Detail Riwayat WD & Bukti Transfer WD (`WalletTab.tsx`, `member/dashboard`, `Withdrawal` schema)**: Tampilkan tanggal pengajuan/selesai, biaya bank di tabel desktop, referensi gateway (`externalId`), serta dukungan unggah/tampil bukti transfer WD manual oleh admin saat menyetujui WD.
4. **Perjelas Label & Subtitel Kartu di Panel Keuangan (`corporate/finance`)**: Ubah istilah `"Selisih Bersih Periode"` menjadi `"Arus Kas Bersih Periode"` dengan catatan eksplisit bahwa itu bukan laba/rugi dan tidak mencerminkan saldo kas total; samakan penjelasan subtitel agar tidak membingungkan antara `totalAmount` dan `companyWdFeeShare`.
5. **Pengaman Input & Formatter `rp()` Global**: Ekstrak `formatRupiahSafe(n)` terpusat dengan guard `Number.isFinite(Number(n))` untuk mencegah `RpNaN` di seluruh komponen.

### Minor (2 Temuan)
6. **Ekspor Riwayat Transaksi Pribadi CSV/PDF Ringan untuk Member**: Member baru memiliki ekspor JSON di Profil; opsi cetak/ringkas mutasi pribadi akan membantu saat komplain.
7. **Pengingat Konfigurasi Awal di Panel Korporat**: Jika `COMPANY_BANK_ACCOUNT` atau `NEXT_PUBLIC_GOOGLE_CLIENT_ID` belum diset di produksi, tampilkan banner petunjuk admin yang jelas (sebagian sudah ada di `/corporate/tasks` untuk gateway).
