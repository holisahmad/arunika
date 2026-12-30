# Runbook Operasional Harian & Penanganan Insiden — Arunika

Dokumen ini menjadi panduan resmi tim operasional (`COMPANY_MAIN`, `ADMIN_MEMBER`, `CONSULTANT`, `DEVELOPER`) untuk menjalankan operasi harian, menjaga rekonsiliasi `Rp0`, serta merespons gangguan secara aman.

---

## 1. Pembagian Tugas Harian & Dashboard Terpadu (`/corporate/tasks`)
- **ADMIN_MEMBER**:
  - Memantau `/corporate/tasks` minimal pagi & sore: antrean deposit manual tertua, antrean WD (pemeriksa pertama & kedua), tiket chat prioritas `Tinggi` / belum dibaca, dan permintaan anonimisasi.
  - Melayani bantuan member: reset password bantuan, Mode Bantuan (*read-only*), dan buka kunci rekening berbukti.
- **DEVELOPER**:
  - Menyetujui/memantau batch **Member Promosi**, memantau kesehatan `/api/health`, worker promosi, gateway Xendit, backup terenkripsi, log error (`x-request-id`), dan kontrol kritikal (*freeze/maintenance*).
  - Bersama `ADMIN_MEMBER` menjaga **Snapshot Kas Bank Riil** harian agar tidak basi (`> 24 jam`) dan memeriksa **Rekonsiliasi** (`Seimbang / Selisih Rp0`).
- **COMPANY_MAIN**:
  - Memantau arus kas perusahaan dan indikator kesehatan kas di `/corporate/finance` (tanpa akses ke kode unik, aktivasi, Saldo Pengembang, atau bukti transfer pribadi member).
- **CONSULTANT**:
  - Memantau komisi aktivasi dan penarikan saldo konsultan sesuai minimum WD.

---

## 2. SOP Deposit, WD, Maker-Checker & Bukti Transfer
1. **Approve / Tolak Deposit Manual (`/corporate` & `/corporate/finance`)**:
   - Cocokkan nominal transfer (termasuk **kode unik 3 digit**) dengan mutasi bank resmi sebelum klik **Setujui**.
   - Periksa badge sinyal risiko ringan (duplikat hash bukti, WA/rekening, atau akun baru) bila muncul.
   - Jika ditolak, isi alasan penolakan yang jelas dalam Bahasa Indonesia agar member dapat mengunggah ulang bukti yang benar.
2. **Approve WD & Bukti Transfer WD**:
   - **WD < Rp2.000.000**: Dapat disetujui oleh 1 `ADMIN_MEMBER` atau `DEVELOPER`. Untuk transfer manual, **unggah bukti transfer WD** (JPG/PNG/WebP maks. 5 MB) melalui dialog konfirmasi agar tersimpan aman di `storage/wd-proofs/` dan dapat dilihat oleh member pemilik di tab **Dompet**.
   - **WD >= Rp2.000.000 (Maker-Checker Wajib)**:
     - Pemeriksa 1 (`ADMIN_MEMBER` atau `DEVELOPER`) menyetujui tahap pertama -> status menjadi menunggu pemeriksa kedua.
     - Pemeriksa 2 (**harus akun berbeda**) melakukan persetujuan final (dan mengunggah bukti transfer bila metode manual).
3. **Gagal WD Gateway / Refund**:
   - Bila disbursement Xendit berstatus `GATEWAY_FAILED`, saldo member otomatis dikembalikan ke dompet asal melalui transaksi ledger atomik. Admin cukup mengarahkan member memeriksa rekening tujuan dan mengajukan ulang WD.
   - Bila transfer manual gagal sebelum dana keluar, klik **Tolak** dengan alasan jelas sehingga saldo tertahan kembali ke dompet member.

---

## 3. SOP Kas Bank Riil, Rekonsiliasi & Member Promosi
1. **Snapshot Kas Bank Riil (`/corporate/finance`)**:
   - Input saldo kas bank riil aktual setiap hari (atau setelah pencairan/rekonsiliasi besar) agar umur snapshot tetap `< 24 jam`.
   - Ambang Indikator Kas: **Aman** `>= 1,15x` kewajiban siap WD | **Waspada** `1,05x–<1,15x` | **Kritis** `< 1,05x` (tunda program promosi dan pantau arus kas).
2. **Rekonsiliasi Wallet vs Ledger**:
   - Pastikan status selalu **Seimbang (Selisih Rp0)**. Bila muncul selisih `!= Rp0`, **bekukan modul WD (`FREEZE_WD`) segera** dan eskalasi ke `DEVELOPER` untuk audit ledger sebelum memproses WD baru.
3. **Member Promosi (`/corporate/promo`)**:
   - Hanya dijalankan oleh `DEVELOPER` (persetujuan kedua bila total program `>= Rp2.000.000`) dan selama porsi posisi promosi Tahap 1 `< 30%` serta kas bebas 10% mencukupi.
   - Bila sub-batch tertunda/gagal, gunakan tombol **Lanjutkan/Retry** yang idempoten tanpa mengulang sub-batch yang sudah selesai.

---

## 4. SOP Bantuan Member & SLA Chat (`/corporate/chat`)
- **SLA Tiket**:
  - Prioritas **Tinggi** (lock rekening, WD, deposit, keamanan) & tiket berumur `>= 6 jam`: respons awal maksimal **2–4 jam** pada jam operasional.
  - Prioritas **Normal** (eBook, pertanyaan umum): maksimal **1x24 jam**.
  - Eskalasi ke `DEVELOPER` bila menyangkut bug saldo/FIFO, error 5xx, atau indikasi penyalahgunaan.
- **Reset Password Bantuan**:
  - Verifikasi identitas member terlebih dahulu, buat password sementara (`ARN-XXXX-XXXX`), kirim melalui template WA (tanpa mencetak password di URL publik; member wajib mengganti password saat login).
- **Mode Bantuan**:
  - Gunakan hanya untuk melihat dashboard member (*read-only*, cookie `Secure` di produksi); tidak pernah bisa mengajukan deposit/WD/ubah rekening.
- **Buka Kunci Rekening**:
  - Wajib memeriksa bukti pendukung dan mencentang verifikasi. Setelah dibuka, **cooldown WD 24 jam** aktif secara otomatis untuk mencegah pengurasan akun.

---

## 5. SOP Freeze / Maintenance, Backup & Insiden
1. **Freeze / Maintenance (`/corporate`)**:
   - Gunakan `FREEZE_DEPOSIT`, `FREEZE_WD`, `FREEZE_REGISTER`, atau `FREEZE_ALL` sesuai dampak.
   - Pembekuan global (`FREEZE_ALL`) atau penangguhan massal wajib mengisi alasan dan mengetik kata konfirmasi **`BEKUKAN`**.
2. **Backup & Restore (`scripts/backup-arunika.mjs`)**:
   - Jalankan cron harian terenkripsi AES-256-GCM + checksum SHA-256 (mencakup `pg_dump` dan seluruh `storage/`, termasuk `proofs/`, `wd-proofs/`, `ebooks/`, `chat/`).
   - Pantau kapasitas disk (`>= 80%` memicu peringatan) dan pastikan salinan off-server terverifikasi restore secara berkala.
3. **Observability & Insiden Keamanan**:
   - Catat `x-request-id` dari respons error atau pesan member untuk menelusuri log JSON terstruktur (password/token/rekening/WA sudah terredaksi otomatis).
   - Pantau `/api/health` (`200` sehat, `503` DB bermasalah) dan webhook `OPS_ALERT_WEBHOOK_URL`.
   - Bila terjadi indikasi kebocoran data/akun terambil alih: aktifkan `FREEZE_WD` / `FREEZE_ALL`, cabut sesi akun terdampak (reset password + `sessionVersion`), audit `AuditLog`, dan siapkan komunikasi transparan ke member terdampak.

---

## 6. Prosedur Go / No-Go & Rollback Ringkas
- Ikuti ceklis lengkap di `docs/ARUNIKA-GERBANG-DEPLOY.md` sebelum membuka akses publik.
- **Rollback sebelum transaksi uang masuk**: kembalikan build sebelumnya, uji `/api/health` dan smoke test.
- **Rollback sesudah transaksi uang masuk**: **jangan restore database lama**; aktifkan `FREEZE_DEPOSIT` & `FREEZE_WD`, perbaiki kode secara *forward-fix*, verifikasi rekonsiliasi `Selisih Rp0`, baru buka kembali modul.
