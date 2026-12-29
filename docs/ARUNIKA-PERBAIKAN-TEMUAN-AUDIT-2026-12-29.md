# Perbaikan Temuan Audit Visual + Alur Arunika

Tanggal: 2026-12-29
Sumber: `docs/audit-visual-alur-2026-12-29/LAPORAN.md` dan pemeriksaan sampel screenshot oleh Muse.

## Tujuan

Perbaiki seluruh temuan mayor/minor audit dan buktikan ulang secara visual. Jangan deploy. Jangan commit/push sebelum Cak Holis Accept all dan memerintahkan commit/push.

## Temuan yang wajib diperbaiki

1. **Tepi kanan Dompet mobile 414px tampak terpotong**
   - Bukti: `member-wallet-414.png` dan `developer-wallet-414.png`; kartu saldo, teks minimum WD, total ditarik, nominal/fee WD, dan teks riwayat terpotong di tepi kanan.
   - Cari akar masalahnya: lebar container, padding, grid/flex min-width, tabel/ledger, scrollbar, atau metode screenshot full-page. Jangan hanya menyembunyikan overflow bila konten tetap tidak terbaca.
   - Buktikan dengan screenshot viewport nyata 414x896 (bukan hanya full-page stitching) untuk Member dan Developer: seluruh kartu, nominal, fee, dan teks terbaca dengan margin kanan yang benar; tidak ada horizontal scroll.
   - Periksa halaman dashboard lain pada 414px untuk pola container yang sama dan perbaiki halaman terdampak.

2. **Tab inbox Ruang Chat Admin desktop terpotong**
   - `/corporate/chat` 1440x900: tab `Menunggu`, `Selesai/Ditutup`, dan `Semua` harus terbaca/terjangkau tanpa terpotong. Gunakan wrap/grid/compact pill yang tetap rapi di 414px dan 1440px.

3. **`/help` publik memicu 401**
   - Pengunjung guest tidak boleh memicu `401 GET /api/member/dashboard`. Gunakan status sesi server/endpoint sesi ringan yang hemat request. Member login tetap melihat tiket dan fungsi Help seperti sebelumnya.
   - Buktikan network guest bersih dari 401 tersebut.

4. **Target sentuh sekunder di bawah 44px**
   - Naikkan area sentuh tombol ikon/aksi utama yang ditemukan audit: Cari, Notifikasi, Chat Admin, Keluar, MiniPager, tutup toast motivasi, dan kontrol sejenis. Titik slider boleh visual kecil tetapi area kliknya harus cukup.
   - Jangan membuat topbar/sidebar sesak atau merusak layout 414/1440px.

5. **Sapaan `Halo ,`**
   - Perbaiki menjadi `Halo, {nama}` dan periksa sapaan sejenis.

6. **Fallback sidebar korporat `Member`**
   - Kartu profil sidebar `/corporate` dan `/corporate/chat` harus menampilkan nama/username yang benar, atau label role Bahasa Indonesia bila nama tidak tersedia. Tidak boleh menampilkan `Member` untuk Perusahaan/Admin/Developer.

7. **Validasi register `Required`**
   - Semua pesan validasi API register yang dapat tampil ke user harus Bahasa Indonesia informatif, termasuk field persetujuan ketentuan yang hilang/false.

8. **Reader eBook `Lebar Penuh`**
   - Verifikasi tombol/mode Pas Halaman dan Lebar Penuh benar-benar ada, dapat diklik, dan bekerja pada 414px dan 1440px. Bila label/aksesibilitasnya tidak jelas, perbaiki. Buktikan halaman utuh, scroll Lebar Penuh, zoom, dan ganti halaman tidak terpotong.

## Batas

- Jangan mengubah logika bisnis, nominal, RBAC, saldo, FIFO, atau aturan WD.
- Server ringan dan request minimal: jangan menambah polling/request baru yang tidak perlu.
- Bahasa user Bahasa Indonesia; jangan tampilkan enum/kode mentah.
- Jangan aktifkan freeze/suspend/maintenance global.
- Jangan commit/push/deploy. Tunggu Accept all Cak Holis.

## Verifikasi wajib

- Typecheck lolos.
- Seluruh test lolos; tambah/ubah test regresi untuk validasi register dan helper yang relevan bila masuk akal.
- Build lolos.
- Screenshot sesudah perbaikan disimpan di `docs/audit-visual-alur-2026-12-29/screenshots-after/`:
  - Member Dompet 414 dan Developer Dompet 414 (viewport nyata, bukan hanya full-page)
  - Ruang Chat Admin 1440 dan 414
  - Help guest 414/1440 beserta bukti network tidak ada 401 dashboard
  - Dashboard Member 414 untuk sapaan
  - Sidebar korporat Admin/Perusahaan/Developer 1440
  - Reader eBook 414/1440 mode Pas Halaman dan Lebar Penuh
- Laporkan file berubah, akar masalah tepi kanan Dompet, hasil test/build, screenshot bukti, dan bagian yang masih belum terverifikasi.
