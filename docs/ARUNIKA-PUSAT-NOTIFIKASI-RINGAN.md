# Pusat Notifikasi Ringan — Arunika

Dokumen ini menjelaskan implementasi pusat notifikasi ringan berdasarkan rekomendasi [LAPORAN.md](file:///d:/project-code/www/arunika/docs/audit-notifikasi-komunikasi-2026-12-30/LAPORAN.md).

## Komponen Utama
1. **Sinkronisasi Status Terbaca Lintas Perangkat (`User.lastNotifSeenAt`)**:
   - Menambahkan `lastNotifSeenAt`, `notifLiveToastOptOut`, dan `notifStarterOptOut` pada model `User` ([schema.prisma](file:///d:/project-code/www/arunika/prisma/schema.prisma) & [migration.sql](file:///d:/project-code/www/arunika/prisma/migrations/0001_baseline/migration.sql)).
   - `GET /api/notifications` menghitung `isUnread` per item serta `unreadCount` dari `lastNotifSeenAt`.
   - `POST /api/notifications/read` menandai terbaca secara terautentikasi & idempoten (hanya memajukan `lastNotifSeenAt`).
   - `TopbarNotificationBell` tidak lagi bergantung pada `localStorage` dan menampilkan penanda `Baru` per item.
2. **Entri Bell Baru**:
   - **WD Lolos Pemeriksa Ke-1**: tampil otomatis saat `Withdrawal.status === "PENDING"` dan `firstCheckedById` terisi.
   - **Masa Tunggu Rekening 24 Jam**: tampil saat `isBankCooldownActive(wdCooldownUntil)` aktif.
   - **Pembekuan WD / Pemeliharaan Sistem**: tampil saat `FREEZE_WD`, `FREEZE_ALL`, atau `MAINTENANCE_MODE` bernilai `"true"`.
3. **Preferensi Opt-Out Member**:
   - Member dapat mengaktifkan `notifLiveToastOptOut` (menyembunyikan live activity toast) dan `notifStarterOptOut` (menonaktifkan pengingat eBook starter) melalui tab Profil (`PATCH /api/profile`).
   - Akun `PROMO` tetap terisolasi dan tidak pernah muncul di `/api/activity/live`.
4. **Adapter Email Opsional (`src/lib/email-adapter.ts`)**:
   - Dikendalikan oleh `EMAIL_NOTIFICATIONS_ENABLED=true`, `EMAIL_PROVIDER=mock|resend`, `RESEND_API_KEY`, dan `EMAIL_FROM` (tanpa secret di repository; nonaktif secara jujur bila belum dikonfigurasi).
