# Fase 6 Arunika — Help/Chat Member + Ruang Chat Admin

Kerjakan tuntas hanya fase ini, lalu berhenti untuk review/Accept all. Jangan deploy, jangan sentuh produksi. Pertahankan ruang chat admin lengkap yang sudah disetujui Cak Holis: inbox, status masuk/ditangani/menunggu/selesai/ditutup, prioritas, assignee, catatan internal, template, shortcut, konteks member. DB hanya lokal bila migrasi backward-compatible benar-benar perlu. Jangan tampilkan password, token, secret, nomor rekening penuh, atau isi catatan internal ke member.

## Sudut audit
Member belum aktif/aktif, tiket baru/ditangani/menunggu member/menunggu internal/selesai/ditutup/dibuka kembali, lampiran gambar member dan admin, admin/developer, impersonate, banyak tiket, pesan panjang, klik dobel, koneksi gagal, tab tersembunyi. Komponen/API: /help, /corporate/chat, chat sheet dashboard, API chat/tickets/image, corporate chat context, notifikasi, ticket-helpers. Terdampak: profil perubahan data/BANK_LOCK, deposit/WD, overview notifikasi, panel korporat.

## Wajib dibereskan
1. Satu workflow tiket yang sama di Help, dashboard, dan ruang admin: kategori termasuk BANK_LOCK dan perubahan data, subjek, status Bahasa Indonesia, prioritas, assignee, alasan pending/penolakan, ringkasan penyelesaian, buka kembali, dan tiket baru selalu dapat dibuat. Pesan lama tanpa tiket tidak menjadi jalur chat kedua yang yatim; migrasi/kompatibilitasnya dijelaskan dan tidak menghilangkan riwayat.
2. Otorisasi server ketat: member hanya tiket dan lampirannya sendiri, tetapi dapat membuka lampiran yang dikirim admin pada tiketnya; admin/developer dapat menangani sesuai role; catatan internal tidak pernah bocor ke member lewat API, notifikasi, preview, atau lampiran; impersonate tidak mengirim pesan/mengubah status sebagai member dan tidak mengotori unread. Payload member tidak memuat field internal.
3. Kirim pesan andal: validasi teks/lampiran sama di JSON dan multipart, maksimal gambar/ukuran/jumlah jelas, magic bytes dan kompresi WebP, file tidak yatim bila tiket ditolak/selesai/DB gagal, nama file tidak membocorkan userId, anti dobel/idempotensi, rate limit spam yang wajar, draft per tiket tidak hilang saat pindah tiket/gagal kirim, error dekat composer.
4. Inbox dan percakapan ringan: pagination/cursor benar untuk tiket dan pesan lama, urutan terbaru tidak terpotong 100/250 pesan pertama, unread member/admin akurat, mark-read tidak balapan dengan pesan baru, refresh hanya saat halaman terlihat dan berhenti/berkurang saat tersembunyi, pencarian/filter kategori/prioritas/assignee/status konsisten, umur menunggu dan SLA tidak mengarang janji.
5. Ruang admin fokus kerja: desktop inbox-percakapan-konteks, mobile inbox ke chat penuh ke konteks sheet, konteks member tersamar dan relevan, template tidak terkirim tanpa edit/konfirmasi, shortcut tidak bentrok saat mengetik, status/prioritas/kategori/assignee berubah teraudit, pending/penolakan wajib alasan, selesai wajib ringkasan yang terlihat member, buka kembali jelas.
6. Help member jujur dan membantu: FAQ pencarian informasi sistem, tidak ada badge Online palsu, jam layanan hanya bila datanya ada, kategori dan contoh isi mengarahkan bukti yang dibutuhkan tanpa meminta password/OTP/rekening penuh, lampiran pratinjau/hapus, status dan langkah berikutnya jelas, notifikasi balasan admin akurat.
7. Aksesibilitas dan visual: target 44px, label/aria, fokus keyboard, kontras status, Bahasa Indonesia natural, identitas merah Arunika, server ringan request minimal.

## Test dan laporan
Tambahkan unit test transisi status member/admin, catatan internal, unread, preview, otorisasi lampiran/logika murni, pagination/cursor, dan validasi pesan bila pola test memungkinkan. Jalankan typecheck, test, build. Coba visual lokal 414px dan 1440px Help serta ruang chat admin bila data lokal memungkinkan; laporkan jujur bila tidak.

Laporan akhir: temuan audit, file berubah, migrasi lokal bila ada, hasil verifikasi, yang belum terverifikasi, risiko tersisa.
