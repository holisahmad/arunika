# Status Verifikasi & Kesiapan Project ARUNIKA (Fase 1–7)

Dokumen ini mencatat ringkasan status hasil pengerjaan dan audit Fase 1 hingga Fase 7 sebelum tahap deploy.

## Ringkasan Cakupan yang Sudah Diselesaikan
- **Fase 1 (Publik & Auth)**: JWT fail-closed di production (`JWT_SECRET` min. 32 karakter), validasi sesi DB (`isSuspended`, sinkronisasi role, `sessionVersion`), verifikasi klaim token Google (`aud`/`iss`/`exp`/`email_verified`) + alur lengkapi profil (WA, kota, referral, persetujuan), normalisasi WA `628`, validasi referral, `/ketentuan` versi `2026-12-01`, dan `PublicShell` publik.
- **Fase 2 (Dashboard Member + Jaringan)**: Payload `/api/member/dashboard` dengan `select` eksplisit & masking nomor rekening, 8 status siklus selaras `CycleStatus`, summary dompet konsultan khusus `CONSULTANT`, `NetworkTab` dengan penjelasan nomor urut konfirmasi FIFO, satu workflow chat terpadu ke `/help`, notifikasi deterministik tanpa bocor catatan internal/tiket `CLOSED`, dan `LiveActivityToast` khusus member.
- **Fase 3 (Deposit + Dompet/WD)**: Tagihan kode unik server-side (`/api/deposits/invoice`), kelayakan deposit + `FOR UPDATE` anti-race + cleanup file yatim, penghapusan fallback rekening perusahaan hardcoded, penegakan WD server-side (rekening terkunci, minimum, kelipatan, syarat referral, hold atomik + `WD_HOLD`), ledger dari `LedgerTransaction`, dan proteksi distribusi fee `reviewWithdrawal`.
- **Fase 4 (Profil + Keamanan + Lock Rekening)**: `PATCH /api/profile` (kota + WA ternormalisasi dengan konfirmasi password/Google-only), `sessionVersion` invalidasi sesi perangkat lain saat ganti/buat password, blokir aksi sensitif saat impersonate, validasi bank/e-wallet Indonesia + row lock `updateOrLockBankAccount`, dan tombol logout lengkap di mobile/desktop.
- **Fase 5 (eBook Katalog + Reader + Kelola Admin)**: Hak akses berdasarkan siklus aktif (`!= REGISTERED_UNPAID`) dan retensi fase saat `RESET_AWAITING_DEPOSIT`, GET katalog read-only tanpa fetch dashboard ganda, konsistensi `isActive` di detail/cover/pages/progres, penutupan PDF stream untuk member + audit akses PDF admin, dan upload/toggle starter anti-race maksimal 2.
- **Fase 6 (Help/Chat Member + Ruang Chat Admin)**: Satu workflow tiket terpadu, otorisasi gambar chat berbasis kepemilikan tiket non-internal (member bisa membuka lampiran admin di tiketnya), cleanup file yatim, 250 pesan terbaru, filter field internal di payload member, dan ruang chat admin 3-kolom (`/corporate/chat`).
- **Fase 7 (Panel Korporat + Semua Role)**: Pemisahan payload & `settings` per role (`COMPANY_MAIN`, `ADMIN_MEMBER`, `CONSULTANT`, `DEVELOPER`), anti-race & blokir self-review/impersonate pada review deposit/WD, proteksi target kontrol & impersonate, sinkronisasi `WD_COMPANY_SHARE_PERCENT` + `WD_DEVELOPER_SHARE_PERCENT = 100`, dan cursor pagination direktori member tersamar.

## Catatan Operasional, Hal Belum Terverifikasi, & Ceklis Sebelum Deploy
1. **Stack & Keamanan Terkini (30 Desember 2026)**: Next.js `16.5.3` (Turbopack) + Zod `4.6.7` (`18` halaman, `53` API route, `119/119` unit & integration test lolos), header `CSP`/`X-Frame-Options`/`nosniff`/`HSTS` (production HTTPS), serta endpoint monitoring `GET /api/health`.
2. **Fitur Operasional & Pengendalian Tambahan Pasca-Fase 7**:
   - **Payment Gateway & Biaya Bank**: Kanal deposit manual/QRIS/VA dan disbursement WD (Xendit + mock lokal) dengan biaya bank bawaan `Rp5.000` serta **Saldo Pengembang** gabungan.
   - **Maker-Checker & Anti-Fraud**: Persetujuan dua pemeriksa berbeda untuk WD `>= Rp2.000.000`, blokir duplikat WA/rekening, hash bukti SHA-256, dan cooldown WD 24 jam pasca-unlock rekening.
   - **Member Promosi, Indikator Kas, & Tugas Admin**: `/corporate/promo` (kuota 10% + auto-split `<=25` + worker heartbeat), snapshot kas bank riil di `/corporate/finance`, serta `/corporate/tasks`.
   - **Privasi, Notifikasi, & Backup Otomatis**: Ekspor data JSON mandiri & anonimisasi aman ledger/FIFO, notifikasi sinkron DB (`lastNotifSeenAt`) + opt-out + adapter email opsional, serta `scripts/backup-arunika.mjs` (AES-256-GCM + SHA-256).
3. **Baseline Migrasi & Prosedur Backup/Restore**:
   - Baseline skema tersedia di `prisma/migrations/0001_baseline/`.
   - DB baru: `npx prisma migrate deploy`. DB eksisting hasil `db push`: `npx prisma migrate resolve --applied 0001_baseline && npx prisma migrate deploy`.
   - Wajib backup `pg_dump` sebelum migrasi dan siapkan `pg_restore` untuk rollback bila terjadi kegagalan.
3. **Google OAuth Live Domain Produksi**: Validasi klaim token (`aud`, `iss`, `exp`, `email_verified`) sudah teruji di unit test, namun alur sign-in live tetap memerlukan `NEXT_PUBLIC_GOOGLE_CLIENT_ID` aktif dan pengujian langsung dengan akun Google pada domain produksi.
3. **Lupa Password Mandiri (Email/OTP)**: Saat ini diarahkan secara jujur ke `/help?q=keamanan` (jalur verifikasi Admin). Pemulihan mandiri lewat email/OTP menunggu keputusan dan integrasi layanan SMTP/OTP eksternal.
4. **Reservasi Kode Unik Deposit Multi-Instance**: Reservasi kode unik sementara memakai cache in-memory proses Node (TTL 6 jam) agar DB ringan; aman untuk deployment single-instance, namun perlu dipindah ke Redis/tabel DB jika menggunakan arsitektur multi-instance/serverless tanpa sticky memory.
5. **Katalog Starter Aktif (1–2 Judul)**: Karena `GET /api/ebooks` bersifat read-only, pastikan admin menandai minimal 1–2 judul eBook aktif sebagai `Starter` di `/corporate/ebooks` agar akun non-aktif tetap melihat katalog starter.
6. **Akun & Konfigurasi Produksi Baru**: Buat akun admin/perusahaan/developer produksi yang baru (jangan memakai akun uji/seed lokal), set `JWT_SECRET` minimal 32 karakter, serta isi rekening bank dan QRIS resmi perusahaan di `/corporate`.
