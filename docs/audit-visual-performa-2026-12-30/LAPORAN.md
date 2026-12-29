# Laporan Audit Visual & Performa Request-Minimal — Arunika

- **Tanggal**: 30 Desember 2026
- **Lingkungan Uji**: Server produksi lokal (`next start -p 3107`, cache dinonaktifkan per muat halaman), database terisolasi `arunika_audit_perf` (sudah di-DROP pasca-audit), dan Chrome Headless lokal via CDP (`24` skenario: `12` halaman × `2` viewport).

---

## 1. Matriks Hasil Pengukuran per Halaman & Viewport

| Halaman | Viewport | Req | Total (KB) | Waktu Muat (ms) | Overflow (px) | Clipped | Console/JS Err | CLS | Duplikasi API | Aset Terbesar |
| :--- | :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | :--- | :--- |
| `/` (Landing) | `414x896` | 21 | 315.7 | 2754 | 0 | 0 | 0 | 0 | - | chunk JS (`71.8 KB`) |
| `/` (Landing) | `1440x900` | 28 | 347.5 | 2245 | 0 | 0 | 0 | 0 | - | chunk JS (`71.8 KB`) |
| `/login` | `414x896` | 32 | 463.2 | 2263 | 0 | 0 | 0 | 0 | - | `/gsi/client` (`105.5 KB`) |
| `/login` | `1440x900` | 32 | 462.1 | 2226 | 0 | 0 | 0 | 0 | - | `/gsi/client` (`104.7 KB`) |
| `/register` | `414x896` | 30 | 460.6 | 2271 | 0 | 0 | 0 | 0 | - | `/gsi/client` (`104.6 KB`) |
| `/register` | `1440x900` | 30 | 460.6 | 2245 | 0 | 0 | 0 | 0 | - | `/gsi/client` (`104.7 KB`) |
| `/ketentuan` | `414x896` | 27 | 344.7 | 2229 | 0 | 0 | 0 | 0 | - | chunk JS (`71.8 KB`) |
| `/ketentuan` | `1440x900` | 27 | 344.7 | 2213 | 0 | 0 | 0 | 0 | - | chunk JS (`71.8 KB`) |
| `/help` | `414x896` | 28 | 345.1 | 2223 | 0 | 0 | 0 | 0 | - | chunk JS (`71.8 KB`) |
| `/help` | `1440x900` | 28 | 345.1 | 2217 | 0 | 0 | 0 | 0 | - | chunk JS (`71.8 KB`) |
| `/marketing` | `414x896` | 38 | 425.2 | 2276 | 0 | 0 | 0 | 0 | `GET /api/notifications` (`2x`) | chunk JS (`71.8 KB`) |
| `/marketing` | `1440x900` | 40 | 429.8 | 2214 | 0 | 0 | 0 | 0 | `GET /api/notifications` (`2x`) | chunk JS (`71.8 KB`) |
| `/dashboard` | `414x896` | 33 | 395.8 | 2219 | 0 | 0 | 0 | 0 | `GET /api/notifications` (`2x`) | chunk JS (`71.8 KB`) |
| `/dashboard` | `1440x900` | 39 | 425.4 | 2220 | 0 | 0 | 0 | 0 | `GET /api/notifications` (`2x`) | chunk JS (`71.8 KB`) |
| `/ebooks` | `414x896` | 33 | 398.6 | 2230 | 0 | 0 | 0 | 0 | `GET /api/notifications` (`2x`) | chunk JS (`71.8 KB`) |
| `/ebooks` | `1440x900` | 38 | 426.7 | 2220 | 0 | 0 | 0 | 0 | `GET /api/notifications` (`2x`) | chunk JS (`71.8 KB`) |
| `/corporate` | `414x896` | 57 | 517.7 | 2268 | 0 | 0 | 0 | 0 | `GET /api/notifications` (`2x`) | chunk JS (`71.8 KB`) |
| `/corporate` | `1440x900` | 58 | 519.3 | 2216 | 0 | 0 | 0 | 0 | `GET /api/notifications` (`2x`) | chunk JS (`71.8 KB`) |
| `/corporate/finance` | `414x896` | 40 | 447.4 | 2220 | 0 | 0 | 0 | 0 | `GET /api/notifications` (`2x`) | chunk JS (`71.8 KB`) |
| `/corporate/finance` | `1440x900` | 47 | 480.1 | 2226 | 0 | 0 | 0 | 0 | `GET /api/notifications` (`2x`) | chunk JS (`71.8 KB`) |
| `/corporate/tasks` | `414x896` | 47 | 488.9 | 2233 | 0 | 0 | 0 | 0 | `GET /api/notifications` (`2x`) | chunk JS (`71.8 KB`) |
| `/corporate/tasks` | `1440x900` | 54 | 534.2 | 2225 | 0 | 0 | 0 | 0 | `GET /api/notifications` (`2x`) | chunk JS (`71.8 KB`) |
| `/corporate/promo` | `414x896` | 37 | 447.1 | 2218 | 0 | 0 | 0 | 0 | `GET /api/notifications` (`2x`) | chunk JS (`71.8 KB`) |
| `/corporate/promo` | `1440x900` | 47 | 493.3 | 2220 | 0 | 0 | 0 | 0 | `GET /api/notifications` (`2x`) | chunk JS (`71.8 KB`) |

*(Catatan: `Waktu Muat` mencakup jeda tunggu stabilisasi SPA `2200ms` setelah `Page.navigate` agar seluruh request asinkron selesai tertangkap.)*

---

## 2. Evaluasi Prinsip Server Ringan & Request Minimal

- **Visual & Layout**: Pada `24/24` skenario (`414x896` dan `1440x900`), **tidak ditemukan** horizontal overflow (`0 px`), elemen terpotong (`0`), CLS (`0`), maupun error console/runtime (`0`).
- **Ukuran Payload**: Seluruh halaman tergolong ringan (`315.7 KB` s.d. `534.2 KB` total transfer dengan cache dinonaktifkan). Chunk JS terbesar aplikasi hanya `71.8 KB`, sedangkan script eksternal terbesar adalah `/gsi/client` (~`105 KB`) pada `/login` & `/register`.
- **Polling & Tab Tersembunyi**: Seluruh 4 interval polling API (`src/app/corporate/chat/page.tsx`, `src/app/corporate/ebooks/page.tsx`, `src/app/corporate/promo/page.tsx`, dan `src/app/help/page.tsx`) sudah memeriksa `document.visibilityState === "visible"` sehingga tidak menembak API saat tab tersembunyi.

---

## 3. Daftar Temuan (Kritis / Mayor / Minor) & Rekomendasi Berdampak Terbesar

### Kritis
- **Tidak ada temuan Kritis.** Tidak ada error runtime, overflow horizontal, elemen terpotong, maupun polling liar saat tab tersembunyi.

### Mayor (1 Temuan)
1. **Duplikasi Request `GET /api/notifications` (2x per Muat Halaman Terautentikasi)**
   - **Bukti**: Pada seluruh 7 halaman terautentikasi (`/marketing`, `/dashboard`, `/ebooks`, `/corporate`, `/corporate/finance`, `/corporate/tasks`, `/corporate/promo`) di `414x896` maupun `1440x900`, `GET /api/notifications` dipanggil **2 kali** saat halaman dimuat.
   - **Akar Masalah**: `src/components/AppShell.tsx` merender `<TopbarNotificationBell userScope={username} />` di dua tempat terpisah (baris `390` untuk topbar mobile dan baris `428` untuk topbar desktop, salah satunya disembunyikan via CSS `md:hidden` / `hidden md:flex`). Karena keduanya tetap *mounted* di DOM React, masing-masing menjalankan `fetch('/api/notifications')`.
   - **Rekomendasi Berdampak Terbesar**: Angkat state/fetch notifikasi ke `AppShell` (single source of truth) lalu teruskan props ke kedua tampilan bel, atau bagikan cache/in-flight promise di modul client agar `GET /api/notifications` hanya ditembak **1 kali** per muat halaman (menghemat 50% beban query notifikasi di server).

### Minor (2 Temuan)
2. **Target Sentuh Tombol Filter Segmen di `/corporate` Mobile (`414x896`) Berukuran Tinggi `36px`**
   - **Bukti**: Tombol `"Global"`, `"Organik"`, dan `"Promosi"` pada `/corporate` mobile (`414x896`) tercatat berukuran tinggi `36px` (di bawah standar nyaman `44px`), dan beberapa pill tab navigasi di `/corporate` desktop (`1440x900`) setinggi `38px`.
   - **Rekomendasi**: Tingkatkan `min-h-[44px]` pada tombol filter segmen mobile di `/corporate` agar lebih nyaman disentuh.
3. **Script Google Sign-In (`/gsi/client`, ~`105 KB`) pada `/login` & `/register`**
   - **Bukti**: Menjadi aset tunggal terbesar (`~105 KB`) pada halaman auth.
   - **Rekomendasi**: Pertahankan perilaku lazy/async yang sudah ada (tidak menghalangi render SSR form login/register).

---

## 4. Bagian yang Belum Terverifikasi
- **Kondisi Jaringan Lambat (Slow 3G) & Data Besar**: Pengukuran dilakukan pada server lokal (`127.0.0.1:3107`) dengan database uji ringan (1 member + 4 akun korporat), sehingga belum mengukur waktu muat pada dataset ratusan/ribuan baris atau pembacaan eBook banyak halaman (`/ebooks/[id]/read`).
- **Perilaku Polling Jangka Panjang saat Tab Berpindah Fokus**: Penjagaan `document.visibilityState` diverifikasi melalui inspeksi kode sumber pada 4 file polling, bukan simulasi perpindahan tab berdurasi menit.
