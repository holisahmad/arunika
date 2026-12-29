# Laporan Audit Privasi, Retensi Data, dan Hak Member — Arunika

- **Tanggal**: 29 Desember 2026
- **Mode Audit**: Read-only terhadap kode aplikasi & database utama; pengujian aktif dijalankan pada database terisolasi `arunika_audit_privacy` + server Next.js terisolasi (port `3032`) + Chrome Headless (`414×896` dan `1440×900`), lalu database uji dibersihkan.
- **Bukti Visual**:
  - `docs/audit-privasi-retensi-data-2026-12-29/ketentuan-414x896.png`
  - `docs/audit-privasi-retensi-data-2026-12-29/ketentuan-1440x900.png`
  - `docs/audit-privasi-retensi-data-2026-12-29/profile-414x896.png`
  - `docs/audit-privasi-retensi-data-2026-12-29/profile-1440x900.png`

---

## 1. Pemetaan Data Pribadi, Tujuan, & Dasar Persetujuan

| Kategori Data | Field / Artefak | Tujuan Pemrosesan | Dasar Pemrosesan |
| :--- | :--- | :--- | :--- |
| **Identitas Akun** | `fullName`, `username`, `email`, `city`, `passwordHash`, `googleId` | Autentikasi, profil komunitas, segmentasi wilayah, watermark eBook | Persetujuan eksplisit (`termsVersion`, `termsAcceptedAt`) saat `/register` & Google OAuth |
| **Kontak** | `waNumber` | Verifikasi duplikat akun, komunikasi reset password admin, koordinasi operasional | Persetujuan registrasi & kebutuhan layanan |
| **Data Finansial** | `bankName`, `accountNumber`, `accountHolderName`, `wdCooldownUntil` | Pencairan dana (WD) terkunci (*Bank Lock*) & pencegahan fraud lintas akun | Pelaksanaan perjanjian transaksi / keamanan finansial |
| **Bukti & Tiket** | `storage/proofs/proof-*.webp`, lampiran chat, isi pesan tiket, `SupportTicket.category` | Verifikasi deposit manual & layanan bantuan admin-member | Pelaksanaan layanan & jejak audit |
| **Audit & Keamanan** | `AuditLog` (`actorId`, `action`, `targetUserId`, `metadataJson`, `ipAddress`), rate-limit in-memory IP | Jejak forensik aksi sensitif & proteksi brute-force | Kepentingan sah keamanan sistem |
| **Cookie & Sesi** | `arunika_session` (`HttpOnly`, `SameSite=Lax`, `Secure` di produksi), `arunika_preview_ref` | Sesi login terenkripsi JWT & atribusi sumber pratinjau eBook (7 hari) | Kebutuhan teknis sesi & atribusi referral |
| **Gateway & eBook** | Referensi transaksi Xendit (tanpa simpan kartu/CVV), `EbookReadProgress`, `EbookPreviewLink` | Pembayaran QRIS/VA/Disbursement & kuota/analitik baca | Pelaksanaan transaksi & hak baca |
| **Member Promosi** | Identitas sintetis (`@promo.arunika.internal`, `62800...`), me-mirror rekening Developer | Posisi promosi perusahaan tanpa data member riil & tanpa login langsung | Kepentingan operasional perusahaan (diungkapkan di `/ketentuan`) |

---

## 2. Hasil Uji Kebocoran Payload & Akses File (Terisolasi)

| Pengujian | Hasil | Bukti Nyata |
| :--- | :--- | :--- |
| `/api/member/dashboard` tidak membocorkan WA/email member lain (`childSlots`) | **Lolos** | `mem1DashLeaksMem2WaOrEmail: false` (hanya `username`, `fullName`, `city`, `accountType`). |
| `/api/member/dashboard` menyamarkan rekening milik sendiri | **Lolos** | `mem1DashMasksOwnBank: true` (digit penuh `123456789012` tidak muncul). |
| `/api/public/referrer` tidak membocorkan WA/email/rekening pengajak | **Lolos** | `pubRefLeaksWaOrEmailOrBank: false`. |
| `/api/admin/members` menyamarkan WA & rekening, tanpa `passwordHash` | **Lolos** | `adminMembersMasksWaAndBank: true`, `hasPasswordHashAnywhere: false`. |
| `/api/deposits/proof/[file]` (`storage/proofs/proof-*.webp`) | **Lolos** | Validasi ketat pola `proof-*.webp` (`400` untuk nama asing), `401` untuk guest, `403` untuk member lain, `Cache-Control: private, no-store`, `X-Content-Type-Options: nosniff`. |
| Visual Chrome `414×896` & `1440×900` (`/ketentuan` & `/dashboard?tab=profile`) | **Lolos** | Seluruh 4 tampilan memiliki `overflowX: false`. |

---

## 3. Evaluasi Hak Member, Retensi, & Celah yang Ditemukan

### Sudah Tersedia
- **Hak Koreksi Data**: Member dapat memperbarui `city` dan `waNumber` melalui `PATCH /api/profile` (dengan validasi duplikat WA & audit log), serta mengubah password (`/api/auth/change-password`) dan mengajukan buka kunci rekening melalui Admin (`/api/admin/members`).
- **Isolasi Catatan Internal**: `SupportChatMessage.isInternal` terisolasi dari payload member dan akses gambar lampiran.
- **Ringkasan Privasi di `/ketentuan`**: Bagian 5 sudah menjelaskan penggunaan data, retensi selama akun aktif, dan saluran bantuan `/help`.

### Temuan & Rekomendasi Perbaikan Ringan Sebelum Deploy
1. **Mayor — Belum Ada Endpoint Ekspor Data Member (`/api/profile/export`)**:
   - Member belum memiliki tombol/endpoint *self-service* untuk mengunduh salinan data pribadinya (profil, riwayat deposit/WD tersamar, progres baca eBook, tiket).
2. **Mayor — Belum Ada Mekanisme Penghapusan / Anonimisasi Akun yang Aman Bagi Ledger/FIFO**:
   - `User` memiliki relasi `LedgerTransaction`, `MatrixSlot`, `Deposit`, dan `Withdrawal`. Menghapus baris `User` secara fisik akan merusak rekonsiliasi `walletVsLedgerDiff` dan pohon `MatrixSlot`.
   - **Rekomendasi**: Sediakan permintaan/proses **Anonimisasi Akun** (mengubah `fullName`, `email`, `waNumber`, `city`, menghapus `passwordHash`/`googleId`, mengosongkan `BankAccount`, dan menandai status akun nonaktif/anonim) setelah seluruh kewajiban saldo nol & tidak ada transaksi `PENDING`, sehingga PII terhapus sementara **jejak angka ledger & struktur FIFO tetap utuh `Rp0`**.
3. **Minor — Kebijakan Retensi & Pembersihan Berkala**:
   - Belum ada jadwal pembersihan otomatis untuk file bukti transfer lama (`storage/proofs/`), lampiran chat tiket yang sudah `CLOSED > 180 hari`, `AuditLog` berusia sangat tua, serta masa retensi backup off-server.
   - **Rekomendasi**: Dokumentasikan jadwal retensi eksplisit di `/ketentuan` (mis. bukti transfer & lampiran tiket disimpan maksimal 1–2 tahun atau sesuai kebutuhan audit transaksi, backup dirotasi 30 hari terenkripsi) serta tambahkan penjelasan hak ekspor & anonimisasi data.
4. **Minor — Prosedur Insiden Kebocoran Data**:
   - Tambahkan SOP ringkas penanganan insiden kebocoran (rotasi `JWT_SECRET` & kunci API, pembekuan sementara via `FREEZE_ALL`, audit `AuditLog`, dan notifikasi ke member terdampak dalam 3×24 jam sesuai standar UU PDP).
