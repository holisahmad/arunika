# Audit Privasi, Retensi Data, dan Hak Member — Arunika

Dokumen ini menjadi pedoman audit **read-only** atas pemetaan data pribadi, isolasi visibilitas, keamanan akses file, hak subjek data (koreksi, ekspor, penghapusan/anonimisasi tanpa merusak ledger/FIFO), serta retensi data sebelum deploy.

## Ruang Lingkup Uji Terisolasi (`arunika_audit_privacy`)
1. **Kebocoran Payload Antar-Member & Antar-Role**:
   - `/api/member/dashboard`, `/api/admin/members`, `/api/public/referrer`, `/api/corporate/finance`, `/api/corporate/overview`.
   - Memastikan tidak ada `passwordHash`, `googleId`, nomor rekening penuh, atau WA penuh yang bocor ke pihak tidak berwenang.
2. **Keamanan Akses File Unggahan**:
   - `/api/deposits/proof/[file]`: hanya pemilik deposit atau `ADMIN_MEMBER`/`DEVELOPER` yang berhak mengakses (`member lain` → `403`).
   - `/api/chat/image/[file]`: hanya pemilik tiket/percakapan (dan non-internal note) atau admin yang berhak mengakses.
3. **Pemetaan Hak Member & Retensi**:
   - Koreksi data (profil WA/kota/rekening), ekspor data pribadi member, penghapusan/anonimisasi akun tanpa merusak integritas `LedgerTransaction` & `MatrixSlot`, retensi log/bukti transfer/backup, serta kelengkapan Kebijakan Privasi pada `/ketentuan`.
4. **Visual Chrome `414×896` & `1440×900`**: `/ketentuan` & `/dashboard?tab=profile`.
