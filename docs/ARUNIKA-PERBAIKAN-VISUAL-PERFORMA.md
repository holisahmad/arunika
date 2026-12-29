# Perbaikan Visual & Performa Request-Minimal — Arunika

- **Tanggal**: 30 Desember 2026
- **Sumber Temuan**: `docs/audit-visual-performa-2026-12-30/LAPORAN.md`
- **Batasan**: Tidak mengubah logika bisnis maupun database utama; mempertahankan pemuatan Google Sign-In (`/gsi/client`) yang non-blocking.

---

## 1. Perbaikan yang Diterapkan

1. **Single Source of Truth Notifikasi di `AppShell` (`src/components/AppShell.tsx` & `src/components/TopbarSearchAndNotif.tsx`)**
   - Mengangkat state dan fetch `GET /api/notifications` ke `AppShell` dengan scope `${username}::${impersonatorId ?? ""}` agar pergantian akun maupun Mode Bantuan selalu mereset state dengan aman.
   - Kedua instance `TopbarNotificationBell` (topbar mobile dan topbar desktop) kini berbagi `SharedNotificationState` sehingga `GET /api/notifications` hanya dipanggil **1 kali** per muat halaman dan badge belum terbaca/aksi tandai terbaca selalu sinkron di kedua viewport.

2. **Peningkatan Target Sentuh Panel Korporat (`src/app/corporate/page.tsx`)**
   - Meningkatkan tinggi minimum tombol filter segmen (`Global`, `Organik`, `Promosi`), pill navigasi bagian (`Ringkasan`, `Antrean`, `Direktori`, `Ruang Chat`, `Kontrol Kritikal`), serta tautan banner pembekuan menjadi `min-h-[44px]` di mobile maupun desktop tanpa menyebabkan horizontal overflow.
