# Audit Operasional Harian & Kesiapan Tim Admin — Arunika

Dokumen ini menjadi pedoman audit **read-only** terhadap alur kerja harian tim operasional (`COMPANY_MAIN`, `ADMIN_MEMBER`, `CONSULTANT`, `DEVELOPER`), kapasitas antrean pada skala `100 / 500 / 1.000` member/hari, SLA, eskalasi insiden, dan kebutuhan dashboard tugas terpadu tanpa mengubah kode aplikasi atau database utama.

## Ruang Lingkup Simulasi Terisolasi (`arunika_audit_ops`)
1. **Antrean Keuangan & Umur SLA**: Simulasi antrean deposit manual, WD normal, WD maker-checker (`>= Rp2.000.000`), dan distribusi `ageBuckets` (`<1j`, `1-6j`, `6-24j`, `>24j`) di `/api/corporate/finance`.
2. **Ruang Chat Bantuan & Anonimisasi**: Simulasi tiket `OPEN` prioritas `HIGH`, `adminUnreadCount`, catatan internal, serta penanganan tiket permintaan anonimisasi/reset password/unlock rekening.
3. **Bantuan Admin & Kontrol Darurat**: Uji `ADMIN_RESET_TEMP_PASSWORD`, `UNLOCK_USER_BANK` (+ masa tunggu 24 jam), dan `TOGGLE_SETTING` (`FREEZE_WD`) dengan alasan wajib & audit log.
4. **Snapshot Kas, Promo Worker & eBook**: Pembaruan snapshot kas bank riil, pemantauan antrean worker, dan katalog eBook.
5. **Pemisahan Tugas & Isolasi Role**: Verifikasi batas akses nyata antara `COMPANY_MAIN`, `ADMIN_MEMBER`, `CONSULTANT`, dan `DEVELOPER`.
6. **Visual Chrome `414×896` & `1440×900`**: `/corporate`, `/corporate/finance`, dan `/corporate/chat`.
