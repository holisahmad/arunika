# Laporan Audit Observability — Arunika

- **Tanggal**: 30 Desember 2026
- **Lingkungan Simulasi**: Server produksi lokal terisolasi (`next start -p 3110` dengan `arunika_audit_obs`, dan `next start -p 3111` dengan DB port mati `5999`), seluruhnya telah dihentikan & dibersihkan pasca-audit.

---

## 1. Hasil Simulasi Nyata

| Skenario Uji | Hasil Terukur | Kebocoran Secret/Stack |
| :--- | :--- | :--- |
| `GET /api/health` (DB sehat) | HTTP `200`, `{"status":"ok","database":"connected"}`, `x-request-id: null` | Tidak ada |
| `GET /api/health` (DB mati) | HTTP `503`, `{"status":"unavailable","database":"disconnected"}` | Tidak ada |
| `POST /api/auth/login` (DB mati) | HTTP `500`, `{"error":"Gagal login."}` | Tidak ada (`leaksDbUrl: false`) |
| `POST /api/webhooks/xendit` (token salah) | HTTP `401`, `{"error":"Token webhook tidak valid."}` | Tidak ada |
| `scripts/backup-arunika.mjs --simulate-disk-pct 98` | Exit code `1`, `"Disk penuh (98%): backup dibatalkan tanpa menghapus backup lama."` | Tidak ada |
| Halaman `404` (`/halaman-tidak-ada-404`, `414x896`) | Render Bahasa Indonesia, `overflowPx: 0` | Tidak ada |

---

## 2. Daftar Temuan (Kritis / Mayor / Minor) & Rekomendasi

### Kritis
- **Tidak ada temuan Kritis.** Tidak ada kebocoran `DATABASE_URL`, `JWT_SECRET`, stack trace, maupun data rekening/WA pada respons `/api/health` (`200`/`503`) maupun respons error API saat DB mati.

### Mayor (3 Temuan)
1. **Belum Ada Logger JSON Terstruktur, `x-request-id`, & Redaksi Otomatis Error Server**
   - **Bukti**: Di seluruh `src/` hanya terdapat `12` panggilan `console.error` / `console.warn` dengan objek `err` mentah dan **0** implementasi `requestId` / `correlationId` / `x-request-id`.
   - **Dampak**: Saat terjadi insiden error 500, operator sulit mengkorelasikan keluhan member dengan baris log server, dan `console.error(err)` mentah berisiko mencetak detail internal jika suatu library melempar objek request/config.
   - **Rekomendasi**: Buat helper ringan `src/lib/logger.ts` (~40 baris) yang mengeluarkan log JSON satu baris (`ts`, `level`, `event`, `requestId`, `route`, `msg`) dengan redaksi otomatis field sensitif (`password`, `token`, `secret`, `authorization`, `cookie`, `waNumber`, `accountNumber`), serta sertakan header `x-request-id` pada respons error API kritikal.
2. **Belum Ada `src/app/global-error.tsx` untuk Kegagalan Root Layout**
   - **Bukti**: `src/app/error.tsx` dan `src/app/not-found.tsx` sudah tersedia, tetapi `src/app/global-error.tsx` belum ada.
   - **Dampak**: Jika error tak terduga terjadi di `src/app/layout.tsx`, pengguna akan melihat layar error mentah bawaan Next.js dalam bahasa Inggris tanpa tombol muat ulang Bahasa Indonesia.
   - **Rekomendasi**: Tambahkan `src/app/global-error.tsx` ringan Bahasa Indonesia dengan tombol coba lagi dan tautan ke `/help`.
3. **Percobaan Webhook Gagal (`401`) & Ringkasan Error Rate Ringan Belum Tercatat di Log/Alert**
   - **Bukti**: `POST /api/webhooks/xendit` mengembalikan `401` bersih saat token salah, tetapi belum mencatat log terstruktur atau metrik ringkas error; selain itu belum ada hook error-tracking eksternal opsional (`SENTRY_DSN` / `OPS_ALERT_WEBHOOK_URL`).
   - **Rekomendasi**: Catat log terstruktur (tanpa mencetak token/secret) saat webhook ditolak atau gagal memproses, serta tambahkan pengirim alert opsional non-blocking berbasis environment (`OPS_ALERT_WEBHOOK_URL`) untuk error 5xx kritikal/webhook gagal berulang.

### Minor (2 Temuan)
4. **Konfigurasi Log Rotation VPS & Runbook Insiden Observability**
   - **Bukti**: `ARUNIKA-GERBANG-DEPLOY.md` sudah menyebut `log rotation`, namun belum ada contoh konfigurasi PM2 `pm2-logrotate` / `logrotate` dan runbook pelacakan `requestId`.
   - **Rekomendasi**: Sertakan contoh konfigurasi retensi log 14–30 hari di runbook/gerbang deploy tanpa menambah beban proses Node.js.
5. **Ringkasan Sinyal Operasional di `/corporate/tasks` Sudah Baik, Dapat Ditambah Timestamp Cek Terakhir**
   - **Bukti**: `/corporate/tasks` sudah merangkum antrean deposit/WD tertua, tiket prioritas tinggi, worker promosi `FAILED`/`RUNNING`, kesehatan gateway, rekonsiliasi, dan umur snapshot kas dalam 1 request ringan (`22.6 ms`).
   - **Rekomendasi**: Pertahankan arsitektur hemat request tersebut; cukup tampilkan waktu pembaruan terakhir data atau status webhook/error ringan bila diperlukan.
