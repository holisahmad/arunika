# Laporan Audit Popularitas dan Konversi Arunika

Tanggal: 2026-12-29

## 1. Peta Corong Saat Ini & Titik Berhenti Terbesar

```
[1. Ditemukan / Dibagikan]
  ├─ Landing Utama (/) & Landing Referral (/r/[username])
  ├─ Materi Marketing (/marketing) -> Template WA / Medsos / Offline
  └─ Bagikan Pratinjau eBook (/preview/[token]) -> maks. 15 hal / 15%
        │
        ▼
[2. Registrasi & Atribusi]
  └─ /register?ref=... (+ cookie arunika_ref 30 hari)
        │  *Titik berhenti*: form panjang (nama, username, email, WA, kota, password, persetujuan),
        │  atribusi sumber (pratinjau vs landing referral) belum tercatat terpisah.
        ▼
[3. Member Non-Aktif (REGISTERED_UNPAID)]
  ├─ /dashboard (Ringkasan 3-poin, Checklist 6 langkah, CTA Deposit, Starter 30 hari)
  └─ /ebooks (2 eBook Starter gratis 30 hari, buku lain terkunci)
        │  *Titik berhenti terbesar*: transisi dari gratis (eBook Starter) ke transfer
        │  deposit awal Rp550.xxx (butuh bukti transfer manual + menunggu verifikasi Admin).
        ▼
[4. Deposit & Aktivasi]
  └─ /dashboard?tab=deposit -> Tagihan kode unik -> Upload bukti WebP -> Review Admin
        │
        ▼
[5. Member Aktif (STAGE_1_ACTIVE -> 2 -> 3 -> Reset)]
  └─ /dashboard?tab=network, /dashboard?tab=wallet, /ebooks (kuota 20/30/50)
```

---

## 2. Temuan Audit

### [MAYOR] 1. Belum Ada `robots.ts` dan `sitemap.ts` untuk Mesin Pencari
- **Bukti**: `Test-Path src/app/robots.ts` = `False` dan `Test-Path src/app/sitemap.ts` = `False`.
- **Dampak Konversi**: Mesin pencari tidak mendapat peta indeks halaman publik (`/`, `/ketentuan`, `/help`) dan tidak diarahkan menghindari rute privat/terproteksi (`/dashboard`, `/corporate`, `/api/*`, `/preview/*`).
- **Rekomendasi**: Tambahkan `src/app/robots.ts` (izinkan `/`, `/ketentuan`, `/help`; disallow `/dashboard`, `/corporate`, `/api`, `/preview`) dan `src/app/sitemap.ts` statis ringan.

### [MAYOR] 2. Celah Atribusi Konversi dari Pratinjau eBook ke Register & Deposit
- **Bukti**:
  - `src/components/PreviewReaderClient.tsx` mengirim event `{ action: "cta" }` ke `/api/preview/[token]` dan mengarahkan ke `/register?ref=${sharer.referralCode}`.
  - `src/app/api/auth/register/route.ts` hanya menyimpan `referredById` (siapa pengajaknya), tanpa mencatat **asal saluran** (`landing_referral` vs `ebook_preview` + `previewLinkId`) maupun metrik pendaftaran yang berasal dari pratinjau.
- **Dampak Konversi**: Tim marketing & admin tidak mengetahui berapa persen penerima pratinjau eBook yang benar-benar mendaftar dan membayar deposit aktif dibanding landing referral biasa.
- **Rekomendasi**: Gunakan parameter/cookie ringan tambahan (mis. `arunika_src=preview&pl=...` atau `sourceChannel`) dan tambah kolom agregat `registrationsCount` pada `EbookPreviewLink` (atau log agregat tanpa IP/UA) agar konversi pratinjau terukur akurat.

### [MAYOR] 3. Metadata Open Graph Bergantung pada `NEXT_PUBLIC_APP_URL`
- **Bukti**: `src/app/page.tsx` dan `src/app/r/[username]/page.tsx` memanggil `getPublicBaseUrl()`. Bila `NEXT_PUBLIC_APP_URL` tidak diset saat build/runtime, `metadataBase` tidak diset sehingga `openGraph.images` (`/images/hero-parallax.webp` atau `/api/preview/[token]/cover`) menjadi path relatif yang sering gagal di-scrape WhatsApp/Facebook.
- **Dampak Konversi**: Tautan referral atau pratinjau eBook yang dibagikan di WhatsApp berisiko tampil tanpa gambar pratinjau jika env domain belum terisi.
- **Rekomendasi**: Wajibkan pengisian `NEXT_PUBLIC_APP_URL` di checklist deploy produksi dan berikan fallback header `host`/`x-forwarded-proto` aman di `generateMetadata` bila env belum diset.

### [MINOR] 4. Belum Ada Ringkasan Corong (Funnel) di Panel Korporat
- **Bukti**: `/api/corporate/overview` & `/api/corporate/finance` menampilkan jumlah member per `CycleStatus` dan total transaksi, tetapi belum menghitung **laju konversi corong** (berapa yang daftar -> baca starter -> ajukan deposit -> aktif).
- **Dampak Konversi**: Perusahaan sulit melihat apakah hambatan terbesar ada di aktivasi deposit awal atau di pendaftaran.
- **Rekomendasi**: Tambahkan kartu ringkasan corong agregat ringan (tanpa query berat, memakai `count` / `groupBy` yang sudah ada).

### [MINOR] 5. Landing Referral Tidak Memiliki Counter Kunjungan/CTA Ringan
- **Bukti**: `/r/[username]` bersifat *stateless* (hanya set cookie `arunika_ref` lewat `RefCookieSetter`) tanpa mencatat agregat kunjungan atau klik tombol `Daftar Sekarang` / `Konsultasi WhatsApp`.
- **Dampak Konversi**: Member dan tim marketing belum mengetahui apakah masalah rendahnya pendaftaran berasal dari kurangnya klik tautan atau tingginya *drop-off* di form `/register`.
- **Rekomendasi**: Jika diperlukan nanti, catat agregat harian per saluran/referral (bukan per visitor/IP) dengan beacon ringan, atau mulai dari pengukuran register vs deposit terlebih dahulu.

### [POSITIF / KEPATUHAN KLAIM] 6. Kejujuran Klaim & Aset Dasar Sudah Terpenuhi
- **Bukti**:
  - `src/components/LandingParallax.tsx`: secara eksplisit menyatakan *"simulasi bersyarat, bukan pendapatan yang dijamin"*, memaparkan deposit awal `Rp550.666` (500rb + 50rb + kode unik), biaya admin WD `10%`, syarat referral per tahap (`1 / 2 / 5`), dan menyembunyikan angka sosial < 100 member dengan fallback fakta sistem jujur (`5 Slot`, `3 Tahap`, `eBook`).
  - `src/lib/marketing-materials.ts`: seluruh 7 slide, 5 template, dan 4 jawaban keberatan menyertakan penegasan tanpa janji hasil pasti.
  - `public/`: `favicon.png`, `apple-touch-icon.png`, `icon-192.png`, `icon-512.png`, `manifest.webmanifest`, serta `images/hero-parallax.webp` (`7 KB`) sudah tersedia dan ringan.

---

## 3. Metrik Minimum Corong yang Disarankan (Ringan & Privasi-Aman)

Tanpa menyimpan IP mentah, user-agent penuh, atau pelacakan pihak ketiga:
1. **Pendaftar Baru (`User.createdAt`)** per periode (7 hari / 30 hari).
2. **Pembaca Starter Non-Aktif (`EbookReadProgress` pada akun `REGISTERED_UNPAID`)** — mengukur daya tarik produk edukasi gratis.
3. **Konversi ke Pengajuan Deposit (`Deposit.createdAt`)** & **Deposit Disetujui (`APPROVED`)** beserta median waktu tunggu verifikasi.
4. **Konversi Pratinjau eBook (`EbookPreviewLink`)**: `viewsCount`, `maxPageSeen`, `ctaClickCount`, dan `registrationsCount` (ditambah jika atribusi saluran diaktifkan).
5. **Aktivasi Referral Pertama (`paidReferralCount >= 1`)** — mengukur member aktif yang mulai mereferensikan.

---

## 4. Rekomendasi Perbaikan Berurutan (Dampak Terbesar · Usaha Terkecil)

1. **[Usaha Kecil · Dampak Besar]** Tambahkan `src/app/robots.ts` dan `src/app/sitemap.ts` agar mesin pencari mengindeks halaman publik secara bersih.
2. **[Usaha Kecil · Dampak Besar]** Pastikan `NEXT_PUBLIC_APP_URL` diset di environment produksi + tambahkan fallback aman berbasis `headers()` pada `getPublicBaseUrl()` agar preview OG WhatsApp selalu memakai URL absolut.
3. **[Usaha Kecil-Sedang · Dampak Besar]** Tambahkan atribusi ringan sumber `preview` (`EbookPreviewLink.registrationsCount` / cookie sumber) pada alur `/preview/[token]` -> `/register` agar efektivitas fitur Bagikan Pratinjau eBook terukur nyata.
4. **[Usaha Kecil · Dampak Sedang]** Tambahkan ringkasan metrik corong agregat (Daftar -> Baca Starter -> Deposit -> Aktif) di Panel Korporat.

---

## 5. Hal yang Belum Terverifikasi

- Data lalu lintas pengunjung nyata (CTR WhatsApp, bounce rate mobile, durasi baca) belum tersedia karena sistem belum di-deploy ke domain produksi publik.
- Pengujian scraping Open Graph aktual oleh bot WhatsApp Debugger / Meta Sharing Debugger pada domain produksi publik belum dilakukan.

---

## 6. Konfirmasi Batas Aman

- Tidak ada kode aplikasi, pending changes, maupun database utama yang diubah selama audit ini.
- Tidak ada commit, push, maupun deploy yang dilakukan.
