# Perbaikan Aksesibilitas dan Pengalaman Perangkat Nyata Arunika

Tanggal: 2026-12-29
Sumber: `docs/audit-aksesibilitas-perangkat-nyata-2026-12-29/LAPORAN.md`

## Wajib diperbaiki

1. Dialog dan bottom sheet bersama: Escape menutup, `role=dialog`, `aria-modal=true`, label dialog, fokus awal masuk dialog, Tab tetap di dalam selama terbuka, fokus kembali ke tombol pembuka saat tutup, tombol tutup minimal 44x44px.
2. Target sentuh mobile minimal 44px: ikon header, indikator banner, tombol kecil, tab/filter Panel Korporat dan chat admin, checkbox register beserta labelnya, tombol toast/aksi kecil. Desktop boleh tetap ringkas bila target pointer aman, tetapi jangan mengecilkan mobile.
3. Kontras teks minimal 4.5:1 untuk teks kecil: abu muda di latar putih, abu di kartu gelap, merah navigasi bawah aktif, label kosong/posisi/aktivitas, teks korporat kartu gelap. Pertahankan identitas merah Arunika.
4. Semua input pencarian/filter dan kontrol direktori/pengaturan mempunyai label terlihat atau `aria-label` Bahasa Indonesia yang jelas: eBook, Panel Korporat, chat admin, kelola eBook, Panel Keuangan, deposit/WD gateway.
5. Urutan heading dashboard tidak melompat; satu h1 per halaman dan h2/h3 berurutan masuk akal.
6. Toast/status penting memakai live region sopan agar pembaca layar mengumumkan berhasil/gagal tanpa mengganggu.
7. Fokus keyboard terlihat jelas di semua tombol, tautan, tab, input, dan kartu yang dapat diklik.
8. Zoom teks 200% dan viewport 360/414/768/1440 tidak overflow horizontal, bottom navigation tidak menutup tombol penting, safe-area dihormati.
9. Reduced motion menghentikan parallax/animasi non-esensial.

## Batas

- Jangan mengubah logika bisnis, keuangan, gateway, role, atau database.
- Server ringan: tanpa library aksesibilitas besar bila dapat dikerjakan komponen bersama.
- Bahasa user tetap Bahasa Indonesia informatif.

## Verifikasi

- Ulangi audit terisolasi viewport 360x740, 414x896, 768x1024, 1440x900.
- Keyboard saja: buka/tutup dialog Escape, Tab trap, fokus kembali, fokus terlihat.
- Ukur target sentuh mobile dan kontras contoh temuan.
- Periksa label input dan heading.
- Typecheck, seluruh test, build.
- Visual Chrome 414x896 dan 1440x900 halaman publik/member/korporat/deposit/dompet.
- Jangan commit, push, atau deploy.
