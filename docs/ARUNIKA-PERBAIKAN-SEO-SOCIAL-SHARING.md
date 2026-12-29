# Perbaikan Audit SEO, Social Sharing, & Tampilan Tautan Publik — Arunika

- **Tanggal**: 30 Desember 2026
- **Sumber Temuan**: `docs/audit-seo-social-sharing-2026-12-30/LAPORAN.md`
- **Batasan**: Tidak mengubah database utama maupun logika bisnis, dan tidak menulis secret.

---

## 1. Perbaikan yang Diterapkan

1. **Prioritas `APP_URL` Runtime & Rute `robots.ts`/`sitemap.ts` Dinamis**
   - `src/lib/landing-data.ts`: `getPublicBaseUrl()` kini memprioritaskan `process.env.APP_URL` runtime server-side di atas `process.env.NEXT_PUBLIC_APP_URL` dan menolak URL yang mengandung username/password.
   - `src/app/robots.ts` dan `src/app/sitemap.ts`: Ditandai `export const dynamic = "force-dynamic"` agar selalu mengikuti `APP_URL` aktif tanpa ter-bake `http://localhost:3000` saat build.
   - **Catatan Penting Deploy**: Build ulang (`npm run build`) setelah `NEXT_PUBLIC_APP_URL` diisi domain produksi final **tetap wajib** karena komponen/variabel publik sisi client (`NEXT_PUBLIC_*`) di-inline saat build.

2. **Metadata `noindex, nofollow` pada Halaman Privat & Auth**
   - Menambahkan layout server metadata `robots: { index: false, follow: false }` pada `/dashboard`, `/corporate` (beserta seluruh sub-rute), `/ebooks`, `/marketing`, `/buat-password-baru`, dan `/login`.

3. **Metadata Khusus & Canonical Publik + JSON-LD**
   - Menambahkan metadata `title`, `description`, dan `canonical` khusus pada `/ketentuan`, `/help`, dan `/register`.
   - Menambahkan JSON-LD `Organization` dan `WebSite` ringan pada landing `/` (`src/app/page.tsx`) tanpa klaim palsu.

4. **Gambar `og:image` PNG `1200x630` Kompatibel Scraper Lama**
   - Membuat `public/images/og-arunika.png` (`1200x630`, `~53 KB`) dari aset existing `public/images/hero-parallax.webp`, serta memperbarui rujukan `og:image` & `twitter:image` pada `/` dan `/r/[username]`.
