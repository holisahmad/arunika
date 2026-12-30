# Laporan Audit Konsistensi Angka, Format Rupiah, Tanggal, Persen, dan Bahasa User — Arunika

- **Tanggal**: 30 Desember 2026
- **Acuan**: `docs/ARUNIKA-AUDIT-KONSISTENSI-ANGKA-BAHASA.md`
- **Status**: **Lulus Uji Runtime (0 `RpNaN`, 0 Enum Mentah, 0 Overflow pada 32/32 Pengecekan 5 Role)**; ditemukan **0 Kritis**, **1 Mayor (Risiko Laten Formatter)**, dan **5 Minor (Perapian Konsistensi)**.

---

## 1. Ringkasan Klasifikasi Temuan

| Tingkat | ID | Temuan & Lokasi Bukti |
| --- | --- | --- |
| **Kritis** | — | **0 temuan.** Tidak ada `RpNaN`/`NaN`/`Infinity`/`undefined` maupun enum mentah yang muncul di UI aktif seluruh role, dan tidak ada mismatch field API-UI yang aktif. |
| **Mayor** | **M1** | **`formatRupiah` di `src/components/ui/MoneyText.tsx:3-7` tidak menjaga `Number.isFinite`**: komponen `<MoneyText amount={...} />` dipakai di `src/app/corporate/finance/page.tsx:534-593`, `src/app/corporate/page.tsx:797,836`, `src/app/help/page.tsx:886,892`, `src/components/dashboard/DepositTab.tsx:397-913`, dan `src/components/dashboard/OverviewTab.tsx:418-443`. Bila nilai `NaN`/`undefined` masuk ke `MoneyText`, `Math.round` + `Intl.NumberFormat("id-ID")` akan menghasilkan `"RpNaN"`. |
| **Minor** | **m1** | **Inkonsistensi tanda negatif antara `formatRupiahSafe` dan `MoneyText`**: `formatRupiahSafe` (`src/lib/ui-labels.ts:18-22`) menghasilkan `"Rp-100.000"` untuk angka negatif, sedangkan `formatRupiah` (`src/components/ui/MoneyText.tsx:3-7`) menghasilkan `"-Rp100.000"`. |
| **Minor** | **m2** | **Formatter Rupiah inline & spasi `Rp` belum seragam**: masih terdapat `.toLocaleString("id-ID")` manual di `src/app/corporate/promo/page.tsx:458,461,492`, `src/components/dashboard/DepositTab.tsx:455`, `src/components/dashboard/WalletTab.tsx:194,201,237-250`, `src/components/QrisVisual.tsx:80` (`"Rp "` berspasi), `src/lib/wallet-service.ts:93,187,223,279` (campuran `"Rp "` dan `"Rp"`), `src/lib/member-onboarding.ts:283,300,312`, dan `src/app/api/notifications/route.ts:156,176,205,485`. |
| **Minor** | **m3** | **Sisa kata `"slot"` di UI korporat**: `src/app/corporate/finance/page.tsx:639` (`"slot terbuka"`) dan `src/app/corporate/promo/page.tsx:685,687` (`"slot Tahap 1"`, `"dari ... slot"`), sementara sisi member (`src/components/ui/SlotProgress.tsx:71`) sudah memakai `"Mitra"`. |
| **Minor** | **m4** | **Sisa kata teknis `"Pending"` di teks UI**: `src/app/corporate/page.tsx:1124` (`"Sedang Diajukan (Pending)"`), `src/app/corporate/chat/page.tsx:1518` (`"Alasan Pending:"`), dan `src/app/help/page.tsx:501` (`"Info Pending:"`). |
| **Minor** | **m5** | **Formatter tanggal/angka terdesentralisasi**: pemformatan tanggal `.toLocaleString("id-ID", ...)` diulang di `corporate/finance/page.tsx:1049`, `corporate/page.tsx:737`, `DepositTab.tsx:339,381,832,890`, `NetworkTab.tsx:72`, `OverviewTab.tsx:143`, `WalletTab.tsx:584,594,654,665`, dan `src/lib/admin-assistance.ts:62`, sedangkan `AppShell.tsx:69` & `PublicShell.tsx:25` memakai `Intl.DateTimeFormat("id-ID")`. |

---

## 2. Inventaris Pemakaian & Pemeriksaan Risiko
- **Persen & `.toFixed()`**: Seluruh `.toFixed()` di UI berada pada konteks aman dengan guard (`src/app/corporate/ebooks/page.tsx:452` ukuran MB, `src/app/ebooks/page.tsx:54,57` singkatan `jt`/`rb`, `src/components/HeroProductShowcase.tsx:72-73` koordinat CSS). Tidak ditemukan pembagian tanpa penjagaan di TSX.
- **Pesan Error API (`src/app/api/`)**: Seluruh respons error pada rute yang dipindai (`activity/live`, `admin/controls`, `auth/*`, `bank-account`, dll.) menggunakan Bahasa Indonesia yang jelas tanpa membocorkan stack trace.
- **Enum & Label Terpusat**: `src/lib/ui-labels.ts` memetakan `ROLE_LABELS`, `CYCLE_STATUS_OPTIONS`, `DEPOSIT_STATUS_LABELS`, `WITHDRAWAL_STATUS_LABELS`, dan lainnya dengan fallback aman Bahasa Indonesia.

---

## 3. Bukti Uji Database Terisolasi & Visual 5 Role (`414x896` & `1440x900`)
Pengujian Headless Chrome dijalankan terhadap server terisolasi (`127.0.0.1:3120`) dengan database sementara `arunika_audit_lang` (sudah dibersihkan dengan `DROP DATABASE` setelah selesai):
- **Cakupan Role & Rute (32 pengecekan)**:
  - `GUEST` (`/r/nadiapratama`, `/ketentuan`, `/help`)
  - `MEMBER` (`/dashboard`, `/dashboard?tab=deposit`, `/dashboard?tab=wallet`, `/marketing`)
  - `COMPANY_MAIN` (`/corporate`, `/corporate/finance`)
  - `ADMIN_MEMBER` (`/corporate`, `/corporate/tasks`, `/corporate/promo`)
  - `CONSULTANT` (`/corporate`)
  - `DEVELOPER` (`/corporate`, `/corporate/finance`, `/corporate/promo`)
- **Hasil**: **32/32** pengecekan menghasilkan `overflowPx: 0`, `badToken: null` (0 `RpNaN`/`NaN`/`Infinity`/`undefined`), `rawEnum: null` (0 enum mentah), dan `errs: 0`.

---

## 4. Rekomendasi Formatter Terpusat Ringan & Test Regresi
1. **Satukan Formatter di `src/lib/ui-labels.ts`** (ringan, tanpa dependency baru):
   - Perbarui `formatRupiahSafe(value: unknown)` agar menangani angka negatif secara konsisten sebagai `"-Rp100.000"` (`num < 0 ? "-Rp..." : "Rp..."`), dan arahkan `formatRupiah` di `src/components/ui/MoneyText.tsx` untuk memanggil `formatRupiahSafe` sehingga `<MoneyText>` kebal terhadap `NaN`/`undefined`/`null`/`Infinity`.
   - Tambahkan helper ringan `formatDateTimeId(value: Date | string | null | undefined)` dan `formatNumberId(value: unknown)` untuk menggantikan pengulangan `.toLocaleString("id-ID")` di UI dan notifikasi.
2. **Perapian Istilah UI**:
   - Ganti sisa kata `"slot"` di `corporate/finance/page.tsx:639` dan `corporate/promo/page.tsx:685,687` menjadi `"posisi"` / `"mitra"`, serta ganti `"Pending"` di `corporate/page.tsx:1124`, `corporate/chat/page.tsx:1518`, dan `help/page.tsx:501` menjadi `"Menunggu Verifikasi"` / `"Alasan Tertunda"` / `"Info Antrean"`.
3. **Test Regresi**:
   - Tambahkan unit test di `tests/ui-labels.test.mjs` untuk memverifikasi `formatRupiahSafe` (negatif `-Rp...`, `NaN`, `Infinity`, `null`, `undefined`), `MoneyText` / `formatRupiah` aman terhadap non-finite, serta `formatDateTimeId` aman terhadap input tanggal tidak valid.
