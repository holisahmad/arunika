# Analisa Proteksi eBook terhadap Internet Download Manager (IDM)

Dokumen ini adalah analisa teknis terkait temuan pemilik proyek bahwa file PDF eBook otomatis tertangkap oleh **IDM (Internet Download Manager)** saat dibuka di halaman baca, meskipun tombol unduh tidak ditampilkan.

> **Status:** **DISETUJUI & DIIMPLEMENTASIKAN.** Pemilik proyek memilih varian **Server Ringan & Request Minimal**: halaman PDF dikonversi sekali saat generate menjadi WebP dengan watermark korporat **ARUNIKA** yang dibakar permanen di gambar, tanpa compositing per request, dan jalur `application/pdf` ditutup untuk member.

---

## (a) Mengapa `toolbar=0`, Blokir Klik Kanan, dan Blokir `Ctrl+S` Tidak Memblokir IDM

Saat ini endpoint `GET /api/ebooks/[id]/stream` (`src/app/api/ebooks/[id]/stream/route.ts`) membaca seluruh file PDF dan mengirimkannya dengan header:

- `Content-Type: application/pdf`
- `Content-Disposition: inline`

Mekanisme kerja ekstensi browser IDM berada **di level jaringan / browser extension** sebelum dokumen dirender oleh PDF viewer bawaan browser:

1. IDM memantau seluruh respons HTTP/HTTPS yang masuk ke browser. Begitu melihat header `Content-Type: application/pdf` (atau ekstensi `.pdf` / magic bytes `%PDF-`), IDM langsung mencegat URL/respons tersebut dan menawarkan atau mengambil alih unduhan file PDF utuh.
2. Fragment URL `#toolbar=0&navpanes=0&scrollbar=1` hanya instruksi UI untuk PDF viewer bawaan Chromium/Firefox. IDM sama sekali tidak memedulikan fragment `#` di sisi viewer.
3. Blokir klik kanan (`onContextMenu`) dan shortcut keyboard (`Ctrl+S`, `Ctrl+P`, `Ctrl+U`) berjalan di JavaScript halaman induk setelah atau di luar proses jaringan. Selama byte PDF utuh (`application/pdf`) dikirim ke browser, IDM (dan DevTools Network tab) tetap dapat menangkap file PDF tersebut secara utuh tanpa watermark permanen.

---

## (b) Opsi 1: Render Halaman PDF Menjadi Gambar WebP per Halaman di Server (Watermark Dibakar)

Pada pendekatan ini, browser **tidak pernah menerima byte `application/pdf`**. Server mengonversi setiap halaman PDF menjadi gambar `.webp` saat impor/upload, lalu menyajikan gambar per halaman yang sudah dibakar watermark `@username` secara dinamis di server.

### Kebutuhan Renderer
- Node/Next.js tidak memiliki parser/rasterizer PDF native yang ringan untuk merender PDF kompleks menjadi gambar. Diperlukan salah satu:
  - **Poppler (`pdftoppm` / `pdf-poppler`)** atau **MuPDF (`mutool` / `mupdf` wasm/native)** untuk merender halaman PDF ke PNG/bitmap resolusi baca (misalnya 150 DPI, lebar ~1200–1400 px), lalu dikompresi ke `.webp` menggunakan `sharp` (yang sudah terpasang di `package.json`).
  - Alternatif pure-JS/Node: `pdf-to-img` atau `pdfjs-dist` + `@napi-rs/canvas` (lebih berat di dependency native/canvas, kadang bermasalah di font PDF tertentu dibanding Poppler/MuPDF).

### Pipeline Saat Impor / Upload eBook
1. Admin mengunggah PDF lewat `POST /api/ebooks` atau `scripts/import-ebooks.mjs`.
2. Worker/proses impor mengeksekusi renderer (mis. `mutool draw` atau `pdftoppm`) untuk menghasilkan raster tiap halaman.
3. `sharp` mengonversi tiap halaman ke `.webp` (kualitas ~80–82) dan menyimpan ke `storage/ebooks-pages/<ebookId>/page-001.webp`, dst., serta mencatat `pageCount` di tabel `Ebook` (atau file manifest JSON).
4. PDF asli tetap disimpan aman di `storage/ebooks/` dan **tidak pernah diekspos** ke endpoint client.

### Penyajian Terautentikasi & Watermark Dibakar
- Endpoint baru misalnya `GET /api/ebooks/[id]/pages/[page]` tetap mengecek `getServerSession()` dan `UserEbookAllocation` (atau role admin).
- Di server, `sharp` menempelkan SVG overlay watermark diagonal `@username` + `ARUNIKA` langsung ke buffer gambar `.webp` halaman tersebut sebelum dikirim (`Content-Type: image/webp`, `Cache-Control: private, no-store`).
- Reader `/ebooks/[id]/read` menampilkan navigasi halaman (`< Sebelum`, `Halaman X dari Y`, `Berikut >`) atau scroll bertahap per halaman (lazy-load).

### Penyimpanan & Dampak Performa/Ukuran
- **Ukuran storage**: 1 halaman eBook A4 pada lebar ~1200px WebP berukuran sekitar **80 KB – 200 KB**. Untuk eBook 50 halaman = **4 – 10 MB** per judul (tergantung banyak tidaknya ilustrasi). Untuk 50 judul = sekitar **200 – 500 MB** total disk tambahan.
- **Performa**:
  - Konversi hanya terjadi **1 kali** saat upload/impor.
  - Saat dibaca user, compositing SVG watermark di `sharp` untuk 1 gambar WebP memakan ~15–40 ms CPU.
  - **Dampak terhadap IDM**: IDM tidak akan memicu unduhan PDF otomatis karena tidak ada `application/pdf` yang dikirim. Kalaupun user menyimpan satu gambar, itu hanya 1 halaman resolusi layar dengan watermark `@username` yang sudah menyatu permanen di piksel gambar.

---

## (c) Opsi 2: PDF.js `fetch()` Blob / ArrayBuffer di Client

Pada pendekatan ini, halaman baca memakai `pdfjs-dist` untuk mengambil `/api/ebooks/[id]/stream` lewat `fetch()` (atau header kustom / `application/octet-stream`), lalu merendernya ke `<canvas>` di browser.

- **Kelebihan**: Tidak butuh Poppler/MuPDF di server; teks tetap tajam di zoom berapapun.
- **Mengapa hanya kamuflase**:
  1. Jika endpoint tetap mengirim `Content-Type: application/pdf`, IDM tetap bisa mencegat XHR/fetch tersebut.
  2. Walaupun `Content-Type` diubah menjadi `application/octet-stream` atau di-XOR ringan di JS, byte PDF utuh tetap masuk ke memori browser. Ekstensi atau pengguna yang membuka tab **Network** / DevTools tetap dapat menyimpan respons tersebut sebagai `.pdf` bersih tanpa watermark.
  3. Bundle `pdfjs-dist` + worker cukup besar (~1–2 MB).

Kesimpulannya, PDF.js `fetch` blob hanya menyembunyikan PDF viewer bawaan, **bukan** mencegah file PDF asli diambil.

---

## (d) Opsi 3: DRM / Enkripsi Canvas + Token Dinamis

Pendekatan DRM penuh (seperti Widevine/EME, atau enkripsi fragmen halaman dengan rotasi kunci per sesi dan dekripsi di WebAssembly/Canvas) biasanya dipakai platform video/eBook komersial skala besar.

- **Kompleksitas**:
  - Membutuhkan manajemen kunci per sesi/per user, enkripsi chunk di server, dekripsi di WASM/Canvas, serta integrasi lisensi DRM bila ingin memblokir screen capture OS.
  - Tidak bekerja konsisten di semua browser mobile/Android WebView tanpa infrastruktur lisensi berbayar.
  - Biaya pemeliharaan dan debugging jauh melampaui kebutuhan komunitas saat ini, dan tetap tidak kebal terhadap foto kamera eksternal.

---

## (e) Rekomendasi Bertahap & Estimasi Usaha

| Opsi | Efektivitas vs IDM | Kualitas Tampilan | Estimasi Usaha | Rekomendasi |
| :--- | :--- | :--- | :--- | :--- |
| **Opsi 1: Server-side PDF -> WebP per halaman + watermark dibakar** | **Tinggi** (PDF asli tidak pernah dikirim ke browser; IDM tidak terpanggil) | Baik (tajam di 414px & 1440px, navigasi halaman sesuai Mockup G) | **Sedang (2–3 hari kerja)**: setup Poppler/MuPDF di server/Docker, skrip konversi + migrasi katalog eksisting, endpoint halaman + `sharp` watermark, update UI reader menjadi pager halaman | **Direkomendasikan** sebagai solusi utama produksi |
| **Opsi 2: PDF.js + `application/octet-stream`** | **Sedang/Rendah** (hanya menyamarkan dari ekstensi standar; byte PDF tetap utuh di browser) | Sangat baik | **Kecil–Sedang (1–1,5 hari kerja)** | Hanya jika server tidak memungkinkan instalasi Poppler/MuPDF dan targetnya sekadar mencegah auto-grab IDM kasual |
| **Opsi 3: DRM / Enkripsi Canvas** | Tinggi | Baik | **Tinggi (1–3 minggu+)** | **Tidak direkomendasikan** (over-engineered untuk kebutuhan saat ini) |

### Saran Langkah Bertahap untuk Pemilik Proyek
1. **Tahap Immediate (Sudah Selesai)**: Halaman baca penuh `/ebooks/[id]/read` memisahkan tampilan baca dari katalog `/ebooks`.
2. **Keputusan Final & Implementasi (Sudah Selesai)**:
   - **Renderer**: `mupdf` (WASM, ~13,65 MB, lintas Windows/Linux tanpa compile native) + `sharp` (WebP kualitas 80, lebar baca 1200px, thumbnail cover 480px).
   - **Watermark Korporat Sekali Jalan**: `ARUNIKA · BACA SAJA · DOKUMEN TERLINDUNGI` dibakar saat generate sehingga server **tidak melakukan compositing per request** (hanya membaca file WebP statis dengan `ETag` dan `Cache-Control: private, max-age=31536000, immutable`). Overlay `@username` tetap ditampilkan di sisi browser tanpa beban server.
   - **Penutupan Jalur PDF**: `/api/ebooks/[id]/stream` dibatasi hanya untuk `ADMIN_MEMBER` / `DEVELOPER` (`403 Forbidden` bagi member), sehingga IDM tidak pernah menerima `application/pdf`.
   - **Meta Request Minimal**: `GET /api/ebooks` langsung menyertakan `coverUrl` dan `pageCount` dari `manifest.json` tanpa perlu perubahan skema Prisma atau request tambahan.
   - **Operasional Tambah & Generate eBook**:
     - **Cara utama (Admin UI)**: Buka `/corporate/ebooks` (khusus `ADMIN_MEMBER` & `DEVELOPER`), pilih file PDF + cover (PNG/JPG/WebP). Judul dan sinopsis terisi otomatis dari nama PDF dan bisa diedit sebelum upload. Setelah upload, konversi halaman WebP ber-watermark korporat + `cover.webp` berjalan otomatis di background (`PROCESSING` -> `READY`), lalu eBook otomatis aktif di katalog member. Jika gagal, admin dapat menekan **Coba convert lagi**.
     - **Batch CLI (untuk impor massal dari `docs/ebook`)**: `npm run ebooks:import` lalu `npm run ebooks:generate-pages` (idempotent; tambahkan `--force` untuk generate ulang semua).

---

## (f) Aturan eBook Starter, Ikon Mata, dan Ranking Admin

1. **eBook Starter Akun Non-Aktif**:
   - Akun yang belum mengaktifkan Tahap 1 (`MatrixCycle.currentStage < 1`) dapat membaca **maksimal 2 eBook Starter** pilihan sistem selama **30 hari sejak `user.createdAt`**.
   - Di katalog `/ebooks`, cover dan sinopsis semua eBook aktif tetap terlihat, tetapi eBook non-starter terkunci dengan keterangan *"Terbuka setelah aktivasi"*.
   - Setelah 30 hari, akses baca Starter ditutup hingga member melakukan aktivasi Tahap 1.
   - Saat aktivasi Tahap 1, 2 eBook Starter otomatis masuk sebagai bagian dari **kuota 20 eBook Fase 1** (bukan bonus di luar kuota).
   - **Cara Admin Mengganti Starter**: Buka `/corporate/ebooks`, klik **Jadikan Starter** / **Lepas Starter** pada daftar katalog (server membatasi maksimal 2 eBook Starter aktif bersamaan).

2. **Arti Angka Ikon Mata & Dedupe Harian**:
   - Angka di samping ikon mata (`Eye`) pada kartu `/ebooks` adalah **jumlah pembaca unik** (`EbookReadProgress` per `ebookId`), bukan jumlah klik mentah.
   - Sesi baca dicatat sekali saat reader dibuka dan **didedupe per `userId + ebookId + tanggal WIB`** (`EbookDailyStat`), sehingga refresh halaman tidak menggelembungkan sesi maupun pembaca unik.
   - Halaman terjauh (`maxPageReached`) diperbarui secara throttled/debounced (maju minimal 3 halaman, halaman akhir, atau saat keluar reader lewat `sendBeacon`/`keepalive`). Admin/developer yang membuka reader tidak dihitung ke statistik member.

3. **Cara Membaca Ranking Admin (`/corporate/ebooks`)**:
   - Ranking bersifat **agregat anonim** (tanpa daftar nama pembaca) dengan filter periode (`7 hari`, `30 hari`, `Sepanjang waktu`) dan segmen (`Semua`, `Starter Non-Aktif`, `Member Aktif`).
   - Diurutkan default berdasarkan **Pembaca Unik**, lalu **Ketamatan (% pembaca yang mencapai minimal 80% halaman)**, lalu **Sesi Baca**. Gunakan kartu ringkasan *eBook Teratas* dan *Ketamatan Tertinggi* untuk menentukan materi edukasi atau cetak prioritas.
