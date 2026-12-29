# Audit Kesiapan Deploy Terpadu — Arunika (Pasca Member Promosi & Worker)

Dokumen ini menjadi pedoman audit **read-only** untuk menilai kesiapan deploy terpadu setelah implementasi Payment Gateway Otomatis, Perbaikan Aksesibilitas, Member Promosi Perusahaan, dan Auto-Split Worker Ringan.

## Ruang Lingkup Uji Terisolasi
1. **Migrasi Baseline dari Database Kosong**: Menjalankan `prisma migrate deploy` pada database kosong `arunika_audit_deploy` dan memverifikasi keberadaan kolom `workerHeartbeatAt` pada tabel `PromoBatch`.
2. **Drill Backup & Restore Database**: Melakukan `pg_dump` dari database terisolasi yang sudah terisi transaksi (organik + gateway + promo + WD) lalu me-restore ke database baru `arunika_audit_deploy_restore` dan memastikan rekonsiliasi tetap `Rp0`.
3. **Verifikasi Environment Produksi (Tanpa Mencetak Secret)**: Memeriksa kelengkapan variabel wajib (`DATABASE_URL`, `JWT_SECRET`, `NEXT_PUBLIC_APP_URL`, `ALLOW_MOCK_GATEWAY`, konfigurasi Xendit, storage lokal/volume).
4. **Health, Header Keamanan & Cookie**: Uji `/api/health`, header CSP/X-Frame-Options/X-Content-Type-Options/Referrer-Policy, dan atribut cookie sesi (`HttpOnly`, `SameSite`).
5. **Single-Instance + Worker & Alur Keuangan Terpadu**: Deposit mock QRIS/VA/manual, WD maker-checker, Member Promosi + worker berurutan + WD batch `PROMO_RETURN`, starter eBook, serta rekonsiliasi `walletVsLedgerDiff === 0`.
6. **Visual Chrome `414×896` & `1440×900`**: Memastikan halaman publik, member, dan korporat render bersih tanpa horizontal overflow.
7. **Gerbang Go/No-Go & Prosedur Rollback**.
