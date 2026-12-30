# Laporan Audit Beban Konkurensi Single-Instance — Arunika

- **Tanggal**: 30 Desember 2026
- **Acuan**: `docs/ARUNIKA-AUDIT-BEBAN-KONKURENSI.md`
- **Putusan**: **Tahan hingga 500 Request Bersamaan dengan Error Rate 0% & Rekonsiliasi Rp0** (`0` Kritis, `0` Mayor, `2` Minor observasi kapasitas single-instance).

---

## 1. Klasifikasi Temuan

| Tingkat | ID | Temuan & Rekomendasi |
| --- | --- | --- |
| **Kritis** | — | **0 temuan.** Seluruh 8 endpoint yang diuji pada 50/100/250/500 konkurensi mencatat `0` HTTP 5xx dan `0` network error; race deposit, race WD, dan guard anggaran Member Promosi tetap atomik dengan rekonsiliasi **Selisih Rp0**. |
| **Mayor** | — | **0 temuan.** Tidak ditemukan kebocoran memori tak terkendali, *connection pool exhaustion*, atau kegagalan transaksi paralel. |
| **Minor** | **m1** | Pada lonjakan **500 request bersamaan**, latensi `p95` endpoint analitik berat (`/api/member/dashboard` `2.613 ms`, `/api/corporate/finance` `2.596 ms`, halaman SSR `GET /r/[username]` `2.955 ms`) meningkat linier akibat antrean koneksi `connection_limit=15` di PostgreSQL single-instance dan proses render SSR di 1 proses Node.js. Masih aman untuk target operasional awal tanpa perlu mengubah arsitektur. |
| **Minor** | **m2** | Memori proses Node.js (`WorkingSet64` / RSS) setelah seluruh rangkaian burst 500 konkurensi tercatat **411,7 MB** (wajar untuk VPS minimal 2 GB RAM; disarankan tetap menyiapkan swap/alert memori di server produksi). |

---

## 2. Hasil Uji Race Condition & Idempotensi
1. **Race Deposit Slot/Posisi Terakhir** (`arunika_audit_load`):
   - Dua persetujuan deposit dikirim paralel saat `loadmem1` hanya menyisakan 1 posisi Tahap 1 terbuka.
   - Hasil: `[200, 200]` — tidak ada tabrakan/duplikasi posisi; posisi pertama mengisi slot terakhir dan memicu naik tahap, sedangkan posisi kedua masuk ke posisi terbuka berikutnya secara FIFO.
2. **Race WD Saldo Sama** (`arunika_audit_load`):
   - Lima permintaan `POST /api/withdrawals` dikirim bersamaan untuk seluruh saldo referral `loadmem1`.
   - Hasil: `[400, 400, 200, 400, 400]` — **tepat 1 berhasil (`200`)** dan 4 ditolak (`400`) berkat row lock transaksi Prisma.
3. **Konkurensi Member Promosi** (`arunika_audit_load2`):
   - Lima permintaan paralel `POST /api/corporate/promo` saat batas 10% kas bebas belum cukup untuk 1 akun promosi menghasilkan `[400, 400, 400, 400, 400]` secara konsisten tanpa `500` maupun bypass anggaran.
4. **Rekonsiliasi Akhir**:
   - Kedua database uji mencatat `isBalanced: true` dengan `walletVsLedgerDiff: 0` (**Selisih Rp0**).

---

## 3. Tabel Benchmark Konkurensi `50 / 100 / 250 / 500`

Semua angka diambil pada satu instance `next start` lokal dengan PostgreSQL 17 (`connection_limit=15`):

| Endpoint | Konkurensi | Sukses / Error (`5xx`/`Net`) | `p50` (ms) | `p95` (ms) | `p99` (ms) | Rata-rata Payload |
| --- | :---: | :---: | :---: | :---: | :---: | :---: |
| `GET /api/health` | 50 / 100 / 250 / 500 | 100% / 0 | 139 / 173 / 498 / 616 | 144 / 174 / 508 / 622 | 144 / 174 / 509 / 623 | 38 B |
| `GET /api/notifications` | 50 / 100 / 250 / 500 | 100% / 0 | 401 / 374 / 993 / 1.641 | 402 / 378 / 1.003 / 1.660 | 407 / 378 / 1.017 / 1.661 | 1.558 B |
| `GET /api/tickets?checkSince` | 50 / 100 / 250 / 500 | 100% / 0 | 376 / 444 / 492 / 1.139 | 387 / 451 / 504 / 1.154 | 391 / 452 / 515 / 1.156 | 379 B |
| `GET /api/member/dashboard` | 50 / 100 / 250 / 500 | 100% / 0 | 326 / 486 / 1.067 / 2.594 | 328 / 495 / 1.073 / 2.613 | 329 / 495 / 1.074 / 2.630 | 6.826 B |
| `GET /api/corporate/finance` | 50 / 100 / 250 / 500 | 100% / 0 | 313 / 514 / 1.183 / 2.588 | 314 / 515 / 1.190 / 2.596 | 315 / 516 / 1.191 / 2.606 | 2.230 B |
| `GET /api/corporate/tasks` | 50 / 100 / 250 / 500 | 100% / 0 | 287 / 443 / 1.009 / 2.101 | 290 / 445 / 1.019 / 2.110 | 290 / 445 / 1.020 / 2.111 | 2.305 B |
| `GET /api/corporate/promo?summaryOnly=1` | 50 / 100 / 250 / 500 | 100% / 0 | 191 / 340 / 727 / 1.823 | 192 / 343 / 750 / 1.837 | 192 / 343 / 750 / 1.849 | 688 B |
| `GET /r/[username]` (SSR publik) | 50 / 100 / 250 / 500 | 100% / 0 | 919 / 817 / 2.077 / 2.945 | 925 / 824 / 2.081 / 2.955 | 926 / 824 / 2.083 / 2.955 | 47.224 B |

---

## 4. Visual Singkat & Kebersihan Uji
- Cek visual Headless Chrome `414x896` dan `1440x900` pada `/r/load2mem1` menghasilkan `overflowPx: 0`.
- Seluruh database sementara (`arunika_audit_load`, `arunika_audit_load2`), server uji (`3121`, `3122`), dan berkas bukti sementara telah dibersihkan.
