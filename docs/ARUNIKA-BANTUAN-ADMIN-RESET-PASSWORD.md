# Bantuan Admin dan Reset Password Arunika

Tanggal: 2026-12-29
Status: RANCANGAN DISETUJUI ARAHNYA OLEH CAK HOLIS, BELUM DIIMPLEMENTASIKAN.

## Masalah nyata

Member yang sudah logout dan lupa password tidak dapat masuk ke Help/chat di dalam aplikasi. Ia meminta bantuan lewat WhatsApp kepada admin atau leader/pengajaknya. Leader meneruskan permintaan ke admin bila perlu. Admin membantu membuat password sementara, member login, lalu member wajib mengganti password dengan password pilihannya sendiri.

## Referensi Becashvora/Bemoney

Project: `D:\project-code\www\bemoney`

Pola yang diadopsi:

- Tombol Reset PWD pada daftar member.
- Modal reset dengan mode auto-generate atau manual.
- Hasil password dapat disalin.
- Tombol kirim WhatsApp dan email dengan template siap kirim.
- Endpoint admin khusus dan audit log reset password.

Kelemahan pola lama yang wajib disempurnakan di Arunika:

- Password dibuat di browser memakai `Math.random`.
- Admin dapat menentukan password manual dan mengetahui password akhir member.
- Password sementara tidak kedaluwarsa.
- Member tidak dipaksa mengganti password setelah login.
- Sesi lama tidak dicabut.
- Tidak ada alasan, sumber permintaan, checklist verifikasi, atau rate limit khusus.
- Template WA/email tidak memberi batas waktu dan peringatan keamanan yang cukup.

## Rancangan Arunika

### Menu dan hak akses

- Di direktori member panel korporat, tambahkan aksi **Bantu Reset Password**.
- Hanya `ADMIN_MEMBER` dan `DEVELOPER` yang dapat men-generate password sementara.
- `COMPANY_MAIN`, marketing, keuangan, konsultan, dan leader/pengajak tidak men-generate password. Leader hanya membantu meneruskan permintaan dan verifikasi awal ke admin.
- Admin tidak dapat me-reset akun korporat lain. Developer hanya dapat membantu akun member/konsultan sesuai kebutuhan dan tidak me-reset dirinya sendiri lewat menu ini.
- Akun suspend tetap tidak dapat login hanya karena password direset.

### Verifikasi sebelum reset

Modal wajib memuat:

- Nama, username, kota, WA tersamar, pengajak/leader, status siklus.
- Sumber permintaan: WhatsApp admin, melalui leader, atau tatap muka.
- Checklist verifikasi identitas yang dicentang admin, misalnya nomor WA sama dengan data terdaftar, username/nama/kota cocok, dan riwayat deposit/referral cocok.
- Alasan reset wajib diisi.
- Peringatan dampak: password lama tidak berlaku, semua sesi lama dicabut, password sementara hanya tampil sekali dan kedaluwarsa.

### Generate password sementara

- Password dibuat server memakai generator kriptografis, bukan browser dan bukan pilihan manual admin.
- Format mudah dibaca/diketik dari WhatsApp, cukup kuat, dan tidak memakai karakter membingungkan.
- Hanya hash yang disimpan. Password asli hanya dikembalikan sekali pada respons generate untuk ditampilkan/disalin admin.
- Masa berlaku 24 jam. Generate ulang membatalkan password sementara sebelumnya.
- Rate limit per admin dan per member; percobaan berulang terlihat di audit log.
- Audit log mencatat admin, member, sumber permintaan, alasan, waktu, dan hasil, tanpa mencatat password.

### Login dan wajib ganti password

- Member login memakai username/email dan password sementara.
- Setelah login, member diarahkan ke halaman **Buat Password Baru** dan tidak dapat mengakses dashboard, dompet, WD, eBook, chat, atau profil lain sebelum mengganti password.
- Password baru wajib berbeda dari password sementara dan memenuhi kebijakan password Arunika.
- Setelah berhasil, status wajib ganti dibersihkan, sesi diperbarui aman, dan member masuk dashboard dengan toast Bahasa Indonesia yang informatif.
- Bila password sementara kedaluwarsa, member meminta bantuan lagi; admin men-generate yang baru.

### Pengiriman ke member

- Tombol **Kirim via WhatsApp** membuka template ke nomor WA terdaftar member.
- Template menyebut username, password sementara, batas berlaku 24 jam, kewajiban mengganti setelah login, dan peringatan jangan membagikan password kepada siapa pun termasuk yang mengaku admin.
- Tombol salin tersedia bila admin perlu mengirim lewat jalur yang sudah diverifikasi.
- Email hanya jalur tambahan bila alamat email member terverifikasi.

## Mode Bantuan dan unlock rekening terkait

- Impersonate ditampilkan sebagai **Mode Bantuan**, read-only secara bawaan, dengan banner, alasan/tiket, batas waktu, dan audit.
- Mode Bantuan untuk melihat yang dilihat member, memeriksa kendala, dan memandu setting akun. Bukan untuk WD, ubah rekening, ganti password, atau chat sebagai member.
- Unlock rekening memakai tiket khusus, checklist bukti, alasan wajib, audit, notifikasi, dan masa tunggu WD ke rekening baru untuk perlindungan. Member sendiri yang memasukkan rekening baru setelah lock dibuka.

## Verifikasi implementasi nanti

- Member logout dapat login dengan password sementara dan dipaksa ganti password.
- Password lama dan sesi lama tidak berlaku.
- Password sementara kedaluwarsa/generate ulang tidak dapat dipakai.
- Role selain Admin/Developer ditolak UI dan API.
- Admin tidak dapat reset akun korporat/suspend menjadi dapat login.
- Audit log lengkap tanpa password.
- Typecheck, test, build, dan visual 414/1440px lolos.
