# Laporan Audit SEO, Social Sharing, & Tampilan Tautan Publik Final — Arunika

- **Tanggal**: 30 Desember 2026
- **Lingkungan Uji**: Server produksi lokal (`next start -p 3114`, `arunika_audit_seo` sudah di-DROP pasca-audit) dengan simulasi crawler `WhatsApp/2.23.20.0` dan Chrome Headless `414x896`.

---

## 1. Hasil Simulasi Crawler & Pemeriksaan Metadata

| Rute | HTTP | `robots` Meta / Header | `canonical` | `og:title` & `og:image` | Catatan |
| :--- | :---: | :--- | :--- | :--- | :--- |
| `/` | `200` | default (index) | `http://localhost:3000` | Ada (`hero-parallax.webp`) | Mewarisi `NEXT_PUBLIC_APP_URL` saat `next build` meski `APP_URL` diubah saat runtime. |
| `/r/seomember1` | `200` | default (index) | `http://localhost:3000/r/seomember1` | Ada (`Undangan Rina Kusuma (@seomember1)`) | Nama/username pengajak tampil jelas; klaim jujur. |
| `/r/promotest1` | `404` | `noindex` | - | - | Akun `PROMO` diblokir dengan benar. |
| `/ketentuan` | `200` | default | Tidak ada | Tidak ada (mewarisi title/desc root) | Sebaiknya memiliki `title`, `description`, & `canonical` khusus. |
| `/help` | `200` | default | Tidak ada | Tidak ada (mewarisi title/desc root) | Sebaiknya memiliki `title`, `description`, & `canonical` khusus. |
| `/login` & `/register` | `200` | default | Tidak ada | Tidak ada | Bisa diberi metadata ringkas atau `noindex` untuk `/login`. |
| `/preview/[token]` | `200` | `noindex, nofollow` | - | Ada (`Pratinjau: ...`, cover `/api/preview/.../cover`) | `X-Robots-Tag: noindex` juga terpasang di endpoint gambar/cover. |
| `/dashboard`, `/corporate`, `/ebooks/.../read` | `200` | `null` (hanya di `robots.txt`) | - | - | Tidak membocorkan nama/saldo/rekening/token di HTML SSR, namun belum ada meta `robots: noindex`. |
| `/robots.txt` & `/sitemap.xml` | `200` | `Allow: /, /ketentuan, /help`; `Disallow: /dashboard, /corporate, /marketing, /ebooks, /api/, /preview/` | - | - | Ter-prerender statis (`○`) saat `next build`, sehingga URL memakai hasil build-time (`http://localhost:3000`). |

- **Gambar OG (`/images/hero-parallax.webp`)**: HTTP `200`, format `webp`, dimensi `1200x640`, ukuran ringan `7.024` bytes, `Cache-Control: public, max-age=0`.
- **Ikon & Manifest**: `/manifest.webmanifest`, `/favicon.png`, `/apple-touch-icon.png`, `/icon-192.png`, `/icon-512.png`, dan `themeColor` (`#DC2626`) tersedia lengkap.
- **Visual `414x896`**: `landing-414x896.png`, `referral-414x896.png`, dan `preview-414x896.png` tampil rapi, Bahasa Indonesia konsisten, kartu *"Diajak oleh Rina Kusuma (@seomember1)"* terlihat jelas, dan `overflowPx: 0`.

---

## 2. Daftar Temuan (Kritis / Mayor / Minor) & Rekomendasi

### Kritis
- **Tidak ada temuan Kritis.** Tidak ada kebocoran data sensitif (saldo, rekening, token) pada HTML SSR halaman privat, akun `PROMO` ditolak (`404` + `noindex`), pratinjau eBook memakai `noindex, nofollow`, dan tidak ada janji penghasilan pasti.

### Mayor (2 Temuan)
1. **`NEXT_PUBLIC_APP_URL` Ter-Inline Saat Build & `robots.ts`/`sitemap.ts` Statis Memicu `localhost:3000` Jika Build Tidak Dijalankan Ulang dengan Domain Final**
   - **Bukti**: Meskipun server dijalankan dengan `APP_URL=https://arunika.example.id`, `crawl-results.json` tetap mencatat `canonical`, `og:image`, `robots.txt`, dan `sitemap.xml` berisi `http://localhost:3000` karena `getPublicBaseUrl()` memprioritaskan `process.env.NEXT_PUBLIC_APP_URL` (yang di-inline saat `next build`) dan `robots.ts`/`sitemap.ts` di-prerender statis.
   - **Rekomendasi**: Di server kode, prioritaskan `process.env.APP_URL` di atas `NEXT_PUBLIC_APP_URL` pada `getPublicBaseUrl()` (khusus server-side) serta tandai `export const dynamic = "force-dynamic"` pada `robots.ts` dan `sitemap.ts`, **atau** pastikan prosedur deploy selalu menjalankan `npm run build` setelah `NEXT_PUBLIC_APP_URL` diisi domain produksi final.
2. **Halaman Privat (`/dashboard`, `/corporate/*`, `/ebooks/*`, `/marketing`) Belum Memasang Meta `robots: noindex` Selain `Disallow` di `robots.txt`**
   - **Bukti**: Crawler menerima `robots: null` pada `/dashboard`, `/corporate`, dan `/ebooks/scale-ebook-1/read`.
   - **Rekomendasi**: Tambahkan metadata `robots: { index: false, follow: false }` pada layout/wrapper privat (`/dashboard`, `/corporate`, `/ebooks`, `/marketing`, `/buat-password-baru`) agar tetap tidak terindeks meskipun ditautkan dari situs eksternal.

### Minor (3 Temuan)
3. **Metadata Khusus `/ketentuan` dan `/help` Belum Didefinisikan**: Saat ini mewarisi `title` dan `description` yang sama persis dengan landing `/`; tambahkan metadata khusus agar hasil pencarian Google membedakan halaman Ketentuan, Pusat Bantuan, dan Landing.
4. **Format `og:image` WebP (`1200x640`)**: Berfungsi baik di browser dan WhatsApp modern, namun beberapa scraper OG lawas lebih kompatibel dengan PNG/JPEG `1200x630`.
5. **Belum Ada Structured Data (`application/ld+json`)**: Opsional, dapat menambahkan JSON-LD `Organization` / `WebSite` ringan di landing `/`.
