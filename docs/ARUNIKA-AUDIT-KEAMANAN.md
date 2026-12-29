# Audit Keamanan Arunika

Tanggal: 2026-12-29
Status: AUDIT SAJA. Jangan mengubah kode aplikasi, jangan commit, jangan push, jangan deploy.

## Tujuan

Memastikan Arunika aman sebelum deploy: autentikasi, otorisasi role, API, file, upload, sesi, impersonate, kontrol kritikal, secret, header, rate limit, dependency, dan kebocoran data antar-role.

## Batas aman

- Hanya lokal/database uji terisolasi. Jangan menyerang produksi atau layanan pihak ketiga.
- Jangan mencetak password, token, secret, cookie, nomor rekening penuh, atau data pribadi ke laporan. Sebut kategori dan lokasi saja.
- Jangan aktifkan freeze/suspend/maintenance global pada database utama lokal. Gunakan database uji terisolasi untuk skenario destruktif.
- File yang boleh dibuat hanya laporan, skrip audit, dan bukti aman di `docs/audit-keamanan-2026-12-29/`.
- Bila menemukan celah, jangan perbaiki dulu. Catat reproduksi aman, bukti status/respons tersamar, dampak, tingkat risiko, dan rekomendasi.

## Cakupan wajib

### 1. Secret dan konfigurasi

- `.gitignore`, file ter-track, riwayat commit terbaru, skrip seed/simulasi/test, dokumentasi, screenshot/evidence audit.
- Environment wajib dan fail-closed di production: secret sesi, database, Google OAuth, storage, rekening/QRIS perusahaan.
- Tidak ada fallback secret/default berbahaya, password test produksi, atau kredensial hardcoded.
- Pesan error/log tidak membocorkan stack, path, query, secret, atau data sensitif.

### 2. Autentikasi dan sesi

- Register/login/logout, password hashing, kebijakan password, konfirmasi, rate limit/brute force, enumerasi username/email/WA.
- Cookie sesi: httpOnly, secure di production, sameSite, expiry, rotasi/invalidasi setelah ganti password, suspend, role berubah, user dihapus.
- Google OAuth: audience, issuer, expiry, email_verified, akun baru wajib WA/kota/persetujuan, tidak bisa mengambil alih akun lama.
- Redirect `next` open redirect, CSRF pada mutasi, CORS, method tidak sah.
- Lupa password: pastikan tidak ada jalur palsu/lemah; catat kebutuhan email/OTP sebelum deploy.

### 3. Otorisasi dan isolasi role

Uji nyata UI/API untuk guest, MEMBER, CONSULTANT, ADMIN_MEMBER, COMPANY_MAIN, DEVELOPER, akun suspend, dan impersonate:

- Panel korporat, chat admin, kelola eBook, audit log, settings, kontrol kritikal, unlock rekening.
- Approve/reject deposit dan WD, impersonate, freeze/suspend, maintenance.
- Payload dashboard/korporat tidak membocorkan field di luar hak role, terutama kode unik, aktivasi, Saldo Pengembang, rekening penuh, bukti transfer, catatan internal.
- IDOR: member A tidak dapat membaca/mengubah deposit, WD, tiket, lampiran, eBook progress, profil, rekening, atau notifikasi member B dengan mengganti ID.
- Impersonate tidak dapat ganti password, ubah WA, lock/unlock rekening, WD, kirim chat sebagai member, atau memperpanjang sesi; semua teraudit.

### 4. API dan validasi input

- Semua route mutasi memeriksa auth, role, kepemilikan, status, nominal, dan batas nilai di server.
- SQL injection/Prisma raw query, XSS tersimpan/terpantul, HTML/script pada nama, kota, tiket, chat, sinopsis eBook, alasan reject/freeze.
- Mass assignment: user tidak dapat mengubah role, saldo, stage, queueSeq, status deposit/WD, isStarter, atau field admin lewat payload tambahan.
- Nominal negatif/nol/desimal/overflow, kelipatan, kode unik palsu, referral diri/sendiri suspend, klik dobel dan konkurensi.
- Rate limit login/register/deposit/WD/chat/upload/search; respons 429 berbahasa Indonesia dan tidak membocorkan data.

### 5. File dan upload

- Bukti transfer, lampiran chat, cover/PDF eBook: tipe, ukuran, ekstensi/MIME sniffing, nama file, path traversal, file yatim, kompresi WebP.
- Akses file hanya pemilik/role berwenang; URL tidak dapat ditebak/dibagikan untuk melewati auth.
- PDF asli eBook tidak dapat diakses member; halaman WebP dan cover menegakkan hak starter/kuota/tahap.
- Lampiran catatan internal tidak bocor ke member.
- Upload berbahaya ditolak tanpa menjalankan file; SVG/script/HTML tidak disajikan sebagai konten aktif.

### 6. Rekening dan data sensitif

- Lock rekening: masking di UI/API/log/audit, tidak dapat diubah user, unlock hanya role berwenang dengan alasan/audit.
- WA, email, kota, nama pemilik rekening hanya tampil ke role yang perlu.
- Snapshot tujuan WD tidak membocorkan nomor penuh ke role yang tidak berhak.

### 7. Header, browser, dan supply chain

- Security header: CSP, X-Content-Type-Options, frame-ancestors/X-Frame-Options, Referrer-Policy, Permissions-Policy, HSTS di production.
- Cookie, cache halaman/API sensitif, metadata, source map production.
- Dependency audit, versi rentan, script install, lockfile.
- Bundle client tidak mengandung secret/server-only code.

### 8. Audit log dan kontrol kritikal

- Aksi kritikal wajib alasan, konfirmasi dampak, anti klik dobel, status hanya berubah setelah server sukses.
- Audit log mencatat aktor, target, aksi, alasan, waktu, hasil; tidak mencatat secret/password/rekening penuh.
- Freeze/suspend/maintenance benar-benar memblokir jalur yang dijanjikan di API, bukan hanya UI.

### 9. Database dan ketahanan

- Indeks/unique constraint untuk username/email/WA, slot FIFO, deposit/WD idempoten, kode unik.
- Transaksi atomik alur uang, saldo tidak negatif, ledger tidak dobel.
- Backup/restore dan migrasi/backfill produksi dicatat sebagai gerbang deploy bila belum terbukti.
- Kode unik single-instance vs multi-instance dinilai risikonya.

## Laporan

Tulis `docs/audit-keamanan-2026-12-29/LAPORAN.md` berisi:

- ringkasan lolos/gagal per area;
- temuan kritis/mayor/minor dengan reproduksi aman, bukti tersamar, dampak, dan rekomendasi;
- daftar endpoint/role yang benar-benar diuji nyata vs hanya dibaca dari kode;
- hasil dependency audit dan header;
- bagian belum terverifikasi, terutama Google live dan production;
- rekomendasi perbaikan berurutan sebelum deploy;
- konfirmasi database uji dibersihkan, tidak ada kode aplikasi berubah, tidak commit/push/deploy, dan status server lokal.
