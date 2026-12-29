# Audit Popularitas dan Konversi Arunika

Tanggal: 2026-12-29

## Tujuan

Menilai seberapa mudah Arunika ditemukan, dipercaya, dibagikan, dan mengubah pengunjung menjadi member aktif, dari landing referral, eBook starter, pratinjau eBook, materi marketing, register, deposit, sampai aktivasi. Fokus pada kejujuran klaim, kejelasan manfaat, hambatan, dan pengukuran yang ringan.

## Batas aman

1. Ini audit. Jangan mengubah kode aplikasi, pending changes, database utama, commit, push, atau deploy.
2. Gunakan database dan server terisolasi bila perlu uji alur/analitik, lalu bersihkan.
3. Jangan membuat testimoni, statistik, klaim penghasilan, atau data populer karangan.
4. Jangan mencetak password, token, secret, nomor rekening, atau WA penuh.
5. Bila menemukan masalah, jangan langsung memperbaiki; laporkan bukti, dampak konversi, prioritas, dan rekomendasi agar Cak Holis memilih.
6. Simpan laporan dan evidence di `docs/audit-popularitas-konversi-2026-12-29/` bila perlu, tanpa secret.

## Yang diaudit

### Ditemukan dan dibagikan

- Metadata landing utama dan landing referral: judul, deskripsi, Open Graph/Twitter, canonical, robots, sitemap bila ada, favicon/logo, dan tampilan saat dibagikan ke WhatsApp/media sosial.
- Kecepatan dan kejelasan kesan pertama mobile: siapa pengajak, manfaat utama, bukti produk/eBook starter, CTA utama, dan apakah pengunjung paham langkah berikutnya dalam beberapa detik.
- Materi marketing, deck, one-pager, template WhatsApp, caption, FAQ, dan jawaban keberatan: konsistensi klaim, kejujuran risiko/biaya, kemudahan dibagikan, dan CTA referral.
- Bagikan Pratinjau eBook: cover, batas halaman, watermark, CTA daftar referral, analitik dilihat/halaman terjauh/klik CTA, dan apakah alur sesudah klik benar-benar membawa referral sampai register/deposit.

### Konversi register sampai deposit

- Alur landing referral → register → login/Google → dashboard non-aktif → eBook starter → deposit → bukti transfer → menunggu approve → aktif.
- Titik berhenti yang mungkin: form terlalu panjang, WA/kota/password, ketentuan, nominal deposit/aktivasi/kode unik, tujuan transfer, bukti transfer, waktu approve, bahasa yang membingungkan, dan kepercayaan.
- Periksa pesan error/toast, bantuan WhatsApp/leader, FAQ Help, dan pengingat yang sudah ada atau belum ada.
- Nilai apakah member non-aktif mendapat alasan kuat untuk kembali: starter 30 hari, progres baca, checklist, estimasi jujur, dan CTA deposit kontekstual.

### Pengukuran ringan

- Periksa analitik yang sudah ada: statistik landing, ranking eBook, pratinjau eBook, aktivitas member, deposit/WD, dan panel korporat/keuangan.
- Tentukan metrik corong minimum yang ringan dan privasi-aman: kunjungan landing referral, klik CTA, register, login pertama, baca starter, mulai deposit, kirim bukti, approve, WD pertama, bagikan pratinjau, klik CTA pratinjau, register dari pratinjau, deposit dari pratinjau.
- Cari celah atribusi referral/pratinjau yang membuat perusahaan tidak tahu saluran mana yang menghasilkan member aktif.
- Rekomendasikan pengukuran tanpa membebani server dan tanpa menyimpan IP mentah/user agent penuh.

### Kepercayaan dan kepatuhan klaim

- Periksa klaim bonus, siklus, estimasi pertumbuhan, fee, syarat referral, dan risiko di landing, materi marketing, FAQ, ketentuan, dan dashboard.
- Pastikan tidak ada janji penghasilan, testimoni karangan, statistik palsu, atau bahasa yang menyesatkan.
- Nilai apakah biaya total dan syarat WD cukup jelas sebelum deposit.

## Laporan wajib

- Peta corong saat ini dan titik berhenti terbesar.
- Temuan kritis/mayor/minor dengan bukti halaman/alur/data, dampak konversi, dan rekomendasi.
- Rekomendasi perbaikan berurutan dari dampak terbesar dan usaha terkecil.
- Metrik minimum yang disarankan dan cara mengukurnya secara ringan.
- Hal yang belum terverifikasi, terutama data pengunjung nyata dan scraping Open Graph domain publik.
- Konfirmasi tidak ada kode aplikasi, pending changes, database utama, commit, push, atau deploy yang diubah.
