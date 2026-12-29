# Laporan Audit Kesiapan Deploy Terpadu — Arunika

- **Tanggal**: 29 Desember 2026
- **Mode Audit**: Read-only terhadap kode aplikasi & database utama; seluruh pengujian aktif dijalankan pada database kosong terisolasi (`arunika_audit_deploy`), drill backup/restore (`pg_dump` → `psql` ke `arunika_audit_deploy_restore`), server Next.js terisolasi (port `3030`), serta Chrome Headless (`414×896` & `1440×900`), lalu seluruh database uji dibersihkan.
- **Bukti Visual**:
  - `docs/audit-kesiapan-deploy-terpadu-2026-12-29/home-414x896.png`
  - `docs/audit-kesiapan-deploy-terpadu-2026-12-29/home-1440x900.png`
  - `docs/audit-kesiapan-deploy-terpadu-2026-12-29/corporate-finance-414x896.png`
  - `docs/audit-kesiapan-deploy-terpadu-2026-12-29/corporate-finance-1440x900.png`

---

## 1. Hasil Verifikasi Teknis Terisolasi

| Komponen | Hasil | Bukti Nyata |
| :--- | :--- | :--- |
| Migrasi Baseline `prisma migrate deploy` dari DB kosong | **Lolos** | `migrateDeployOk: true`, kolom `PromoBatch.workerHeartbeatAt` terverifikasi ada (`workerHeartbeatAtExists: true`). |
| Drill Backup & Restore (`pg_dump` → `psql`) | **Lolos** | Dump `51.528 bytes`, restore ke `arunika_audit_deploy_restore` (`4` user terpulihkan utuh). |
| Operasi Promo + Worker di atas DB Hasil Restore | **Lolos** | `CREATE_BATCH` 2 akun → `workerStatus = "DONE"`, `walletVsLedgerDiff = 0` (`Rp0`). |
| Health, Header Keamanan & Cookie Sesi | **Lolos** | `/api/health` HTTP `200`; `Content-Security-Policy` aktif, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`; cookie `HttpOnly` & `SameSite=Lax`. |
| Visual Chrome `414×896` & `1440×900` (`/`, `/dashboard`, `/corporate/promo`, `/corporate/finance`) | **Lolos** | Seluruh `8` viewport/halaman memiliki `overflowX: false` dan konten terender penuh. |
| Status Environment Lokal (`.env`) | **Catatan** | `DATABASE_URL`, `JWT_SECRET`, `NEXT_PUBLIC_APP_URL` terisi; `XENDIT_SECRET_KEY`, `XENDIT_WEBHOOK_TOKEN`, `ALLOW_MOCK_GATEWAY` belum diisi di `.env` lokal (wajar sebelum kredensial produksi diset). |

---

## 2. Daftar Periksa Kesiapan Produksi & Keputusan Go/No-Go (Butuh Keputusan Cak Holis)

1. **Mode Gerbang Pembayaran (`NO-GO` bila belum diputuskan)**:
   - Di produksi, `ALLOW_MOCK_GATEWAY` wajib `false` (atau tidak diset).
   - Bila mengaktifkan QRIS/VA/Disbursement otomatis, wajib mengisi `XENDIT_SECRET_KEY` (live) dan `XENDIT_WEBHOOK_TOKEN` serta mendaftarkan URL webhook `https://<domain>/api/webhooks/xendit` di dashboard Xendit; atau putuskan sementara memakai **Transfer Manual** saja saat peluncuran awal.
2. **Hosting Single-Instance vs Serverless & Storage Lokal**:
   - Aplikasi memakai storage lokal (`uploads/`, `ebook-pages/`, `storage/`) dan advisory lock worker. Sangat disarankan deploy di **VPS / Docker / Node.js server persisten** dengan disk persisten + backup off-server berkala (PostgreSQL `pg_dump` harian + sinkronisasi folder storage).
3. **Akun Produksi Bersih (Dilarang Pakai Akun Test/Seed)**:
   - Jangan pernah menjalankan script seed akun uji ke database produksi. Buat akun baru khusus produksi (`COMPANY_MAIN`, `DEVELOPER`, `ADMIN_MEMBER`, `CONSULTANT`) dengan password kuat, lalu kunci rekening bank `Developer` sebelum menjalankan program promosi.
4. **Katalog eBook Starter**:
   - Pastikan **1–2 judul eBook starter** sudah diunggah/dikonversi menjadi halaman `.webp` di storage produksi dan ditandai `isStarter = true, isActive = true`.
5. **Domain, SSL & Google OAuth**:
   - Set `NEXT_PUBLIC_APP_URL` ke domain HTTPS produksi (`https://...`), pastikan reverse proxy meneruskan `X-Forwarded-Proto: https` (agar `Secure` cookie & HSTS aktif), serta daftarkan domain ke Google OAuth Console bila login Google diaktifkan.
6. **Monitoring, Log & Prosedur Rollback**:
   - Pasang uptime monitor pada `GET /api/health` (interval 1 menit).
   - **Rollback**: simpan tag commit `git` stabil sebelum deploy dan snapshot `pg_dump` sebelum menjalankan `npx prisma migrate deploy`; jika terjadi regresi, kembalikan build ke commit sebelumnya dan restore snapshot DB bila ada perubahan skema.

---

## 3. Kesimpulan Go/No-Go
- **Kesiapan Kode, Skema Migrasi, Keamanan, Worker & Rekonsiliasi**: **SIAP (GO)** — seluruh verifikasi `typecheck`, `106/106` test, `build`, migrasi baseline kosong, drill backup/restore, worker & promo, rekonsiliasi `Rp0`, dan visual `414/1440` lolos.
- **Gerbang Akhir Sebelum Live (`NO-GO` hingga dikonfirmasi Cak Holis)**: pengisian env produksi nyata (`DATABASE_URL`, `JWT_SECRET`, `NEXT_PUBLIC_APP_URL`, pilihan Xendit Live vs Manual), pembuatan akun produksi non-test, penyiapan eBook starter di storage produksi, dan setup backup off-server otomatis.
