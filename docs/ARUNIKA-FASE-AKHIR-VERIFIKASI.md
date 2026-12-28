# Fase Akhir Arunika — Verifikasi Lintas Halaman

Fase 1-7 sudah di-Accept all. Kerjakan verifikasi akhir ini sampai tuntas, perbaiki temuan nyata yang masih tersisa, lalu berhenti untuk review/Accept all. Jangan deploy, jangan sentuh produksi, jangan ubah aturan bisnis/FIFO/nominal. DB hanya lokal. Jangan tampilkan secret, password, token, atau nomor rekening penuh.

## Cakupan verifikasi
Publik landing/referral/ketentuan, login/register/Google/lupa password, dashboard member, jaringan, deposit, dompet/WD, profil/keamanan/lock rekening, katalog/reader/kelola eBook, Help/chat member, ruang chat admin, panel korporat, dan semua role COMPANY_MAIN, ADMIN_MEMBER, CONSULTANT, DEVELOPER, MEMBER.

## Wajib diperiksa dan diperbaiki bila terbukti
1. Alur ujung ke ujung yang saling terdampak: register/referral -> deposit -> approve admin -> siklus/jaringan -> bonus/reward -> WD -> approve/reject -> ledger/notifikasi; starter eBook -> aktivasi -> kuota fase -> reset; tiket Help -> ruang admin -> balasan/unread; lock rekening -> BANK_LOCK -> unlock admin; freeze/suspend/maintenance -> dampak halaman terkait; impersonate -> batas aksi sensitif -> stop.
2. Konsistensi angka dan status di semua halaman: saldo, tahap/siklus, antrean FIFO, deposit/WD, fee 10%, pembagian perusahaan/developer, aktivasi konsultan, statistik landing/korporat, ranking eBook. Perbaiki sisa inkonsistensi termasuk konsistensi jumlah persen WD perusahaan + developer = 100 bila mengubah pengaturan.
3. Keamanan dan privasi: payload per role, field sensitif, bukti deposit, lampiran chat, PDF asli, impersonate, sesi suspend/role berubah, rate limit, anti dobel/race pada aksi uang dan review.
4. UI/UX dan aksesibilitas: visual browser lokal langsung 414px dan 1440px untuk halaman utama tiap area, tidak overflow/tumpang tindih, target sentuh 44px, fokus keyboard, label/aria, loading/error/retry, Bahasa Indonesia natural, identitas merah Arunika, server ringan request minimal. Bila visual langsung tidak bisa, laporkan jujur halaman mana dan alasannya, jangan mengklaim terverifikasi.
5. Dokumentasi status project diperbarui seperlunya agar sesuai hasil Fase 1-7, tanpa mengklaim production-ready berlebihan. Catat pekerjaan yang memang menunggu keputusan/layanan eksternal: Google live token asli, email/OTP lupa password, reservasi kode unik multi-instance, starter 0 bila admin menonaktifkan semua.

## Test dan laporan
Tambahkan unit test untuk temuan akhir yang diperbaiki. Jalankan typecheck, seluruh test, dan build. Laporan akhir: temuan audit lintas halaman, perbaikan, file berubah, migrasi lokal bila ada, hasil verifikasi termasuk visual 414/1440px per halaman, yang belum terverifikasi, risiko tersisa, dan kesiapan sebelum deploy.
