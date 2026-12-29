# Perbaikan Temuan Audit Popularitas dan Konversi Arunika

Tanggal: 2026-12-29

Laporan audit: `docs/audit-popularitas-konversi-2026-12-29/LAPORAN.md`. Baca laporan itu dulu.

## Tujuan

Menutup temuan mayor dan minor audit popularitas/konversi tanpa membebani server, tanpa melacak pengunjung secara invasif, dan tanpa mengubah logika bisnis/keuangan Arunika.

## Batas aman

1. Jangan deploy, commit, atau push. Berhenti untuk Accept all Cak Holis.
2. Jangan mencetak password, token, secret, nomor rekening, atau WA penuh.
3. Jangan menyimpan IP mentah, user agent penuh, sidik jari browser, atau pelacakan pihak ketiga.
4. Jangan membuat testimoni, statistik, atau klaim penghasilan karangan.
5. Uji database memakai database terisolasi lalu bersihkan. Bila skema lokal perlu disinkronkan, lakukan dengan cara yang sudah dipakai project dan laporkan.
6. Pantau kuota; bila habis, berhenti dan laporkan agar Cak Holis mengganti akun.

## Perbaikan wajib

### 1. Robots dan sitemap

- Tambahkan `src/app/robots.ts`: izinkan halaman publik yang memang publik, termasuk `/`, `/ketentuan`, dan `/help`; larang `/dashboard`, `/corporate`, `/api`, `/preview`, dan rute privat/terproteksi lain yang relevan.
- Tambahkan `src/app/sitemap.ts` statis dan ringan untuk halaman publik saja.
- URL sitemap/robots memakai URL publik yang benar bila `NEXT_PUBLIC_APP_URL` tersedia; jangan mengarang domain produksi.
- Pastikan landing referral dan pratinjau eBook tidak menjadi halaman indeks massal yang membocorkan token atau data pribadi.

### 2. URL publik dan Open Graph

- Perbaiki `getPublicBaseUrl()` atau jalur metadata terkait agar gambar Open Graph/Twitter landing utama, landing referral, dan pratinjau eBook menjadi URL absolut yang aman.
- Prioritas: `NEXT_PUBLIC_APP_URL` yang valid. Bila belum diset, gunakan fallback aman dari header host dan protokol terpercaya sesuai pola Next.js yang ada, tanpa membuka celah host header injection untuk tautan sensitif.
- Dokumentasikan `NEXT_PUBLIC_APP_URL` sebagai wajib di checklist/README/status verifikasi produksi.
- Verifikasi metadata landing utama, landing referral, dan pratinjau eBook menghasilkan URL gambar absolut pada lingkungan uji.

### 3. Atribusi sumber pratinjau eBook

- Alur CTA pratinjau eBook harus membawa sumber saluran secara ringan dan aman sampai register.
- Register yang berasal dari pratinjau harus dapat dibedakan dari landing referral biasa tanpa menyimpan IP/UA.
- Tambahkan pengukuran agregat yang diperlukan, misalnya `registrationsCount` pada `EbookPreviewLink` dan/atau kolom sumber pada user bila itu desain paling ringan dan konsisten.
- Atribusi tidak boleh dapat dipalsukan untuk menaikkan hitungan secara bebas: validasi tautan pratinjau aktif, pembagi/referral cocok, dan satu register hanya dihitung sekali.
- Deposit/aktivasi dari register pratinjau harus dapat dihitung agregat dari data yang ada, tanpa query berat.
- Tampilkan statistik pratinjau yang relevan kepada member pembagi dan admin sesuai hak akses yang sudah ada, dengan bahasa user.

### 4. Ringkasan corong Panel Korporat

- Tambahkan ringkasan corong agregat ringan di Panel Korporat untuk role yang berwenang: pendaftar baru, pembaca starter non-aktif, pengajuan deposit, deposit disetujui/aktif, dan konversi pratinjau eBook bila data tersedia.
- Gunakan `count`/`groupBy`/agregasi database yang ringan; jangan menarik semua baris ke memori.
- Hormati pemisahan role: Perusahaan Utama tidak melihat kode unik, aktivasi, atau detail developer; data corong yang ditampilkan harus sesuai hak role.
- Bahasa UI Bahasa Indonesia informatif, tanpa enum mentah.

### 5. Counter landing referral bila ringan

- Nilai apakah counter kunjungan/CTA landing referral dapat ditambahkan secara agregat harian tanpa beban dan tanpa IP/UA.
- Bila risikonya lebih besar daripada manfaatnya untuk tahap ini, jangan paksakan; dokumentasikan sebagai pekerjaan berikutnya dan fokus pada register/deposit yang sudah terukur.
- Bila dikerjakan, cegah hitungan mudah dimanipulasi dan jangan memperlambat landing.

## Verifikasi wajib

- Typecheck, seluruh test, dan build lolos.
- Test baru untuk robots/sitemap, URL publik/Open Graph, atribusi pratinjau, dan ringkasan corong.
- Uji database terisolasi: register dari pratinjau tercatat sekali dan terbedakan dari landing referral; atribusi palsu/dicabut/kedaluwarsa ditolak atau tidak dihitung; deposit dari register pratinjau dapat dihitung agregat.
- Verifikasi role Panel Korporat tidak membocorkan data di luar haknya.
- Visual landing, pratinjau, dan Panel Korporat 414x896 serta 1440x900 tanpa overflow dan tanpa bahasa kode mentah.
- Laporkan file berubah, hasil test/build, bukti atribusi/corong, dan hal yang belum terverifikasi seperti scraping Open Graph domain publik serta data pengunjung nyata.
