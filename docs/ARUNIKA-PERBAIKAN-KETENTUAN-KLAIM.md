# Perbaikan Ketentuan, Klaim Marketing, & Konsistensi Aturan — Arunika

- **Tanggal**: 30 Desember 2026
- **Sumber Temuan**: `docs/audit-ketentuan-klaim-2026-12-30/LAPORAN.md`
- **Batasan**:
  - Hanya penyelarasan redaksi agar sesuai perilaku sistem nyata (bukan nasihat hukum final).
  - Tidak mengubah logika bisnis, formula, angka sistem, maupun skema database.

---

## 1. Daftar Penyelarasan yang Diterapkan

1. **Biaya Bank Deposit & WD (`Rp5.000` bawaan sesuai pengaturan aktif) & Maker-Checker (`>= Rp2.000.000`)**
   - `src/app/ketentuan/page.tsx` (Bagian 2): Mencantumkan biaya layanan/bank deposit & WD (bawaan `Rp5.000`, sesuai pengaturan aktif) serta verifikasi dua tahap (*maker-checker*) untuk penarikan minimal `Rp2.000.000`.
   - `src/app/help/page.tsx` (FAQ `deposit` & `wd`): Memperbarui rincian contoh deposit menjadi `Rp500.000 + Rp50.000 + biaya layanan/bank bawaan Rp5.000 + kode unik 3 digit (contoh total Rp555.666)` dan menambahkan biaya bank transfer WD serta verifikasi dua tahap untuk penarikan minimal `Rp2.000.000`.
   - `src/lib/marketing-materials.ts` (Slide 3, Naskah 1 menit, Naskah 5 menit) & `src/app/marketing/page.tsx` (Presentasi internal): Memperbarui rincian deposit dan WD agar konsisten dengan biaya bank bawaan `Rp5.000` dan *maker-checker* `>= Rp2.000.000`.
   - `src/components/LandingParallax.tsx`: Memperbarui contoh deposit awal menjadi `Rp555.666 (termasuk biaya bank bawaan Rp5.000 + contoh kode unik 666)`.

2. **Metode Pembayaran Deposit (Manual, QRIS, & Virtual Account)**
   - `src/app/ketentuan/page.tsx` (Bagian 2) & `src/app/help/page.tsx` (FAQ `deposit`): Menjelaskan bahwa deposit dapat dilakukan melalui transfer manual yang diverifikasi Admin Member atau kanal pembayaran otomatis (QRIS / Virtual Account) yang aktif di halaman Deposit.

3. **Masa Tunggu (Cooldown) 24 Jam Pasca-Unlock Rekening**
   - `src/app/ketentuan/page.tsx` (Bagian 3): Menambahkan keterangan penahanan sementara penarikan dana (WD) selama `24 jam` setelah rekening dibuka kuncinya demi keamanan akun.

4. **Syarat Referral Tahap 2**
   - `src/app/help/page.tsx` (FAQ `siklus`) & `src/components/LandingParallax.tsx`: Mengubah istilah `"2 referral baru"` menjadi `"minimal 2 referral langsung aktif pada siklus berjalan"` agar sesuai dengan `STAGE_REWARDS[2].minReferrals = 2`.

5. **Penghapusan Estimasi Waktu `7–14 hari` Tanpa Data Produksi**
   - `src/lib/marketing-materials.ts` (Slide 3 `honestNote` & Slide 7 `faq-keberatan`) & `src/components/DashboardBannerSlider.tsx` (`slide-estimasi`): Menghapus klaim rentang waktu `7–14 hari` dan mempertahankan penjelasan simulasi bersyarat yang jujur (kecepatan bergantung pada laju pertumbuhan komunitas di antrean FIFO dan pemenuhan syarat referral).

6. **Uji Regresi Konsistensi Redaksi**
   - `tests/marketing-materials.test.mjs`: Menambahkan pengecekan otomatis agar teks lama (`7–14 hari`, `550.666`, `2 referral baru`, `diverifikasi secara manual`) tidak kembali muncul dan informasi biaya bank `Rp5.000` serta *maker-checker* `Rp2.000.000` tetap terjaga.
