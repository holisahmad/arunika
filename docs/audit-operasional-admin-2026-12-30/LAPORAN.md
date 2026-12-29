# Laporan Audit Operasional Harian & Kesiapan Tim Admin — Arunika

- **Tanggal**: 30 Desember 2026
- **Mode Audit**: Read-only terhadap kode aplikasi & database utama; simulasi antrean harian dijalankan pada database terisolasi `arunika_audit_ops` + server Next.js terisolasi (port `3034`) + Chrome Headless (`414×896` dan `1440×900`), lalu database uji dibersihkan.
- **Bukti Visual**:
  - `docs/audit-operasional-admin-2026-12-30/corporate-414x896.png` & `corporate-1440x900.png`
  - `docs/audit-operasional-admin-2026-12-30/finance-414x896.png` & `finance-1440x900.png`
  - `docs/audit-operasional-admin-2026-12-30/chat-414x896.png` & `chat-1440x900.png`

---

## 1. Hasil Simulasi Alur Operasional Terisolasi (`arunika_audit_ops`)

| Skenario Uji | Hasil | Bukti Nyata |
| :--- | :--- | :--- |
| Pemisahan Role (`COMPANY_MAIN`, `ADMIN_MEMBER`, `CONSULTANT`, `DEVELOPER`) | **Lolos** | `COMPANY_MAIN` (`canApprove: false`), `ADMIN_MEMBER` (`canApprove: true`, tolak `CREATE_BATCH` promo `403`), `CONSULTANT` (tolak `/api/corporate/finance` `403`). |
| Klasifikasi Umur Antrean SLA (`<1j`, `1–6j`, `6–24j`, `>24j`) | **Lolos** | `ageBuckets: { lt1h: 1, 1to6h: 1, 6to24h: 1, gt24h: 2 }` terhitung akurat. |
| Maker-Checker WD `>= Rp2.000.000` (2 admin berbeda) | **Lolos** | `adm1_ops` → `FIRST_CHECKED`, `adm2_ops` → `ok: true` (`APPROVED`), `walletVsLedgerDiff = 0`. |
| Buka Kunci Rekening + Masa Tunggu 24 Jam & Snapshot Kas | **Lolos** | `UNLOCK_USER_BANK` (`unlockOk: true`) dan `POST /api/corporate/finance` (`snapshotOk: true`). |
| Visual Chrome `414×896` & `1440×900` (`/corporate`, `/corporate/finance`, `/corporate/chat`) | **Lolos** | Seluruh `6` viewport memiliki `overflowX: false`. |

---

## 2. Pembagian Tugas Per Role, SLA & Eskalasi

| Role | Tanggung Jawab Harian | Batasan Sistem |
| :--- | :--- | :--- |
| **`ADMIN_MEMBER`** (Minimal **2 orang** aktif untuk maker-checker) | Verifikasi deposit manual & pengecualian, review WD (checker 1 & checker 2 untuk `>= Rp2.000.000`), balas chat bantuan (`/corporate/chat`), reset password & unlock rekening, update snapshot kas harian, persetujuan kedua program promosi `>= Rp2.000.000`, serta eksekusi anonimisasi akun saldo `Rp0`. | Tidak bisa ubah fee/persentase sistem, tidak bisa membuat/menarik batch promosi, tidak bisa melihat rincian `Saldo Pengembang`. |
| **`DEVELOPER`** | Pemeliharaan sistem/gateway/eBook (`/corporate/ebooks`), monitoring rekonsiliasi & worker promo (`/corporate/promo`), review darurat/eskalasi teknis, serta WD `Saldo Pengembang`. | Akses penuh teknis & keuangan; wajib diaudit melalui `AuditLog`. |
| **`COMPANY_MAIN`** | Pemantauan eksekutif arus kas perusahaan, segmen `Global/Organik/Promosi`, dan rasio kas bank riil vs kewajiban di `/corporate` dan `/corporate/finance`. | Hanya baca (*read-only*) pada antrean keuangan, tidak melihat `activationFee`, `uniqueCode`, maupun `Saldo Pengembang`. |
| **`CONSULTANT`** | Memantau fee aktivasi Rp50.000 dan melakukan WD Saldo Konsultan (min. Rp50.000). | Tidak memiliki akses ke panel admin/keuangan/chat korporat. |

### Target SLA & Jalur Eskalasi
- **Deposit Manual & Pengecualian Gateway**: Target `< 1 jam` (maks. `< 6 jam`); eskalasi jika masuk bucket `> 6 jam`.
- **WD Normal & Maker-Checker (`>= Rp2jt`)**: Checker 1 `< 2 jam`, Checker 2 `< 4 jam` (maks. `< 24 jam`); bila `> 24 jam` wajib ditangani shift admin berikutnya.
- **Tiket Chat Prioritas `HIGH` (WD/Lock/Keamanan/Anonimisasi)**: Respon awal `< 30 menit` pada jam operasional.
- **Snapshot Kas Bank Riil**: Wajib diperbarui minimal **1× setiap 24 jam** agar status kesegaran tidak basi.
- **Insiden Gateway / Server / Selisih Rekonsiliasi `!= Rp0`**: Aktifkan `FREEZE_WD` atau `FREEZE_ALL` (wajib alasan & kata konfirmasi `BEKUKAN`), cek `/api/health`, lalu eskalasi ke `DEVELOPER`.

---

## 3. Simulasi Beban & Titik Antrean Macet (`100 / 500 / 1.000` Member/Hari)

| Metrik Harian (Estimasi Konservatif) | `100` Member/Hari | `500` Member/Hari | `1.000` Member/Hari |
| :--- | ---: | ---: | ---: |
| Deposit Baru + Reaktivasi (asumsi 30% manual) | ~30 manual / 70 otomatis | ~150 manual / 350 otomatis | ~300 manual / 700 otomatis |
| Pengajuan WD (normal + ~15% maker-checker) | ~20 WD (3 besar) | ~100 WD (15 besar) | ~200 WD (30 besar) |
| Tiket Chat Bantuan / Reset / Unlock (~10%) | ~10 tiket/hari | ~50 tiket/hari | ~100 tiket/hari |
| Kebutuhan Personel `ADMIN_MEMBER` | **2 admin** (1 shift overlap) | **3–4 admin** (2 shift) | **5–6 admin** (2–3 shift + PIC maker-checker) |

### Titik Potensi Antrean Macet (*Bottleneck*)
1. **Satu Admin Online Saat Ada WD `>= Rp2.000.000`**: Karena sistem memblokir self-approval, jika hanya 1 admin aktif, WD besar menumpuk di status `FIRST_CHECKED`.
2. **Terpencar di 4 Halaman Berbeda**: Admin harus memeriksa `/corporate` (member/reset/unlock/kontrol), `/corporate/finance` (deposit/WD/snapshot/rekonsiliasi), `/corporate/chat` (tiket unread/pending), dan `/corporate/promo` (persetujuan kedua program/WD batch).
3. **Antrean Deposit Manual saat Lonjakan**: Tanpa filter cepat atau dorongan ke QRIS/VA otomatis, 300 bukti transfer/hari akan membebani verifikasi manual.

---

## 4. Rekomendasi Dashboard Tugas Terpadu & SOP Ringan
1. **Dashboard Tugas Terpadu Admin (`/corporate/tasks` atau Ringkasan Atas `/corporate`)**:
   - Menyatukan dalam 1 layar: jumlah deposit pending tertua, WD menunggu checker ke-1 vs checker ke-2 (`FIRST_CHECKED`), tiket chat `OPEN` prioritas `HIGH`/unread, persetujuan kedua Member Promosi, permintaan anonimisasi akun, serta status kesegaran snapshot kas (`<= 24 jam`) — masing-masing dengan tautan langsung ke halaman eksekusinya.
2. **SOP Ringan Harian (Checklis Awal & Tutup Shift)**:
   - *Awal Shift*: Cek `/api/health`, pastikan `walletVsLedgerDiff = Rp0`, perbarui snapshot kas bank riil, selesaikan antrean `> 6 jam` & tiket `HIGH`.
   - *Tutup Shift*: Nolkan WD `FIRST_CHECKED`, pastikan tidak ada tiket `OPEN` belum terbaca, cek backup `pg_dump` harian sukses.
