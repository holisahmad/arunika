# Audit Notifikasi & Komunikasi Member — Arunika

Dokumen ini menjadi pedoman audit **read-only** atas seluruh kanal notifikasi dan komunikasi member/admin (in-app notification bell, live activity toast, WhatsApp link/template, webhook alert, dan email/reset password) tanpa mengubah kode aplikasi, database utama, ataupun melakukan commit/push/deploy.

## Ruang Lingkup Audit
1. Pemetaan kejadian bisnis (`register`, `referral`, `deposit` manual/QRIS/VA, `WD`, `maker-checker`, bonus siklus, `auto-reset`, reaktivasi, tiket bantuan, reset password admin, unlock rekening, `freeze`/`maintenance`, Member Promosi, gateway gagal, backup gagal, snapshot kas) terhadap kanal yang tersedia.
2. Evaluasi kualitas template Bahasa Indonesia, tautan tindakan (*deep-link*), privasi data sensitif (masking nama/rekening/WA, isolasi `isInternal` & `CLOSED`), serta proteksi akun `PROMO` agar tidak memicu live toast palsu.
3. Evaluasi mekanisme *unread/read*, deduplikasi, beban request/polling, kegagalan kanal, dan kebutuhan pusat notifikasi ringan berbasis database.
