# Periksa Selisih Kode Unik dan Bonus 20% Developer vs Panel Korporat

Tanggal: 2026-12-29
Laporan Cak Holis: di akun Developer jumlah kode unik dan bonus 20% berbeda dengan yang tertera di Panel Korporat.

## Tugas

Periksa akar selisih angka kode unik dan bagian 20% fee WD antara tampilan akun Developer dan Panel Korporat. Jelaskan angka mana yang benar, sumber datanya, dan apakah ini bug tampilan, beda definisi, beda periode, backfill, ledger lama, atau data uji.

## Batas aman

1. Ini pemeriksaan dan perbaikan bila bug jelas. Jangan deploy, commit, atau push.
2. Jangan mengubah saldo, ledger, atau data keuangan utama tanpa bukti dan persetujuan Cak Holis.
3. Jangan mencetak password, token, secret, nomor rekening penuh, atau WA penuh.
4. Gunakan pembacaan database lokal dan kode. Bila perlu simulasi, gunakan database terisolasi.
5. Bahasa user informatif, bukan bahasa kode.

## Yang wajib diperiksa

- Definisi angka di akun Developer: total pendapatan kode unik, saldo tersedia Saldo Pengembang, pending, sudah ditarik, dan rincian 20% fee WD.
- Definisi angka di Panel Korporat Developer: total kode unik, total 20% fee WD, Saldo Pengembang, periode/filter yang dipakai.
- Sumber query masing-masing: ledger, wallet, deposit approved, withdrawal approved, backfill, dan apakah transaksi rejected/pending ikut terhitung.
- Apakah kode unik deposit yang belum approved, ditolak, atau dari data simulasi ikut terhitung di salah satu sisi.
- Apakah bagian 20% fee WD dihitung dari fee WD member/konsultan/developer, termasuk WD Saldo Pengembang fee 0%, dan apakah pembulatan berbeda.
- Apakah backfill Saldo Pengembang menyebabkan angka saldo berbeda dari total pendapatan historis.
- Apakah Panel Korporat memakai cache, agregat lama, atau filter role yang menyembunyikan sebagian data.
- Rekonsiliasi angka: total historis, saldo tersedia, pending WD, sudah ditarik, dan selisih yang dapat dijelaskan.

## Hasil yang diharapkan

- Tabel perbandingan angka Developer vs Panel Korporat untuk kode unik dan 20% fee WD.
- Akar selisih dengan bukti file/query/data agregat tanpa secret.
- Bila bug tampilan/query jelas, perbaiki agar definisi dan label konsisten, tambah test regresi, typecheck/test/build, visual 414 dan 1440.
- Bila selisih karena definisi berbeda, perjelas label UI agar Cak Holis tidak mengira angkanya sama.
- Jangan mengubah data keuangan utama. Laporkan bila perlu koreksi data dan tunggu persetujuan Cak Holis.
