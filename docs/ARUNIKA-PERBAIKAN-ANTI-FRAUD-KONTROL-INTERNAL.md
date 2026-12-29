# Perbaikan Anti-Fraud dan Kontrol Internal Arunika

Tanggal: 2026-12-29
Acuan: `docs/audit-anti-fraud-kontrol-internal-2026-12-29/LAPORAN.md`
Perintah Cak Holis: kerjakan perbaikan temuan audit.

## Batas aman

1. Jangan deploy, commit, atau push.
2. Jangan mengubah aturan bonus, tahap, fee, atau saldo selain kontrol anti-fraud di bawah.
3. Jangan mencetak password, token, secret, nomor rekening penuh, atau WA penuh.
4. Uji database/server terisolasi lalu bersihkan. Skema lokal boleh di-push bila diperlukan.
5. Bahasa user harus informatif, bukan bahasa kode. Toast menjelaskan apa yang terjadi dan langkah berikutnya.
6. Pantau kuota; bila habis, berhenti dan laporkan agar Cak Holis mengganti akun.

## Keputusan implementasi Muse

### 1. Duplikat WA lintas akun diblokir

- Nomor WA dinormalisasi ke format `628...` sebelum dicek.
- Register manual dan penyelesaian register Google menolak WA yang sudah dipakai akun lain, dengan pesan Bahasa Indonesia bahwa nomor sudah terdaftar dan hubungi admin bila merasa ini nomor sendiri.
- Ubah WA di profil juga menolak WA milik akun lain.
- Jangan membocorkan username/email pemilik nomor lama.
- Bila data lama mempunyai duplikat, migrasi tidak boleh gagal atau menghapus data. Tambahkan deteksi/badge admin untuk duplikat lama; penegakan unik database hanya bila aman tanpa merusak data lama.

### 2. Duplikat rekening lintas akun diblokir

- Kunci rekening menolak kombinasi bank/e-wallet dan nomor rekening yang sama bila sudah terkunci di akun lain.
- Normalisasi nomor rekening hanya angka dan nama bank yang konsisten agar variasi spasi/tanda hubung tidak lolos.
- Pesan user: rekening sudah terdaftar di akun lain, gunakan rekening atas nama sendiri atau hubungi admin untuk verifikasi keluarga/rekening bersama.
- Jangan membocorkan pemilik akun lain.
- Data lama duplikat ditandai untuk admin, tidak dihapus otomatis.

### 3. Hash bukti transfer

- Simpan hash SHA-256 bukti transfer pada deposit, dari byte file asli yang diunggah agar file identik terdeteksi walaupun nama file berbeda.
- Deposit baru ditolak bila hash sama pernah dipakai pada deposit `PENDING` atau `APPROVED`, termasuk lintas akun.
- Bila deposit sebelumnya `REJECTED`, unggahan ulang oleh pemilik yang sama boleh untuk koreksi admin; lintas akun tetap ditolak atau diberi peringatan keras sesuai keamanan. Pilih yang lebih aman dan jelaskan di laporan.
- Pesan user tidak membocorkan akun/deposit lain.
- Antrean admin menampilkan badge peringatan bila ada duplikat lama/hash sama.
- Hash tidak ditampilkan penuh ke member; admin cukup badge/status.

### 4. Maker-checker WD nominal besar

- Ambang awal: WD gross **Rp2.000.000 atau lebih** wajib dua persetujuan dari dua orang berbeda berrole `ADMIN_MEMBER`/`DEVELOPER`.
- Persetujuan pertama hanya mencatat pemeriksa pertama, waktu, dan catatan bila ada; saldo/status WD belum berubah dan belum boleh ditransfer.
- Persetujuan kedua harus orang berbeda dari pemeriksa pertama dan bukan pemilik WD; barulah WD disetujui, fee/saldo/ledger diproses atomik seperti sekarang.
- Pemeriksa pertama tidak dapat menjadi penyetuju kedua. Pemilik WD tetap tidak dapat menyetujui WD sendiri.
- Penolakan tetap dapat dilakukan satu pemeriksa berwenang dengan alasan wajib dan refund utuh.
- UI antrean WD dan Panel Keuangan menampilkan badge **Butuh persetujuan kedua**, siapa pemeriksa pertama, dan tombol yang jelas: **Periksa & Tandai** untuk langkah pertama, **Setujui Final** untuk langkah kedua.
- Audit log mencatat kedua langkah tanpa data sensitif.
- WD di bawah ambang tetap satu persetujuan seperti sekarang.
- Jangan memberi `COMPANY_MAIN` kewenangan approve baru pada fase ini.

### 5. Cookie Mode Bantuan Secure

- Cookie `IMPERSONATE_START` dan `IMPERSONATE_STOP` memakai `secure` di production, `httpOnly`, `sameSite=lax`, path dan masa berlaku yang aman.
- Uji header cookie pada server production lokal terisolasi.

### 6. Sinyal risiko ringan admin

Tambahkan badge ringan dan agregat pada antrean deposit/WD bila data tersedia tanpa query berat:

- Duplikat WA lama.
- Duplikat rekening lama.
- Bukti transfer pernah dipakai.
- WD nominal besar / butuh persetujuan kedua.
- Akun baru atau WD pertama nominal besar bila mudah dihitung ringan.

Jangan menampilkan nomor WA/rekening penuh dan jangan membuat pelacakan invasif.

### 7. Pengajak belum aktif

Jangan memblokir referral pengajak belum aktif pada fase ini karena dapat merusak promosi sebelum aktivasi. Pastikan bonus tetap hanya cair sesuai syarat siklus yang berlaku dan laporkan sebagai keputusan produk yang dipertahankan.

## Verifikasi wajib

- Typecheck, seluruh test, dan build lolos.
- Test baru untuk duplikat WA register/Google/profil, duplikat rekening, hash bukti identik lintas akun, maker-checker dua orang, cookie Secure production, dan badge risiko.
- Uji database/server terisolasi: multi-akun WA sama ditolak, rekening sama ditolak, bukti identik lintas akun ditolak, WD besar persetujuan pertama belum mengubah saldo, orang sama tidak bisa final, orang kedua bisa final, WD kecil tetap satu persetujuan, cookie Mode Bantuan Secure.
- Visual antrean deposit/WD dan Panel Keuangan 414x896 serta 1440x900, tanpa overflow dan tanpa bahasa kode mentah.
- Laporkan file berubah, hasil test/build, bukti terisolasi, visual, dan yang belum terverifikasi.
- Jangan commit, push, atau deploy.
