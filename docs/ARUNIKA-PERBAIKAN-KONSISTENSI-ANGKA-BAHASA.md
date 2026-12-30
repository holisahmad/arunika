# Perbaikan Konsistensi Angka, Format Rupiah, Tanggal, Persen, dan Bahasa User — Arunika

- **Tanggal**: 30 Desember 2026
- **Sumber Temuan**: `docs/audit-konsistensi-angka-bahasa-2026-12-30/LAPORAN.md`
- **Batasan**: Tidak mengubah logika bisnis FIFO maupun mutasi saldo.

---

## 1. Perbaikan yang Diterapkan

1. **Formatter Terpusat Finite-Safe (`src/lib/ui-labels.ts` & `src/components/ui/MoneyText.tsx`)**
   - `formatRupiahSafe(value: unknown)`: Mengembalikan `"Rp0"` untuk `NaN`/`null`/`undefined`/`Infinity`, serta memformat angka negatif secara konsisten sebagai `"-Rp100.000"`.
   - `formatNumberId(value: unknown)`: Memformat angka bulat Bahasa Indonesia dengan fallback `"0"` untuk nilai non-finite.
   - `formatDateTimeId(value, options)`: Memformat tanggal/waktu `id-ID` secara aman dengan fallback `"—"` untuk nilai kosong atau tanggal tidak valid.
   - `MoneyText.tsx`: `formatRupiah` kini mendelegasikan ke `formatRupiahSafe` sehingga `<MoneyText>` aman terhadap `NaN`/`null`/`undefined`/`Infinity` termasuk pada mode `signed`.

2. **Penyeragaman Pemakaian di UI**
   - `src/app/corporate/promo/page.tsx`: Menyeragamkan 3 pesan toast nominal menggunakan `rp(...)` (`formatRupiahSafe`) serta mengganti sisa kata `"slot"` di peringatan antrean FIFO menjadi `"posisi"`.
   - `src/app/corporate/finance/page.tsx`: Mengganti `"slot terbuka"` menjadi `"posisi terbuka"` dan memakai `formatDateTimeId` pada daftar riwayat pengecualian.
   - `src/app/corporate/page.tsx`: Mengganti `"Sedang Diajukan (Pending)"` menjadi `"Menunggu Verifikasi"`, serta memakai `formatDateTimeId` & `formatNumberId`.
   - `src/app/corporate/chat/page.tsx` & `src/app/help/page.tsx`: Mengganti `"Alasan Pending:"` menjadi `"Alasan Tertunda:"` dan `"Info Pending:"` menjadi `"Info Antrean:"`.
   - `src/components/dashboard/DepositTab.tsx`, `WalletTab.tsx`, `NetworkTab.tsx`, `OverviewTab.tsx`, `QrisVisual.tsx`: Menyeragamkan `.toLocaleString("id-ID")` ke `formatRupiahSafe` dan `formatDateTimeId`.

3. **Test Regresi (`tests/ui-labels.test.mjs`)**
   - Menambahkan pengujian `formatRupiahSafe` (termasuk angka negatif `-Rp...`), `MoneyText` / `formatRupiah` terhadap input non-finite, `formatNumberId`, dan `formatDateTimeId`.
