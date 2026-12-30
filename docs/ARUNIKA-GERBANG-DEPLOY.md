# Gerbang Deploy Arunika

Tanggal disiapkan: 2026-12-29
Status audit terakhir: **siap bersyarat**. Dokumen ini adalah ceklis go/no-go sebelum Arunika menerima member dan uang nyata.

## Prinsip

- Satu proses Node.js saja pada fase awal. Jangan multi-instance/serverless sebelum rate limit, cache, reservasi kode unik, konversi eBook, dan storage dipindahkan ke layanan bersama.
- Database dan folder `storage/` adalah aset produksi. Backup keduanya di lokasi terpisah dari server aplikasi.
- Akun test/seed lokal tidak dibawa ke produksi.
- Sesudah transaksi uang masuk, jangan restore database lama sembarangan. Bekukan modul bermasalah lewat Kontrol Kritikal, perbaiki kode, lalu buka kembali.
- Secret produksi dibuat baru dan tidak ditulis di dokumen, chat, Git, atau laporan.

## Keputusan yang harus diisi Cak Holis

| Gerbang | Keputusan/data yang dibutuhkan | Status |
| --- | --- | --- |
| Domain | Domain/subdomain HTTPS final Arunika | Belum |
| Server | VPS/server, lokasi, spesifikasi, akses SSH/panel | Belum |
| Database | PostgreSQL produksi, lokasi, backup off-server | Belum |
| Rekening perusahaan | Bank/e-wallet, nomor, nama pemilik resmi | Belum |
| QRIS perusahaan | Gambar/merchant QRIS resmi | Belum |
| Akun korporat | Penanggung jawab Perusahaan Utama, Admin Member, Konsultan, Developer | Belum |
| eBook starter | Konfirmasi 2 judul starter aktif | Perlu konfirmasi judul |
| eBook bagikan | Judul yang hak distribusinya aman untuk pratinjau | Belum; saat audit 0 judul diizinkan |
| Google Login | Domain produksi dimasukkan ke Authorized JavaScript Origins | Menunggu domain |
| Lupa password | Terima bantuan admin via WA untuk launch, atau buat email/OTP dulu | Perlu keputusan |
| Nominal besar | **Maker-checker WD minimal Rp2.000.000 sudah aktif** (2 pemeriksa berbeda) | Aktif di kode; verifikasi pembagian akun admin |
| Go-live | Tanggal/jam dan penanggung jawab pantauan awal | Belum |

## Environment produksi

Isi di server saja, bukan di Git:

```env
NODE_ENV=production
DATABASE_URL=postgresql://USER:PASSWORD@HOST:5432/arunika?connection_limit=15&pool_timeout=10
DIRECT_DATABASE_URL=postgresql://USER:PASSWORD@HOST:5432/arunika
JWT_SECRET=ISI_ACAK_MINIMAL_64_KARAKTER
NEXT_PUBLIC_APP_URL=https://DOMAIN_FINAL
APP_URL=https://DOMAIN_FINAL
NEXT_PUBLIC_GOOGLE_CLIENT_ID=CLIENT_ID_GOOGLE
NEXT_PUBLIC_APP_NAME=ARUNIKA
EMAIL_NOTIFICATIONS_ENABLED=false
EMAIL_PROVIDER=none
EMAIL_FROM=
RESEND_API_KEY=
BACKUP_ENCRYPTION_KEY=ISI_ACAK_MINIMAL_16_KARAKTER
BACKUP_DIR=/var/backups/arunika/local
BACKUP_OFFSERVER_DIR=/mnt/offserver-backups/arunika
BACKUP_STORAGE_DIR=storage
BACKUP_RETENTION_DAYS=30
BACKUP_DISK_WARN_PCT=80
BACKUP_ALERT_WEBHOOK_URL=
OPS_ALERT_WEBHOOK_URL=
HEALTH_CHECK_URL=https://DOMAIN_FINAL/api/health
```

Catatan:

- `NEXT_PUBLIC_APP_URL` wajib benar sebelum `npm run build`, karena ikut masuk bundle dan sitemap.
- `JWT_SECRET` produksi harus baru, acak, minimal 64 karakter.
- Bila Google Login belum siap di domain final, jangan umumkan fitur Google sampai origin domain ditambahkan dan diuji.
- Jangan menjalankan seed akun dev ke produksi.

## Urutan deploy aman

1. Siapkan VPS: Node.js 22+, PostgreSQL 17+, reverse proxy HTTPS, firewall, volume persisten untuk `storage/`.
2. Arahkan DNS domain ke server dan aktifkan HTTPS.
3. Isi environment produksi di server.
4. Backup database kosong/awal dan catat lokasi backup.
5. Jalankan migrasi: `npx prisma migrate deploy`.
6. Bila database berasal dari data lama, jalankan backfill Saldo Pengembang sekali sesuai dokumentasi. Bila database produksi benar-benar baru, lewati kecuali dokumentasi menyatakan perlu.
7. Salin `storage/ebooks/` dan `storage/ebooks-pages/` ke volume persisten server. Pastikan folder bukti transfer, lampiran chat, dan QRIS dapat ditulis aplikasi tetapi tidak publik.
8. Jalankan `npm ci` lalu `npm run build` sesudah `NEXT_PUBLIC_APP_URL` benar.
9. Jalankan satu instance saja dengan PM2/systemd, `instances=1`, restart otomatis, dan log rotation.
10. Pasang cron/systemd backup harian `scripts/backup-arunika.mjs` (database + `storage/` terenkripsi AES-256-GCM & checksum SHA-256) ke lokasi off-server, retensi minimal 14–30 hari (`BACKUP_DISK_WARN_PCT=80`).
11. Pasang uptime monitor eksternal ke `GET /api/health` dan alert error 5xx.
12. Pastikan `EMAIL_NOTIFICATIONS_ENABLED=false` bila SMTP/Resend belum dikonfigurasi (atau isi `EMAIL_FROM` + `RESEND_API_KEY` bila diaktifkan).
13. Buat akun korporat produksi baru dengan password unik. Jangan memakai password akun test.
14. Atur rekening/QRIS resmi perusahaan lalu kunci pengaturan pembayaran.
15. Input **Snapshot Kas Bank Riil** awal di `/corporate/finance` (SOP: perbarui minimal harian/setiap rekonsiliasi agar indikator rasio kas tidak basi `>24 jam`).
16. Pantau status **Worker Member Promosi** di `/corporate/promo` & `/corporate/tasks` bila ada batch promosi aktif.
17. Pastikan tepat 2 eBook starter aktif dan hanya judul berhak distribusi yang diizinkan dibagikan.
18. Smoke test semua role sebelum pengumuman.

## Smoke test go-live

### Publik

- Landing utama dan landing referral tampil benar di HP dan desktop.
- Metadata WhatsApp menampilkan judul, deskripsi, dan gambar yang benar.
- Register referral mencatat pengajak yang benar.
- Google Login berhasil di domain produksi.
- Ketentuan dan Help dapat dibuka tanpa login.

### Member

- Member non-aktif melihat 2 eBook starter dan CTA deposit yang jelas.
- Deposit menampilkan nominal, kode unik, rekening/QRIS resmi, dan upload bukti.
- Admin approve deposit membuat slot FIFO dan bonus yang benar.
- Member aktif dapat membuka katalog sesuai kuota, membaca eBook, dan tidak dapat mengunduh PDF asli.
- Pratinjau eBook hanya untuk judul yang diizinkan, maksimal batas halaman, CTA membawa referral pembagi.
- WD ditolak tanpa rekening terkunci; WD sah masuk antrean dengan fee dan bersih yang benar.
- Chat Help member dan balasan admin berjalan.

### Korporat

- Perusahaan Utama tidak melihat kode unik, aktivasi, atau detail developer.
- Admin Member dapat approve/reject deposit dan WD, membantu reset password, dan membuka lock rekening dengan bukti.
- Konsultan melihat aktivasi dan dapat WD sesuai minimum.
- Developer melihat Saldo Pengembang, audit log, dan kontrol kritikal.
- Panel Keuangan seimbang, ekspor CSV berhasil di browser, dan kolom sensitif tidak bocor.
- Materi Marketing dapat dibuka, dicetak/simpan PDF, dan template WhatsApp terkirim benar.

### Operasional

- `GET /api/health` HTTP 200 saat database sehat.
- Monitor memberi alert saat health gagal.
- Backup terakhir dapat direstore ke database uji.
- Header HSTS/CSP dan cookie Secure terverifikasi di HTTPS.
- Log aplikasi berputar dan tidak menyimpan secret/password.
- Kontrol Kritikal dapat membekukan deposit/WD/pendaftaran dengan alasan dan audit.

## Rollback

- Bug aplikasi sebelum transaksi uang: kembalikan build sebelumnya, verifikasi health dan smoke test.
- Bug sesudah transaksi uang masuk: jangan restore database lama. Bekukan modul terdampak, catat transaksi sejak deploy, perbaiki kode, rekonsiliasi ledger, lalu buka kembali.
- Migrasi destruktif tidak boleh dijalankan tanpa backup terverifikasi dan rencana forward-fix.

## Go / No-Go

Go-live hanya bila semua ini benar:

- [ ] Domain HTTPS final aktif.
- [ ] Environment produksi lengkap dan build memakai domain final.
- [ ] Database termigrasi dan backup restore terverifikasi.
- [ ] Storage eBook & bukti transaksi (`storage/proofs/`, `storage/wd-proofs/`) tersalin dan PDF asli tidak publik.
- [ ] Akun korporat produksi baru siap (di produksi, `db:seed` otomatis menyetel `mustChangePassword: true` pada akun korporat baru).
- [ ] Rekening/QRIS resmi terkunci.
- [ ] Dua starter aktif dan izin bagikan eBook diputuskan.
- [ ] Monitoring health, alert, log rotation, dan backup terenkripsi (`scripts/backup-arunika.mjs`) aktif.
- [ ] SOP Snapshot Kas Bank Riil, pemantauan Worker Member Promosi, & status Email Adapter diverifikasi (rujuk `docs/ARUNIKA-RUNBOOK-OPERASIONAL.md`).
- [ ] Maker-checker WD minimal Rp2.000.000 diuji dengan dua akun pemeriksa berbeda.
- [ ] Smoke test publik, member, dan korporat lolos.
- [ ] Penanggung jawab pantauan awal dan prosedur freeze/rollback disepakati.

## Aktivasi Payment Gateway Otomatis (Xendit Sandbox / Production)

1. **Environment Server** (isi di server saja, jangan commit):
   - `PAYMENT_GATEWAY_MODE=sandbox` *(ganti `production` saat live)*
   - `PAYMENT_GATEWAY_ALLOW_MOCK=false` *(wajib `false` di produksi)*
   - `XENDIT_SECRET_KEY=...` *(Secret Key dari Dashboard Xendit)*
   - `XENDIT_WEBHOOK_TOKEN=...` *(Callback Verification Token dari Xendit)*
   - `XENDIT_QRIS_ENABLED=true`
   - `XENDIT_VA_BANKS=BCA,BNI,BRI,MANDIRI,PERMATA`
   - `XENDIT_DISBURSEMENT_ENABLED=true`
2. **Webhook URL di Dashboard Xendit**:
   - Daftarkan `https://DOMAIN_FINAL/api/webhooks/xendit` untuk event **QR Codes**, **Virtual Account (FVA) Paid**, dan **Disbursement**.
3. **Ceklis Go-Live Gateway**:
   - [ ] Test deposit QRIS & VA di mode `sandbox` (nominal persis termasuk biaya bank & kode unik).
   - [ ] Test webhook dibayar mengaktifkan slot FIFO, bonus, dan ledger Developer.
   - [ ] Test disbursement WD (di bawah Rp2.000.000 langsung & >= Rp2.000.000 setelah persetujuan kedua).
   - [ ] Verifikasi `DEPOSIT_BANK_FEE` dan `WD_BANK_FEE` di Pengaturan Sistem (bawaan Rp5.000).
   - [ ] Pastikan `PAYMENT_GATEWAY_ALLOW_MOCK` tidak diaktifkan di produksi.
