# Laporan Audit Ketentuan, Klaim Marketing, & Konsistensi Aturan — Arunika

- **Tanggal**: 30 Desember 2026
- **Mode Audit**: Read-only terhadap kode aplikasi & database utama (inspeksi langsung pada `src/lib/matrix-math.ts`, `src/lib/marketing-materials.ts`, `src/app/ketentuan/page.tsx`, `src/app/help/page.tsx`, `src/app/r/[username]/page.tsx`, dan komponen notifikasi/toast).
- **Penafian**: Rekomendasi di bawah ini bersifat penyelarasan redaksi teknis terhadap perilaku sistem nyata dan **bukan nasihat hukum final**.

---

## 1. Perbandingan Aturan Nyata vs Redaksi di Aplikasi

| Aspek Aturan Nyata (`matrix-math.ts` / Sistem) | Kondisi Redaksi Saat Ini | Status |
| :--- | :--- | :--- |
| **Biaya Deposit**: `Rp500.000` (base) + `Rp50.000` (aktivasi) + **biaya bank `Rp5.000`** (default) + kode unik `1–999` (`~Rp555.xxx`) | Slide 3 `/marketing`, naskah 1/5 menit, dan FAQ `/help` masih menulis contoh `Rp500.000 + Rp50.000 + kode unik` (`Rp550.666`) tanpa menyebut biaya bank deposit `Rp5.000`. | **TEMUAN MAYOR** |
| **Biaya WD**: `10%` biaya admin + **biaya bank WD `Rp5.000`** (default) + **Maker-Checker `>= Rp2.000.000`** | `/ketentuan`, FAQ `/help`, dan `/marketing` hanya menyebut `biaya admin 10%` tanpa menjelaskan biaya bank WD serta persetujuan dua pemeriksa untuk WD `>= Rp2.000.000`. | **TEMUAN MAYOR** |
| **Metode Pembayaran**: Manual + QRIS Otomatis + VA Otomatis (sesuai pengaturan gateway) | `/ketentuan` Bagian 2 masih menyebut *"Deposit diverifikasi secara manual oleh Admin Member"* saja. | **TEMUAN MAYOR** |
| **Masa Tunggu Unlock Rekening**: `24 jam` cooldown WD pasca-buka kunci | `/ketentuan` Bagian 3 belum menyebut masa tunggu 24 jam pasca-buka kunci rekening (baru disebut di `/marketing` slide 5). | **TEMUAN MINOR** |
| **Syarat Referral Tahap 2**: `minReferrals = 2` (total referral di siklus berjalan) | FAQ `/help` (`siklus`) menulis *"2 referral baru"* yang dapat ditafsirkan sebagai 2 tambahan di atas 1 sebelumnya (total 3). | **TEMUAN MINOR** |
| **Simulasi `7–14 hari` & `Rp16 juta+` (`/marketing` slide 3)** | Sudah disertai `honestNote` bahwa itu simulasi bersyarat dan bukan janji tanggal/nominal pasti, namun penyebutan `7–14 hari` tanpa dasar historis produksi berisiko disalahpahami. | **TEMUAN MINOR** |
| **Member Promosi Perusahaan (`PROMO`)** | Sudah diungkapkan secara jujur di `/ketentuan` Bagian 1; label `"Posisi Promosi"` & `"Promosi Perusahaan"` tampil di UI jaringan & direktori admin; tidak ada toast palsu. | **KONSISTEN** |
| **Privasi, Retensi, Ekspor JSON & Anonimisasi** | `/ketentuan` Bagian 5 sudah selaras dengan implementasi ekspor JSON, retensi bukti 2 tahun / backup 30 hari, anonimisasi saldo `Rp0`, dan SOP insiden 3×24 jam. | **KONSISTEN** |
| **eBook Starter (2 judul, 30 hari) & Kuota (`20 / 30 / 50`)** | Konsisten di seluruh `/marketing`, `/help`, `/ebooks`, dan `/api/notifications`. | **KONSISTEN** |

---

## 2. Daftar Temuan Kritis, Mayor, Minor & Rekomendasi Redaksi

### Kritis
- **Tidak ada temuan Kritis** (tidak ada janji penghasilan pasti tanpa syarat, tidak ada bahasa kode enum mentah ke user, dan pengungkapan Member Promosi serta privasi sudah tercantum).

### Mayor
1. **Ketidakcocokan Nominal Deposit & WD Akibat Biaya Bank `Rp5.000` Belum Tercantum di `/ketentuan`, FAQ `/help`, dan `/marketing`**
   - **Lokasi**: `src/lib/marketing-materials.ts` (Slide 3, Naskah 1 menit, Naskah 5 menit), `src/app/help/page.tsx` (`FAQ_CATEGORIES`), `src/app/ketentuan/page.tsx` (Bagian 2).
   - **Rekomendasi Redaksi**: Perbarui contoh rincian menjadi *"Rp500.000 (pendaftaran) + Rp50.000 (aktivasi) + biaya layanan/bank (bawaan Rp5.000, sesuai pengaturan aktif) + kode unik 3 digit (contoh total Rp555.666)"* dan pada WD menjadi *"biaya admin 10% ditambah biaya bank transfer (bawaan Rp5.000), serta verifikasi dua tahap (maker-checker) untuk nominal Rp2.000.000 ke atas"*.
2. **Redaksi Metode Pembayaran di `/ketentuan` Masih Hanya Menyebut Transfer Manual**
   - **Lokasi**: `src/app/ketentuan/page.tsx` (Bagian 2).
   - **Rekomendasi Redaksi**: Ubah menjadi *"Deposit dapat dilakukan melalui transfer manual yang diverifikasi Admin Member atau kanal pembayaran otomatis (QRIS / Virtual Account) yang aktif di halaman Deposit."*

### Minor
3. **Istilah *"2 referral baru"* pada FAQ Siklus `/help`**: Ubah menjadi *"minimal 2 referral langsung aktif pada siklus berjalan"* agar konsisten dengan `STAGE_REWARDS[2].minReferrals = 2`.
4. **Masa Tunggu 24 Jam Pasca-Unlock Rekening di `/ketentuan`**: Tambahkan satu kalimat pada Bagian 3 mengenai penahanan sementara WD selama 24 jam setelah rekening dibuka kuncinya demi keamanan akun.
5. **Angka Estimasi `7–14 hari` pada Slide 3 `/marketing`**: Pertimbangkan menghapus rentang hari `7–14 hari` sebelum ada data historis produksi nyata, cukup menjelaskan bahwa kecepatan penuh bergantung pada laju pertumbuhan member baru di antrean FIFO.
