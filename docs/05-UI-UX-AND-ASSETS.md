# 05 — UI/UX Design System, Mobile-First App Shell & Asset Pipeline

> **Prinsip Utama:** *Anti-AI-Slop*, **Warna Dasar Merah** yang tegas & berwibawa, **Mobile-First layaknya Aplikasi Android Native** dengan tata letak yang berbeda nyata dari versi Desktop, serta optimasi aset **WebP**.

---

## 1. Identitas Visual & Palet Warna (Red-First Corporate)

- **Primary Crimson Red**: `#DC2626` (aksi utama, CTA, indikator aktif)
- **Deep Maroon / Ruby**: `#991B1B` & `#7F1D1D` (header gradasi terukur, status badge premium)
- **Surface & Canvas**:
  - Light mode bersih: `#FAFAFA` (background), `#FFFFFF` (card dengan border halus `#E5E7EB`, bukan drop-shadow berlebihan).
  - Dark accent card (khusus kartu saldo/VIP): `#18181B` dengan aksen merah `#EF4444`.
- **Tipografi**: `Plus Jakarta Sans` (heading tegas & modern) + `Inter` (body super terbaca) + `JetBrains Mono` (`tabular-nums` wajib untuk semua nominal Rupiah & kode unik).
- **Anti-AI-Slop Checklist**:
  - Tidak ada gradien ungu-biru generik atau teks klise AI.
  - Hierarki angka jelas: Nominal Siap WD vs Locked vs Referral dipisahkan secara visual dengan label yang jujur.
  - Micro-copy dalam Bahasa Indonesia natural, singkat, dan langsung ke aksi.

---

## 2. Perbedaan Tata Letak Mobile vs Desktop (Adaptive Shell)

| Elemen | Tampilan Mobile (`< 768px`, Android App-Like) | Tampilan Desktop (`>= 768px`, Executive Workspace) |
|---|---|---|
| **Navigasi Utama** | **Bottom Navigation Bar** tetap di bawah (5 ikon: Beranda, Jaringan, Dompet/WD, eBook, Profil/Help) + Floating Action Button (FAB) bila perlu | **Collapsible Left Sidebar** + Top Command/Status Bar |
| **Modal & Form Aksi** | **Bottom-Up Sheet / Drawer** (geser dari bawah seperti Android Material 3) untuk Deposit, WD, Lock Rekening, dan Filter | **Centered Dialog / Side Inspector Panel** |
| **Daftar Data** | **Swipeable / Touch-Friendly Cards** dengan jarak sentuh minimal `44px` | **Multi-Column Bento Grid & Data Table** dengan sorting/export |
| **Scrolling & Transisi** | **Soft Scrolling** (`scroll-behavior: smooth`), overscroll feel rapi, animasi transisi **bottom-up** yang ringan (GPU-accelerated `transform`/`opacity`) | Smooth scroll + split-pane scroll independen |

---

## 3. Animasi Parallax & Interaksi

1. **Landing Page Parallax**:
   - Hero section menggunakan layered parallax ringan berbasis `requestAnimationFrame` / CSS `transform: translate3d(...)` dengan `prefers-reduced-motion` fallback agar tetap 60fps di HP kelas menengah.
   - Reveal section **bottom-up** saat scroll (`IntersectionObserver`) untuk alur 3 tahap, simulasi hasil, dan sinopsis eBook.
2. **Help Center Terintegrasi (`/help`)**:
   - Tersedia di menu utama maupun tombol bantuan cepat (`?`) pada halaman Deposit, WD, Jaringan, dan Rekening Bank.

---

## 4. Pipeline Gambar WebP & Pembuatan Aset Brand

1. **Kompresi Otomatis WebP (`sharp`)**:
   - Semua gambar statis dan **upload bukti transfer member** otomatis dikonversi & dikompresi ke format **`.webp`** (resolusi max `1280px`, kualitas `80%`), memangkas ukuran file hingga ~70-85% tanpa mengurangi keterbacaan struk transfer.
2. **Aset Brand yang Dibuatkan**:
   - **Logo Utama** (`logo.svg` + `logo.webp`): Simbol geometris perisai/simpul 5-titik berwarna merah ruby yang melambangkan jaringan 5 member yang kokoh.
   - **Favicon & App Icons**: `favicon.ico`, `icon-192.webp` / `.png`, `icon-512.webp` / `.png`, `apple-touch-icon.png` + `manifest.webmanifest` (siap PWA / Android TWA).
   - **Ilustrasi Pendukung (WebP)**: Hero banner landing page, ilustrasi 3 tahap pertumbuhan, dan cover placeholder eBook.
