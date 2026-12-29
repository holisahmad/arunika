# Perbaikan Audit Observability — Arunika

- **Tanggal**: 30 Desember 2026
- **Sumber Temuan**: `docs/audit-observability-2026-12-30/LAPORAN.md`
- **Batasan**: Tidak mengubah logika bisnis maupun database utama, tidak menambah dependency eksternal berat, dan tidak menulis secret.

---

## 1. Perbaikan yang Diterapkan

1. **Logger JSON Terstruktur, `x-request-id`, & Redaksi Otomatis (`src/lib/logger.ts`)**
   - Mencetak log JSON satu baris (`ts`, `level`, `event`, `requestId`, `route`, `msg`, `meta`) tanpa dependency eksternal.
   - Menyensor otomatis key sensitif (`password`, `token`, `secret`, `authorization`, `cookie`, `waNumber`, `accountNumber`, `bankSnapshot`, `proofImage`, `x-callback-token`) dan pola secret (`postgresql://...`, `Bearer ...`, `sk_live_`, `xnd_`, `ghp_`, `re_`).
   - Menyertakan header `x-request-id` aman pada respons `/api/health` (`200`/`503`), `/api/webhooks/xendit` (`401`/`400`/`429`), `/api/auth/login` (`500`), dan `/api/admin/controls` (`500`).

2. **Alert Opsional Non-Blocking (`OPS_ALERT_WEBHOOK_URL`)**
   - Mengirim notifikasi non-blocking berbatas timeout `2 detik` saat `/api/health` gagal (`503`), webhook Xendit ditolak (`401`), atau error `500` pada endpoint kritikal.
   - Nonaktif secara jujur bila `OPS_ALERT_WEBHOOK_URL` kosong/tidak diset; didokumentasikan di `.env.example` dan `docs/ARUNIKA-GERBANG-DEPLOY.md`.

3. **Boundary Error Global Bahasa Indonesia (`src/app/global-error.tsx`)**
   - Menyediakan halaman fallback Bahasa Indonesia untuk kegagalan root layout dengan tombol `Muat Ulang Halaman`, `Pusat Bantuan` (`/help`), dan `Ke Beranda` (`/`).

4. **Timestamp Pembaruan & Panduan Log Rotation / Runbook**
   - Menampilkan jam pembaruan `generatedAt` pada `/corporate/tasks` tanpa menambah request.
   - Runbook pelacakan `x-request-id` & contoh retensi log PM2 (`pm2-logrotate`: `max_size=10M`, `retain=30`, `compress=true`) didokumentasikan di bagian bawah dokumen ini dan gerbang deploy.

---

## 2. Contoh Konfigurasi Log Rotation & Runbook Pelacakan `x-request-id`

```bash
# Contoh PM2 logrotate di VPS (retensi 30 file, kompresi otomatis)
pm2 install pm2-logrotate
pm2 set pm2-logrotate:max_size 10M
pm2 set pm2-logrotate:retain 30
pm2 set pm2-logrotate:compress true
```

**Runbook Insiden Singkat:**
1. Catat kode `x-request-id` dari header respons error (atau waktu kejadian dari laporan admin/member).
2. Cari di log PM2/stdout dengan `grep "<requestId>"` untuk melihat baris JSON (`event`, `route`, `msg`) tanpa perlu membuka detail kredensial.
3. Jika `/api/health` mengembalikan `503`, periksa status PostgreSQL dan kapasitas disk terlebih dahulu sebelum menyentuh data transaksi.
