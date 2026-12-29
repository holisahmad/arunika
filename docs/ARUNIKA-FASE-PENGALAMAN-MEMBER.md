# Fase Pengalaman Member Arunika

Tanggal: 2026-12-29

## Tujuan

Member merasa mudah, tertarik, nyaman, informatif, dan ingin berlama-lama. Setiap halaman menjawab tiga hal: saya sedang di mana, apa yang sudah terjadi, dan langkah berikutnya apa.

## Cara kerja

1. Audit dulu perjalanan member dan halaman terdampak, catat temuan nyata.
2. Perbaiki temuan dalam fase ini sampai tuntas.
3. Jangan ubah nominal/logika FIFO, saldo, deposit, WD, hak eBook, role, atau keamanan yang sudah terverifikasi.
4. Server ringan, request minimal, mobile-first, Bahasa Indonesia informatif, target sentuh minimal 44px.
5. Jangan commit/push/deploy sebelum Cak Holis memilih.

## Ruang lingkup audit dan perbaikan

- Pandangan pertama: landing umum dan landing referral, kejelasan manfaat, eBook starter, CTA daftar/login, kepercayaan, kecepatan muat.
- Daftar dan login: kemudahan, validasi Bahasa Indonesia, referral, Google, lupa password diarahkan ke bantuan admin/leader, status akun suspend/belum aktif.
- Beranda member: sapaan, status siklus, progres slot yang mudah dipahami, saldo, checklist onboarding kontekstual, langkah berikutnya, aktivitas terakhir, lanjut baca eBook, bantuan mudah ditemukan.
- Checklist onboarding hanya menampilkan langkah relevan: lengkapi profil/kota/WA, kunci rekening, baca eBook starter, bayar siklus, bagikan landing referral, undang referral pertama. Selesai tidak mengganggu.
- Deposit: instruksi jelas, nominal/kode unik, tujuan resmi, bukti transfer, status menunggu/disetujui/ditolak dan langkah berikutnya.
- Dompet/WD: sumber saldo, syarat, fee, bersih, rekening tujuan tersamar, masa tunggu rekening baru, status dan alasan tolak.
- Jaringan: progres tahap, slot terisi/kosong, referral langsung, syarat naik tahap, landing promosi dan tombol bagikan/salin.
- eBook: katalog, starter, terkunci, kuota, lanjut baca/progres, log baca terakhir, reader nyaman, CTA aktivasi.
- Help/chat: kategori, status tiket, balasan, lampiran, waktu menunggu, bantuan WA/admin/leader bila relevan.
- Profil dan keamanan: data, kota/WA, rekening terkunci, ganti password, logout mudah dan aman.
- Riwayat apa pun yang paling baru di atas: deposit, WD, bonus/ledger, aktivitas, chat, notifikasi, log baca eBook, perkembangan siklus.
- Navigasi mobile/desktop, keadaan kosong, loading, gagal muat/retry, toast, aksesibilitas, tidak ada bahasa kode/enum.
- Kecepatan: hindari request/polling/payload baru yang berat; gunakan data yang sudah ada bila cukup.

## Bukan ruang lingkup fase ini

- Materi presentasi marketing perusahaan.
- Panel keuangan perusahaan.
- Bagikan pratinjau eBook ke luar sistem.
- Upgrade major dependency.
- Deploy.

## Verifikasi

- Typecheck, seluruh test, dan build lolos; tambah test bila logika urutan/checklist/langkah berikutnya berubah.
- Uji nyata lokal alur member baru, belum aktif, aktif Tahap 1, dan member dengan riwayat.
- Visual 414x896 dan 1440x900 untuk landing, login/register, beranda, deposit, dompet, jaringan, eBook, Help, profil. Periksa overflow, bottom nav, target sentuh, bahasa kode, dan keadaan kosong.
- Laporkan temuan audit, perbaikan, file berubah, hasil test/build/visual, dan belum terverifikasi.
