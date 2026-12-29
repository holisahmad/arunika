# Laporan Audit Skala Dataset Besar, Jaringan Lambat, & Reader eBook — Arunika

- **Tanggal**: 30 Desember 2026
- **Basis Uji**: Database terisolasi `arunika_audit_scale` (`1.000` -> `10.000` member sintetis, sudah di-DROP pasca-audit) & server produksi lokal `next start -p 3108`.

---

## 1. Hasil Benchmark API & Memori Server (1.000 vs 10.000 Record)

| Endpoint | 1.000 Data (ms / KB) | 10.000 Data (ms / KB) | Catatan |
| :--- | ---: | ---: | :--- |
| `GET /api/member/dashboard` | `214.4 ms` / `1.9 KB` | `27.7 ms` / `1.9 KB` | Stabil, query memakai indeks `userId`. (1k pertama mencakup warm-up koneksi Prisma). |
| `GET /api/notifications` (Member) | `65.1 ms` / `1.2 KB` | `21.1 ms` / `1.2 KB` | Query ter-limit (`take: 2–3`) dan terindeks. |
| `GET /api/profile/export` | `49.7 ms` / `1.4 KB` | `23.2 ms` / `1.4 KB` | Terbatas per akun (`take: 50–100`). |
| `POST /api/profile/anonymize-request` | `15.8 ms` / `0.1 KB` | `5.1 ms` / `0.1 KB` | Validasi kata konfirmasi cepat. |
| `GET /api/corporate/overview` | `168.6 ms` / `2.6 KB` | `34.8 ms` / `3.4 KB` | Memakai `count` / `aggregate` / `groupBy` langsung di DB. |
| `GET /api/admin/members?cursor=0&limit=50` | `27.3 ms` / `16.1 KB` | `11.6 ms` / `16.4 KB` | Pagination cursor+limit berjalan ringan. |
| `GET /api/admin/members?q=scalemem9&limit=50` | `28.1 ms` / `16.1 KB` | `18.7 ms` / `16.3 KB` | Terbatas `take: 50`. |
| `GET /api/corporate/finance` | `47.1 ms` / `13.5 KB` | `56.2 ms` / `14.3 KB` | Riwayat dibatasi `take: 300`; waktu naik wajar +9.1 ms di 10k. |
| `POST /api/corporate/finance` (Snapshot) | `21.6 ms` / `0.1 KB` | `13.3 ms` / `0.1 KB` | Ringan (upsert `SystemSetting` + `AuditLog`). |
| `GET /api/corporate/tasks` | `25.7 ms` / `2.3 KB` | `22.6 ms` / `2.3 KB` | Semua kartu memakai `count` / `findFirst` / `aggregate`. |
| `GET /api/corporate/promo` | `38.8 ms` / `0.7 KB` | `34.0 ms` / `0.7 KB` | Ringan. |
| `GET /api/notifications` (Developer) | `17.9 ms` / `0.8 KB` | `12.9 ms` / `0.8 KB` | Ringan. |

- **Memori Proses Server (`next start`)**:
  - Setelah benchmark `1.000` data: Working Set `127.8 MB`, Private Memory `130.8 MB`.
  - Setelah benchmark `10.000` data: Working Set `116.4 MB`, Private Memory `108.1 MB` (stabil, tidak ada indikasi *memory leak*).

---

## 2. Uji Jaringan Lambat (`414x896`, Slow 4G/3G: `400ms` RTT, `~500 Kbps`)

| Halaman | Waktu Muat Terukur | Request | Total Transfer | Overflow | Runtime Err |
| :--- | ---: | ---: | ---: | ---: | ---: |
| `/` (Landing) | `7.961 ms` | 22 | `361.1 KB` | `0 px` | `0` |
| `/login` | `6.252 ms` | 25 | `303.2 KB` | `0 px` | `0` |
| `/dashboard` | `7.644 ms` | 31 | `362.1 KB` | `0 px` | `0` |
| `/corporate/tasks` | `6.705 ms` | 27 | `313.4 KB` | `0 px` | `0` |
| `/ebooks/scale-ebook-1/read` (`114` hal.) | `7.246 ms` | 24 | `311.9 KB` | `0 px` | `0` |

### Perilaku Reader eBook (`114` Halaman)
- **Pemuatan Awal**: Hanya mengunduh `/api/ebooks/scale-ebook-1/pages/1` (halaman aktif) dan melakukan *prefetch* 1 halaman berikutnya (`/pages/2`), **tidak** mengunduh 114 halaman sekaligus.
- **Header Cache**: `/api/ebooks/[id]/pages/[page]` mengembalikan `Content-Type: image/webp`, `Cache-Control: private, max-age=31536000, immutable`, dan `ETag` (mendukung `304 Not Modified`).
- **Navigasi Pindah Halaman**: Saat klik *Halaman berikutnya* (ke halaman 2), hanya memicu `GET /api/ebooks/scale-ebook-1/pages/3` (prefetch halaman 3); saat kembali ke halaman 1, tidak ada request ulang `/pages/1`.
- **Visual Mobile (`414x896`)**: Gambar halaman termuat utuh (`naturalWidth: 1200`), watermark `@scalemem1 · FIFO GLOBAL` tampil, dan `overflowPx: 0`.

---

## 3. Daftar Temuan (Kritis / Mayor / Minor) & Rekomendasi

### Kritis
- **Tidak ada temuan Kritis.** Pada skala `10.000` member, seluruh endpoint utama merespons di bawah `60 ms` dengan payload `0.1–16.4 KB` dan memori server `< 131 MB`.

### Mayor
- **Tidak ada temuan Mayor.**

### Minor (3 Temuan)
1. **Query Antrean `PENDING` Tanpa `take` di `src/app/api/corporate/finance/route.ts` (baris `231` & `240`)**
   - **Bukti**: `prisma.deposit.findMany({ where: { status: "PENDING" } })` dan `prisma.withdrawal.findMany({ where: { status: "PENDING" } })` tidak memiliki batas `take` (berbeda dengan query riwayatnya yang memakai `take: 300`). Pada kondisi normal jumlah antrean pending kecil, namun jika suatu saat menumpuk ribuan antrean pending sekaligus, payload dan memori `finance` bisa membengkak.
   - **Rekomendasi**: Tambahkan `take: 300` (atau pagination/total count terpisah) pada kedua query antrean `PENDING` tersebut.
2. **Pencarian Direktori `q` Menggunakan `contains` Insensitive di `src/app/api/admin/members/route.ts` (baris `40–42`)**
   - **Bukti**: `contains: q, mode: "insensitive"` memicu sequential/trigram scan pada kolom `username`/`fullName`/`city`. Pada `10.000` user masih cepat (`18.7 ms`), namun bila tumbuh ke `100.000+` user sebaiknya memakai prefix search (`startsWith`) atau indeks `pg_trgm`.
3. **Reader Membaca Berkas WebP via `fs.readFileSync` Sinkron (`src/app/api/ebooks/[id]/pages/[page]/route.ts`)**
   - **Bukti**: Baris `100` memakai `fs.readFileSync(pagePath)`. Untuk satu berkas WebP kecil (~50–100 KB) efeknya minimal, namun pada konkurensi baca tinggi sebaiknya memakai `fs.promises.readFile` agar tidak memblokir event loop Node.js.

---

## 4. Batas Pengukuran Lokal
- Pengukuran dilakukan pada mesin lokal Windows (`127.0.0.1`) sehingga tidak mencakup latensi jaringan internet publik, beban CPU bersamaan ratusan pengguna (*load testing* konkurensi tinggi), maupun variasi perangkat mobile kelas bawah.
- Data `10.000` member adalah data sintetis dengan distribusi seragam; pola query dengan ribuan entri per satu akun (misalnya admin/leader dengan ribuan referral langsung) belum disimulasikan terpisah.
