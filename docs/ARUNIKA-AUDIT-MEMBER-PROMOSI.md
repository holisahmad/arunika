# Audit Member Promosi Perusahaan — Arunika

Dokumen ini berisi ruang lingkup dan skenario audit **read-only** terhadap fitur **Member Promosi Perusahaan** (tanpa mengubah kode aplikasi, tanpa mengubah database utama, dan tanpa commit/push/deploy).

## Tujuan Audit
1. Memverifikasi alur UI klik nyata di Chrome (`414×896` dan `1440×900`) pada `/corporate/promo`, `/corporate`, dan `/dashboard?tab=network`.
2. Menguji batas anggaran kumulatif **10% kas bebas setelah cadangan WD** serta potensi *race condition* saat dua permintaan `CREATE_BATCH` dikirim bersamaan.
3. Memverifikasi efek ke antrean FIFO, bonus referral ke Developer, bonus siklus/syarat WD member organik, dan label `"Posisi Promosi"` / `"Promosi Perusahaan"`.
4. Memverifikasi isolasi akun promosi: ditolak login langsung (`403`), tidak muncul di `/api/activity/live`, `/r/[username]` mengembalikan `404`, chat/tiket ditolak (`403`), dan progress/analitik eBook diabaikan.
5. Memverifikasi reaktivasi batch (`RESET_AWAITING_DEPOSIT` → `CREATE_REACTIVATION_BATCH`).
6. Memverifikasi penarikan hasil batch (`WITHDRAW_BATCH`), aturan **maker-checker `>= Rp2.000.000`**, kredit `PROMO_RETURN` ke Saldo Pengembang, dan idempotency klik dobel.
7. Memverifikasi konsistensi laporan 3-view `Global = Organik + Promosi`, isolasi payload `COMPANY_MAIN`, serta rekonsiliasi `walletVsLedgerDiff === 0`.
8. Mengaudit atomisitas dan kegagalan sebagian (*partial failure*) pada aktivasi batch serta risiko operasional sebelum *go-live*.

## Lingkungan Uji Terisolasi
- Database uji terisolasi: `arunika_audit_promo2` (di-drop setelah audit selesai).
- Server uji terisolasi: `next start -p 3025 -H 127.0.0.1`.
- Hasil audit dan bukti screenshot disimpan di `docs/audit-member-promosi-2026-12-29/`.
