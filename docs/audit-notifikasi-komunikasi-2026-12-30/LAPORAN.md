# Laporan Audit Notifikasi & Komunikasi Member — Arunika

- **Tanggal**: 30 Desember 2026
- **Mode Audit**: Read-only terhadap kode aplikasi & database utama (berdasarkan inspeksi langsung `src/app/api/notifications/route.ts`, `src/components/TopbarSearchAndNotif.tsx`, `src/app/api/activity/live/route.ts`, `src/lib/admin-assistance.ts`, `src/lib/backup-helpers.ts`, dan `scripts/backup-arunika.mjs`).

---

## 1. Pemetaan Kejadian Bisnis terhadap Kanal Notifikasi

| Kejadian / Peristiwa | In-App Bell (`/api/notifications`) | Toast / Live UI | WhatsApp (`wa.me`) | Email / Webhook | Catatan |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Register & Onboarding** | — | Form toast | — | — | Belum ada pesan selamat datang / pengingat aktivasi di bell. |
| **Bonus Referral Masuk** | Ya (`ref-{id}`, max 2 terbaru) | — | — | — | Tautan ke `/dashboard?tab=wallet`. |
| **Deposit Manual / QRIS / VA (`PENDING`/`APPROVED`/`REJECTED`)** | Ya (`dep-{id}-{status}`, max 2) | `ActionToast` | — | — | Menampilkan alasan penolakan atau nominal; `alwaysKeep` saat `PENDING`. |
| **WD & Maker-Checker (`PENDING`/`APPROVED`/`REJECTED`)** | Ya (`wd-{id}-{status}`, max 2) | `ActionToast` | — | — | **Gap**: belum membedakan pesan `FIRST_CHECKED` vs menunggu pemeriksa ke-1. |
| **Bonus Siklus, Progres Mitra & Auto-Reset** | Ya (`cycle-*`, `slot-*`) | Live toast (`STAGE_ENTRY` organik saja) | — | — | Live activity menyaring `accountType: "ORGANIC"` dan menyamarkan nama (`Bu** S.`). |
| **Reaktivasi & Akses eBook Starter** | Ya (`starter-expiring-*`, `starter-expired`) | — | — | — | Timestamp deterministik berbasis `starterExpiresAt` (tidak memicu unread palsu). |
| **Tiket Chat Bantuan (`OPEN`/`RESOLVED`)** | Ya (`tkt-{id}`, exclude `isInternal` & `CLOSED`) | — | — | — | Admin juga melihat ringkasan tiket terbuka di bell & `/corporate/chat`. |
| **Reset Password Admin** | — | Modal hasil admin | Ya (`buildResetPasswordWaUrl`) | — | Template Bahasa Indonesia + peringatan kedaluwarsa 24 jam + wajib ganti password. |
| **Unlock Rekening (+ Cooldown 24 Jam)** | Ya (`bank-locked-*`) | `ActionToast` | — | — | Tidak ada notifikasi in-app khusus saat rekening baru dibuka kuncinya / masa tunggu aktif. |
| **Freeze / Maintenance Global** | — | Banner di `/corporate` | — | — | **Gap**: member di `/dashboard` belum mendapat notifikasi bell khusus saat freeze/maintenance aktif. |
| **Member Promosi (Batch/Worker)** | Terisolasi (tidak masuk live toast) | — | — | — | Akun `PROMO` tidak bisa login (`403`) dan tidak muncul di `/api/activity/live`. |
| **Gateway Gagal / Backup Gagal / Snapshot Kas Basi** | — | Banner di `/corporate/finance` & `/corporate/tasks` | — | Webhook (`BACKUP_ALERT_WEBHOOK_URL`) | Backup/health alert via webhook opsional; belum masuk tabel notifikasi admin di DB. |

---

## 2. Evaluasi Beban Request, Privasi, Dedupe & Kualitas Kanal

- **Beban Request & Polling Ringan**:
  - `TopbarNotificationBell` memuat `/api/notifications` **sekali saat shell dimuat** (tanpa interval polling berkala), sehingga sangat hemat request.
  - `/api/activity/live` memakai cache memori `30 detik` (`setIntoCache("live_activity_stages", ..., 30_000)`), hanya menampilkan 3 event terbaru `ORGANIC` non-suspended, dan menyamarkan nama (`maskMemberName`).
- **Privasi Data Sensitif**:
  - Catatan internal tiket (`isInternal: true`) dan tiket `CLOSED` dikecualikan dari `buildMemberNotifications`.
  - Nomor rekening penuh, password/hash, dan data pribadi member lain tidak pernah dikirim ke payload notifikasi.

---

## 3. Temuan Kritis, Mayor, Minor & Rekomendasi

### Kritis
- **Tidak ada temuan Kritis** terkait kebocoran privasi, spam, maupun kebocoran akun `PROMO` ke live toast.

### Mayor
1. **Status *Read/Unread* Notifikasi Bell Masih Disimpan di `localStorage` Browser (`arunika_notif_seen_at_*`)**
   - **Lokasi**: `src/components/TopbarSearchAndNotif.tsx`.
   - **Dampak**: Jika member membuka akun dari perangkat lain (mis. HP lalu laptop), status sudah dibaca tidak tersinkron; selain itu membuka bell langsung memanggil `markAllSeen()` untuk seluruh item sekaligus tanpa status baca per item.
2. **Belum Ada Pengiriman Email / Notifikasi Otomatis Saat Member Tidak Sedang Membuka Web**
   - **Dampak**: Tidak ada saluran push/email otomatis (mis. untuk lupa password mandiri, konfirmasi deposit QRIS/VA sukses saat tab sudah ditutup, atau pengingat 3 hari sebelum masa eBook starter habis). Reset password saat ini mengandalkan jalur manual WhatsApp admin (`wa.me`).
3. **Kejadian `WD FIRST_CHECKED`, `UNLOCK_USER_BANK`, dan `FREEZE_WD`/`MAINTENANCE` Belum Punya Entri Khusus di Bell Member**
   - **Dampak**: Member yang sedang menunggu WD besar (`>= Rp2.000.000`) hanya melihat "Pengajuan WD menunggu proses" tanpa keterangan sudah melewati pemeriksaan ke-1, dan saat `FREEZE_WD` aktif member baru tahu ketika mencoba submit WD.

### Minor
4. **Pembatasan Riwayat Bell (`take: 2` per kategori, max `10` item total)**: Jika ada 3 deposit berturut-turut, item terlama langsung tergeser karena notifikasi dibangun secara *synthesized/on-the-fly* dari tabel transaksi, bukan dari tabel log notifikasi khusus.
5. **Belum Ada Preferensi Opt-Out Notifikasi**: Belum ada pengaturan bagi member untuk memilih menyembunyikan live toast aktivitas komunitas atau pengingat starter.

---

## 4. Rekomendasi Pusat Notifikasi Ringan (Tahap Berikutnya)
1. **Tabel `Notification` Ringan Opsional + Retensi 30 Hari** (atau penambahan `lastNotifSeenAt` di `User`): cukup 1 kolom `lastNotifSeenAt` di `User` jika ingin tetap ultra-ringan tanpa tabel baru, agar sinkron lintas perangkat.
2. **Tambahkan Entri Bell untuk `FREEZE_WD`/`MAINTENANCE` & Status `FIRST_CHECKED`**: tampilkan informasi jujur saat ada pembekuan aktif atau tahap maker-checker di `/api/notifications`.
3. **Opsional Adapter Email (Resend/SMTP)**: disiapkan di belakang feature flag env agar bila suatu saat diaktifkan, lupa password & konfirmasi transaksi bisa terkirim tanpa mengubah logika inti.
