# Fase Bagikan Pratinjau eBook Arunika

Tanggal: 2026-12-29

## Tujuan

Member dapat membagikan pratinjau eBook yang menjadi haknya ke keluarga, teman, kolega, dan target penawaran tanpa penerima harus login. Penerima mendapat manfaat dulu, lalu diarahkan mendaftar melalui referral member. Ini soft promosi, bukan membagikan isi penuh tanpa kontrol.

## Cara kerja

1. Audit dulu katalog eBook, reader, hak akses, halaman WebP watermark, kelola eBook admin, landing referral, analitik, dan halaman terdampak.
2. Implementasikan fitur sampai tuntas dalam fase ini.
3. Jangan ubah kuota/hak eBook, nominal, FIFO, saldo, deposit, WD, atau keamanan yang sudah disetujui.
4. Server ringan, request minimal, mobile-first, Bahasa Indonesia informatif, target sentuh minimal 44px.
5. Jangan commit/push/deploy sebelum Cak Holis memilih.

## Batas pratinjau

- Hanya eBook yang benar-benar menjadi hak member dan diizinkan admin untuk dibagikan.
- Admin dapat mengaktifkan/menonaktifkan izin bagikan per eBook. Bawaan aman: eBook lama tidak otomatis boleh dibagikan sampai admin mengaktifkan, untuk menghormati hak distribusi.
- Pratinjau publik tanpa login berisi cover, judul, sinopsis, nama member pembagi, dan maksimal 15 halaman pertama atau 15% isi, pilih yang lebih kecil, minimal 1 halaman bila eBook mempunyai halaman.
- Halaman tetap WebP berwatermark korporat yang sudah ada, ditambah penanda jelas **Dibagikan oleh [nama member]** di UI. Jangan render ulang per tautan agar server ringan.
- Tidak ada PDF asli, tombol unduh, atau akses halaman di luar batas pratinjau. Endpoint halaman publik wajib menolak halaman melebihi batas, tautan kedaluwarsa, dicabut, eBook nonaktif, atau izin bagikan dimatikan.
- Halaman publik `noindex` dan tidak membocorkan path storage, ID internal yang tidak perlu, data pribadi member selain nama/username promosi dan CTA referral.

## Tautan member

- Member membuat tautan dari katalog/detail eBook yang berhak dan boleh dibagikan.
- Token tautan acak kuat; database hanya menyimpan hash token, bukan token mentah.
- Tautan berlaku 7 hari, dapat dicabut member, dan membuat tautan baru untuk eBook yang sama mencabut tautan aktif sebelumnya agar tidak menumpuk.
- Member melihat status tautan, sisa masa berlaku, tombol salin, bagikan WhatsApp, bagikan media sosial/native share bila tersedia, dan cabut tautan dengan konfirmasi.
- Bila eBook belum diizinkan admin, tampilkan penjelasan jujur tanpa tombol aktif.
- Rate limit pembuatan tautan dan akses publik untuk mencegah penyalahgunaan/beban server.

## Halaman publik dan CTA

- Route publik pratinjau yang mudah dibagikan, nyaman dibaca di HP dan desktop.
- Reader pratinjau sederhana: halaman sebelumnya/berikutnya, indikator halaman, Pas Halaman/Lebar Penuh bila dapat memakai pola reader yang ada tanpa berat.
- CTA jelas ke landing referral member, login, dan daftar. CTA daftar/landing harus membawa referral member pembagi.
- Jelaskan bahwa ini pratinjau terbatas dan isi lengkap tersedia setelah menjadi member sesuai hak tahap.
- Keadaan tautan kedaluwarsa/dicabut/tidak ditemukan informatif dan tetap memberi CTA umum tanpa membocorkan data.
- Metadata sharing Open Graph/Twitter memakai cover/judul/sinopsis pratinjau secara aman.

## Analitik ringan

- Catat agregat per tautan: dilihat, pembaca mencapai halaman terjauh, klik CTA landing/daftar, dan pendaftaran yang berasal dari CTA bila dapat dihubungkan ringan dengan referral/cookie yang sudah ada.
- Jangan simpan IP mentah, user agent penuh, atau data pribadi penerima. Hindari menulis database setiap geser halaman; gunakan agregat/endpoint ringan dan batasi frekuensi.
- Member melihat analitik tautannya sendiri. Admin/developer dapat melihat ringkasan eBook yang dibagikan bila ringan dan sesuai role.
- Jangan mengarang angka; semua dari kejadian nyata.

## Bukan ruang lingkup fase ini

- Membagikan isi eBook penuh.
- Menentukan hak distribusi judul tertentu; admin yang mengaktifkan izin per eBook.
- Mengirim WhatsApp nyata atau memposting media sosial.
- Upgrade major dependency.
- Deploy.

## Verifikasi

- Typecheck, seluruh test, dan build lolos; tambah test batas halaman, token hash, kedaluwarsa, cabut, izin admin, hak member, CTA referral, dan analitik.
- Uji nyata database terisolasi: member berhak membuat tautan, member tidak berhak ditolak, guest membaca pratinjau tanpa login, halaman di luar batas ditolak, tautan kedaluwarsa/dicabut ditolak, izin admin dimatikan langsung menutup akses, PDF asli tetap tertutup.
- Visual 414x896 dan 1440x900 untuk katalog/detail member, kelola izin admin, halaman publik, reader pratinjau, dan keadaan kedaluwarsa. Periksa overflow, target sentuh, bahasa kode, bottom nav/sidebar.
- Laporkan temuan audit, implementasi, file berubah, hasil test/build/visual, dan belum terverifikasi.
