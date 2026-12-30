# Audit Konsistensi Angka, Format Rupiah, Tanggal, Persen, dan Bahasa User — Arunika

- **Tanggal**: 30 Desember 2026
- **Sifat Audit**: *Read-only* terhadap seluruh kode aplikasi existing dan database utama (tidak ada modifikasi kode aplikasi, tidak ada `commit`, `push`, atau `deploy`).
- **Laporan Hasil**: `docs/audit-konsistensi-angka-bahasa-2026-12-30/LAPORAN.md`

---

## 1. Ruang Lingkup Audit
1. **Inventaris Formatter**: Seluruh pemakaian `formatRupiahSafe`, `formatRupiah`/`MoneyText`, `toLocaleString`, `Intl.NumberFormat`, `Intl.DateTimeFormat`, `toFixed`, `Math.*`, dan operasi pembagian di `src/app/`, `src/components/`, serta `src/lib/`.
2. **Keamanan Numerik (`NaN` / `Infinity` / `null` / `undefined`)**: Penelusuran potensi `RpNaN`, pembagian dengan nol, serta kecocokan nama field payload API terhadap UI.
3. **Konsistensi Bahasa User & Istilah**:
   - Enum/status mentah yang berisiko lolos ke JSX.
   - Pesan error API & action toast.
   - Sisa istilah `"slot"` vs `"mitra"` dan istilah Inggris teknis (`Pending`, dll.) di UI.
4. **Uji Runtime Terisolasi & Visual 5 Role**:
   - Pengujian lintas peran (`GUEST`, `MEMBER`, `COMPANY_MAIN`, `ADMIN_MEMBER`, `CONSULTANT`, `DEVELOPER`) pada viewport `414x896` dan `1440x900` di database terisolasi (`arunika_audit_lang`, dibersihkan sesudahnya).
