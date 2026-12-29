# Perbaikan Temuan Audit Privasi, Retensi Data, dan Hak Member — Arunika

Dokumen ini mencatat perbaikan atas seluruh temuan pada [LAPORAN.md](file:///d:/project-code/www/arunika/docs/audit-privasi-retensi-data-2026-12-29/LAPORAN.md):

1. **Ekspor Data Member Mandiri (`/api/profile/export`)**:
   - Mengembalikan file JSON terstruktur (`account`, `bankAccount` tersamar, `wallet`, `cycles`, `deposits`, `withdrawals`, `ebookProgress`, dan `supportTickets` dengan `isInternal: false` saja).
   - Tidak menyertakan `passwordHash`, `googleId`, `sessionVersion`, catatan internal admin, maupun data pribadi member lain.
   - Ditolak `401` bagi guest dan `403` saat Mode Bantuan admin (`impersonatorId`).
   - Tersedia di tab Profil member ([ProfileTab.tsx](file:///d:/project-code/www/arunika/src/components/dashboard/ProfileTab.tsx)) dengan tombol **Unduh Data Pribadi (JSON)**.
2. **Permintaan & Eksekusi Anonimisasi Akun Aman Bagi Ledger/FIFO**:
   - `POST /api/profile/anonymize-request` memverifikasi kata konfirmasi `ANONIMKAN`, password saat ini (jika akun memakai password), saldo seluruh bucket wajib `Rp0`, dan tidak ada deposit/WD `PENDING`, lalu membuat tiket prioritas `HIGH` dan audit log `MEMBER_ANONYMIZATION_REQUESTED`.
   - `ADMIN_ANONYMIZE_USER` di `POST /api/admin/controls` (`ADMIN_MEMBER` / `DEVELOPER`) mengunci baris `User` (`FOR UPDATE`), memvalidasi ulang kelayakan saldo nol dan nol transaksi `PENDING`, menghapus baris `BankAccount`, mengganti `username`, `email`, `fullName`, `waNumber`, `city`, `referralCode`, mengosongkan `passwordHash`/`googleId`, menonaktifkan akun, serta menaikkan `sessionVersion` agar seluruh sesi/token lama langsung tertolak.
   - Baris `LedgerTransaction`, `MatrixCycle`, `MatrixSlot`, `Deposit`, dan `Withdrawal` **tetap dipertahankan** sehingga rekonsiliasi `walletVsLedgerDiff` tetap `Rp0` dan struktur FIFO tidak rusak.
3. **Kebijakan Retensi & SOP Insiden Kebocoran**:
   - Bagian 5 pada [ketentuan/page.tsx](file:///d:/project-code/www/arunika/src/app/ketentuan/page.tsx) diperjelas dengan masa retensi bukti transfer & lampiran tiket (maksimal 2 tahun / kebutuhan audit), rotasi backup terenkripsi (maksimal 30 hari), hak ekspor JSON & anonimisasi akun, serta SOP insiden kebocoran (pembekuan darurat, rotasi kredensial, audit forensik, dan notifikasi maks. 3×24 jam).
