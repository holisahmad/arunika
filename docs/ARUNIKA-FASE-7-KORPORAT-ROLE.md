# Fase 7 Arunika — Panel Korporat + Semua Role

Kerjakan tuntas hanya fase ini, lalu berhenti untuk review/Accept all. Jangan deploy, jangan sentuh produksi. DB hanya lokal bila migrasi backward-compatible benar-benar perlu. Jangan tampilkan password, token, secret, nomor rekening penuh, atau data developer ke role yang tidak berhak.

## Aturan role yang wajib dipertahankan
- COMPANY_MAIN: dashboard eksekutif, total member, pemasukan perusahaan hanya komponen Rp500.000, permintaan/terbayar/sisa bersih WD, sebaran kota; tidak melihat dana kode unik, aktivasi, atau detail persen developer.
- ADMIN_MEMBER: visibilitas perusahaan plus approve/reject deposit dan WD, live chat, impersonate beraudit, freeze WD/modul, maintenance, pengaturan terbatas, unlock rekening dengan verifikasi ketat.
- CONSULTANT: member plus dana aktivasi Rp50.000 per registrasi/reaktivasi, riwayat aktivasi, WD minimum Rp50.000.
- DEVELOPER: member plus super admin, semua riwayat pemasukan, suspend semua/per user, audit log penuh, pengaturan sistem dinamis.
- MEMBER: tidak masuk panel korporat.

## Sudut audit
Semua role di /corporate, /corporate/ebooks, /corporate/chat, overview, members, controls, review deposit/WD, company-payment, settings, audit log, impersonate, freeze/suspend/unlock, konsultan. Terdampak dashboard, deposit/WD, profil lock, Help, notifikasi, landing/register saat freeze/maintenance.

## Wajib dibereskan
1. Payload per role benar-benar terpisah di server: company tidak menerima activationFee, uniqueCode, developer fee/share, settings mentah, rekening perusahaan penuh, atau audit log; admin tidak menerima rincian developer yang bukan haknya; konsultan hanya data aktivasi/saldonya; developer melihat lengkap. Angka eksekutif definisinya jujur: total member, sebaran tahap/siklus, pemasukan, WD pending/approved gross/net/fee, sisa bersih tidak negatif palsu, kota.
2. Review deposit/WD admin fokus dan aman: antrean pending terurut, pencarian/filter/pagination, bukti deposit, nominal/kode unik/metode/siklus, snapshot WD tersamar, approve/reject sekali saja anti race, reject wajib alasan, konfirmasi aksi uang, hasil langsung tercermin ke member/notifikasi/ledger. Admin tidak approve transaksi sendiri/impersonate tanpa aturan jelas.
3. Kontrol admin/developer dibatasi: freeze modul/register/deposit/WD/maintenance dan pengaturan persen/nama tervalidasi nilai dan role, dampaknya benar di halaman terkait, perubahan teraudit dengan nilai lama/baru aman. Suspend/freeze WD per user dan suspend semua tidak mengenai developer/company/admin secara tidak sengaja, tidak suspend diri sendiri, konfirmasi dan alasan untuk aksi besar.
4. Impersonate aman: hanya target member/konsultan yang layak, tidak impersonate developer/company/admin/diri sendiri/berlapis, alasan wajib, batas waktu, banner dan stop selalu terlihat, aksi sensitif tetap ditolak, audit start/stop, sesi admin kembali benar. Unlock rekening UI tersedia untuk admin/developer dengan tiket/konteks BANK_LOCK, catatan verifikasi bukti, konfirmasi, audit, dan member diberi tahu; tidak unlock diam-diam tanpa rekening terkunci.
5. Daftar member dapat dipakai saat data besar: pencarian username/nama/kota/WA tersamar seperlunya, filter status/tahap/freeze/suspend, pagination/cursor, urutan, detail ringkas tanpa rekening penuh, aksi kontekstual sesuai role. Konsultan melihat riwayat aktivasi dan saldo tanpa data perusahaan.
6. Panel korporat mobile/desktop: navigasi anchor/section jelas, tabel menjadi kartu mobile, target 44px, loading/error/retry, refresh ringan, tidak polling berat, Bahasa Indonesia natural, identitas merah Arunika, server ringan request minimal.

## Test dan laporan
Tambahkan unit test payload per role, validasi settings, target impersonate/suspend, definisi angka overview, dan logika review/unlock murni bila pola test memungkinkan. Jalankan typecheck, test, build. Coba visual lokal 414px dan 1440px panel korporat per role bila data lokal memungkinkan; laporkan jujur bila tidak.

Laporan akhir: temuan audit, file berubah, migrasi lokal bila ada, hasil verifikasi, yang belum terverifikasi, risiko tersisa.
