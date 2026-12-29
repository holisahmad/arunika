# Audit E2E Tahap 2–3, Auto-Reset, dan Race FIFO Arunika

Tanggal: 2026-12-29

## Tujuan

Membuktikan alur uang dan matriks yang belum terbukti E2E HTTP penuh: Tahap 2 menuju Tahap 3, Tahap 3 selesai dan auto-reset, syarat referral, saldo/ledger, hak eBook sesudah reset, serta race dua deposit memperebutkan slot FIFO terakhir.

## Batas aman

1. Ini audit. Jangan mengubah kode aplikasi, pending changes upgrade, database utama, commit, push, atau deploy.
2. Gunakan database dan server terisolasi, lalu hapus database uji dan hentikan server sesudah audit.
3. Jangan mencetak password, token, secret, nomor rekening, atau WA penuh.
4. Bila menemukan bug, jangan langsung memperbaiki; laporkan bukti, dampak, akar masalah, dan rekomendasi perbaikan agar Cak Holis memilih.
5. Simpan laporan, skrip, dan evidence di `docs/audit-e2e-tahap-race-fifo-2026-12-29/` bila perlu, tanpa secret.

## Skenario wajib

### Tahap 2 menuju Tahap 3

- Siapkan member Tahap 2 yang sah dan lima member Tahap 2 di bawahnya melalui alur API/approve yang nyata sejauh memungkinkan.
- Buktikan syarat minimal 2 referral Tahap 1 baru untuk upgrade Tahap 2 ke Tahap 3: belum memenuhi syarat ditolak/ditunda sesuai aturan, sesudah memenuhi syarat upgrade terjadi tepat sekali.
- Buktikan hasil Tahap 2 Rp5.000.000 terbagi Rp2.500.000 siap WD dan Rp2.500.000 terkunci Tahap 3, tanpa mutasi dobel atau saldo negatif.
- Buktikan status siklus, slot/parent, riwayat, dashboard, dan payload role sesuai.

### Tahap 3 selesai dan auto-reset

- Siapkan member Tahap 3 dan lima member Tahap 3 di bawahnya melalui alur nyata sejauh memungkinkan.
- Buktikan syarat WD Tahap 3 minimal 5 referral Tahap 1: sebelum memenuhi syarat WD ditolak, sesudah memenuhi syarat WD dapat diajukan sesuai aturan.
- Buktikan hasil Tahap 3 Rp12.500.000 seluruhnya siap WD, fee dan pembagian WD benar bila WD diuji.
- Buktikan auto-reset ke Tahap 1 siklus baru tepat sekali, saldo WD dan hak eBook tetap aman, slot lama tidak menggandakan bonus, dan member dapat deposit reaktivasi.
- Buktikan deposit reaktivasi sesudah reset masuk FIFO dan bonus/aktivasi/kode unik tercatat benar.

### Race slot FIFO terakhir

- Siapkan parent dengan tepat satu slot tersisa.
- Jalankan dua approve deposit yang sah secara konkuren untuk memperebutkan slot terakhir.
- Buktikan hanya satu yang mendapat slot parent tersebut, yang lain masuk antrean/parent berikutnya sesuai aturan, tidak ada parent dengan lebih dari 5 children, tidak ada slot dobel, bonus dobel, atau saldo/ledger tidak seimbang.
- Ulangi race secukupnya untuk bukti yang meyakinkan tanpa membebani server.

### Rekonsiliasi

- Rekonsiliasi ledger member, konsultan, perusahaan, dan developer untuk seluruh skenario.
- Periksa tidak ada saldo negatif, mutasi dobel, kode unik dobel, atau kebocoran payload antar-role.
- Catat bagian yang hanya dapat dibuktikan lewat seed/integration test dan bagian yang benar-benar E2E HTTP.

## Laporan wajib

- Lingkungan audit, database/server terisolasi, dan pembersihan.
- Hasil tiap skenario dengan bukti status/nominal/saldo/ledger.
- Temuan kritis/mayor/minor, dampak, akar masalah, dan rekomendasi.
- Hal yang belum terverifikasi.
- Konfirmasi tidak ada kode aplikasi, database utama, commit, push, atau deploy yang diubah.
