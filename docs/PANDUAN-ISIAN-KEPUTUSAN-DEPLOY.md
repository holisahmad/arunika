# Panduan Isian Keputusan Deploy Arunika

Dokumen ini untuk diisi Cak Holis sebelum deploy produksi. Isi yang sudah diputuskan, kosongkan yang belum. Jangan menulis password, token, secret, atau connection string berkredensial di dokumen ini.

## 1. Domain dan server

- Domain/subdomain final Arunika: 
- Registrar/DNS dikelola di: 
- Server/VPS yang dipakai: 
- Lokasi server: 
- Spesifikasi server: 
- Sistem operasi: 
- Reverse proxy HTTPS: Nginx / Caddy / Cloudflare / lainnya: 
- Penanggung jawab akses server: 
- Lokasi backup off-server: 
- Retensi backup yang diinginkan: 14 hari / 30 hari / lainnya: 

Catatan Muse: fase awal wajib satu proses Node.js saja. Jangan multi-instance/serverless sebelum rate limit, cache, reservasi kode unik, konversi eBook, dan storage dipindahkan ke layanan bersama.

## 2. Database produksi

- PostgreSQL di server yang sama atau terpisah: 
- Nama database produksi: 
- Backup otomatis harian: ya / belum: 
- Backup folder `storage/` otomatis: ya / belum: 
- Siapa yang menerima alert backup gagal: 

Catatan Muse: jangan menulis password database di sini. Password hanya di environment server.

## 3. Rekening dan QRIS perusahaan

- Bank/e-wallet perusahaan: 
- Nomor rekening perusahaan: 
- Nama pemilik rekening: 
- QRIS merchant perusahaan: sudah ada / belum: 
- File gambar QRIS disimpan di: 
- Siapa yang boleh mengubah rekening/QRIS perusahaan: 
- Apakah pengaturan pembayaran dikunci setelah diisi: ya / tidak: 

Catatan Muse: nomor rekening perusahaan memang akan tampil ke member untuk deposit, tetapi tetap jangan membagikan dokumen ini ke publik.

## 4. Akun korporat produksi

Isi nama penanggung jawab dan email/username yang akan dibuat. Jangan menulis password.

| Role | Nama penanggung jawab | Email/username produksi | Catatan |
| --- | --- | --- | --- |
| Perusahaan Utama |  |  | Melihat ringkasan perusahaan, tidak melihat kode unik/aktivasi/developer |
| Admin Member |  |  | Approve deposit/WD, chat, bantuan reset password, unlock rekening |
| Konsultan |  |  | Menerima fee aktivasi |
| Developer |  |  | Super admin, Saldo Pengembang, audit log, kontrol kritikal |

Catatan Muse: akun test lokal tidak dibawa ke produksi. Password produksi dibuat baru dan unik untuk tiap akun.

## 5. eBook starter dan izin bagikan

- Dua eBook starter yang dikonfirmasi: 
  1. 
  2. 
- eBook yang hak distribusinya aman untuk Bagikan Pratinjau: 
  - 
  - 
  - 
- eBook yang tidak boleh dibagikan: 
  - 
  - 

Catatan Muse: saat audit terakhir ada 18 eBook aktif, 2 starter aktif, dan 0 eBook diizinkan dibagikan. Fitur pratinjau tidak akan berguna untuk member sebelum admin mengizinkan judul tertentu.

## 6. Google Login

- Google Login dipakai saat launch: ya / tidak: 
- Domain produksi sudah dimasukkan ke Authorized JavaScript Origins: ya / belum: 
- Penanggung jawab Google Cloud Console: 

Catatan Muse: jangan menulis client secret di sini. Client ID publik boleh dicatat bila perlu, tetapi lebih aman tetap di environment server.

## 7. Lupa password

Pilih satu:

- [ ] Launch dengan bantuan admin via WhatsApp/leader seperti sekarang.
- [ ] Buat email/OTP lupa password mandiri sebelum launch.
- [ ] Launch bantuan admin dulu, email/OTP menyusul setelah go-live stabil.

Catatan keputusan: 

Rekomendasi Muse: launch dengan bantuan admin dulu bila target go-live dekat, karena alurnya sudah terverifikasi dan lebih aman untuk member yang kurang paham teknologi. Email/OTP mandiri dibuat sesudah domain, email pengirim, dan anti-abuse siap.

## 8. Nominal besar dan maker-checker

- **Status Sistem Saat Ini**: **Maker-checker dua orang berbeda sudah aktif** di sistem untuk penarikan dana (WD) minimal **Rp2.000.000** (dan batch Member Promosi >= Rp2.000.000).
- **Konfirmasi Operasional Sebelum Launch**:
  - [ ] Pastikan pemeriksa pertama dan penyetuju kedua dipegang oleh dua akun/orang berbeda (`ADMIN_MEMBER` / `DEVELOPER`) agar pemisahan tugas berjalan nyata.
  - Ambang tambahan atau catatan khusus (jika ada): 

Catatan: bila semua akun pemeriksa dipegang orang yang sama, kontrol dua tahap hanya menjadi formalitas administratif; pastikan pembagian tanggung jawab tim admin dicatat di Bagian 4.

## 9. Monitoring dan pantauan awal

- Uptime monitor `/api/health` memakai layanan: 
- Alert dikirim ke: WhatsApp / email / Telegram / lainnya: 
- Penanggung jawab pantauan hari pertama: 
- Penanggung jawab pantauan minggu pertama: 
- Jam operasional admin approve deposit/WD: 
- Target waktu approve deposit: 
- Target waktu approve WD: 

## 10. Jadwal go-live

- Tanggal go-live yang diinginkan: 
- Jam go-live: 
- Pengumuman pertama ke siapa: 
- Jumlah member awal yang diperkirakan: 
- Apakah go-live bertahap/terbatas dulu: ya / tidak: 
- Kriteria berhenti/freeze bila ada masalah: 

## 11. Keputusan lain

- Hal yang harus ada sebelum launch: 
- Hal yang boleh menyusul sesudah launch: 
- Risiko yang diterima Cak Holis: 
- Catatan khusus: 

## Setelah dokumen ini diisi

Berikan dokumen ini ke Muse. Muse akan memeriksa kelengkapan gerbang deploy, menyusun urutan eksekusi, dan meminta persetujuan sebelum tindakan produksi seperti deploy, membuat akun produksi, mengubah DNS, atau mengaktifkan pembayaran nyata.
