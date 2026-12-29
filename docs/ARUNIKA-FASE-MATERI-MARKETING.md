# Fase Materi Marketing Arunika

Tanggal: 2026-12-29

## Tujuan

Tim marketing perusahaan dan member mempunyai materi jelas, utuh, jujur, dan siap dipakai untuk presentasi, menawarkan sistem, mengirim WhatsApp/media sosial, dan promosi offline.

## Cara kerja

1. Audit dulu panel korporat, landing referral, katalog eBook, Help/FAQ, dan halaman terdampak.
2. Implementasikan perbaikan/fitur materi marketing dalam fase ini sampai tuntas.
3. Jangan ubah nominal/logika FIFO, saldo, deposit, WD, hak eBook, role bisnis, atau keamanan.
4. Server ringan, request minimal, mobile-first, Bahasa Indonesia informatif, target sentuh minimal 44px.
5. Klaim harus jujur: potensi/estimasi bukan janji penghasilan, hasil bergantung pertumbuhan jaringan dan syarat sistem.
6. Jangan commit/push/deploy sebelum Cak Holis memilih.

## Ruang lingkup

- Halaman atau tab **Materi Presentasi** yang mudah ditemukan tim perusahaan. Audit struktur panel korporat dan pilih tempat paling alami tanpa merusak navigasi.
- Akses materi perusahaan untuk `COMPANY_MAIN`, `ADMIN_MEMBER`, dan `DEVELOPER`. Konsultan/member hanya melihat aset promosi pribadi yang memang miliknya bila halaman yang sama dipakai; jangan bocorkan data perusahaan.
- Materi utuh dalam urutan presentasi:
  1. Apa itu Arunika dan masalah/manfaatnya.
  2. Cara kerja komunitas 3 tahap dan antrean FIFO 5 member dengan bahasa sederhana.
  3. Biaya aktivasi, komponen biaya, bonus referral, fee WD, dan syarat penting secara transparan.
  4. eBook starter dan kuota eBook tiap tahap.
  5. Keamanan: rekening terkunci, watermark eBook, bantuan admin, audit.
  6. Cara mulai: daftar lewat referral, deposit, aktivasi, baca eBook, bagikan landing.
  7. FAQ dan jawaban keberatan yang jujur, termasuk risiko/tidak ada jaminan hasil.
- Mode presentasi layar penuh atau tampilan slide sederhana yang dapat digeser/diklik, nyaman di HP dan desktop, tanpa library berat bila tidak perlu.
- One-pager ringkas siap cetak/simpan PDF lewat print browser, dengan identitas Arunika dan CTA.
- Template siap salin/kirim:
  - WhatsApp perkenalan singkat.
  - WhatsApp tindak lanjut.
  - Caption media sosial.
  - Naskah presentasi offline 1 menit dan 5 menit.
  - Jawaban keberatan umum.
- Aset referral pribadi untuk member/konsultan bila relevan: link landing, tombol salin, bagikan WhatsApp/media sosial, teks promosi dengan username/link member otomatis.
- Katalog eBook unggulan/starter memakai data nyata yang sudah ada; jangan mengarang judul, jumlah pembaca, atau testimoni.
- Statistik hanya dari data nyata yang sudah tersedia dan aman ditampilkan; bila tidak ada, jangan tampilkan angka contoh.
- Keadaan kosong, loading, gagal muat/retry, toast salin/bagikan informatif.
- Navigasi, aksesibilitas, tidak ada bahasa kode/enum, tidak overflow mobile/desktop.

## Bukan ruang lingkup fase ini

- Panel keuangan perusahaan.
- Bagikan pratinjau eBook ke luar sistem.
- Upgrade major dependency.
- Deploy.
- Mengirim pesan WhatsApp nyata atau memposting media sosial.

## Verifikasi

- Typecheck, seluruh test, dan build lolos; tambah test untuk akses role, template referral, dan klaim/isi penting bila logika baru dibuat.
- Uji nyata lokal role perusahaan, admin, developer, konsultan/member, dan guest ditolak dari materi perusahaan.
- Visual 414x896 dan 1440x900 untuk materi presentasi, mode presentasi, one-pager/print, template, dan aset referral. Periksa overflow, target sentuh, bahasa kode, dan bottom nav/sidebar.
- Laporkan temuan audit, implementasi, file berubah, hasil test/build/visual, dan belum terverifikasi.
