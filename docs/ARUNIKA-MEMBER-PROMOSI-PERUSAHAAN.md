# Member Promosi Perusahaan Arunika

Tanggal keputusan: 2026-12-29 malam WIB
Status: disetujui untuk dirancang dan diimplementasikan per fase. Belum deploy.

## Urutan wajib

1. Commit dan push dulu perbaikan aksesibilitas yang sudah di-Accept all, termasuk instruksi/laporan audit aksesibilitas yang memang bagian pekerjaan itu. Audit secret sebelum commit. Push ke GitHub holisahmad/arunika branch main memakai akun holisahmad saat popup login, tanpa token. Verifikasi hash, working tree, dan origin/main.
2. Setelah commit aksesibilitas bersih, baru implementasikan Member Promosi. Jangan mencampur perubahan fitur ini ke commit aksesibilitas.
3. Jangan deploy. Jangan commit/push Member Promosi sebelum Cak Holis Accept all dan memerintahkan commit/push.

## Keputusan produk final

- Page baru khusus Developer untuk generate dan memonitor Member Promosi perusahaan.
- Akun promosi didanai sebagian dana perusahaan, batas awal 10% dari kas bebas setelah cadangan kewajiban WD. Batas berlaku kumulatif untuk pendanaan promosi aktif, bukan per batch.
- Developer memasukkan jumlah akun. Simulator menunjukkan kas bebas, cadangan WD, anggaran 10%, biaya per akun, total biaya, persentase kas, sisa anggaran, rekomendasi maksimum, dan kewajiban bonus yang mungkin timbul.
- Biaya deposit dan WD sama seperti member biasa, tanpa penanganan khusus biaya. Biaya per akun untuk anggaran: pokok Rp500.000 + aktivasi Rp50.000 + biaya bank sesuai pengaturan + estimasi kode unik maksimum agar anggaran tidak kurang. Laporan tetap memisahkan komponen dan sumber dana promosi; jangan mengakui putaran uang internal sebagai pertumbuhan organik.
- Akun promosi boleh mengisi posisi FIFO member asli dan diperlakukan layaknya member biasa dalam FIFO.
- Pengajak akun promosi adalah Developer. Akun promosi memicu bonus referral dan bonus siklus serta dihitung untuk syarat WD.
- Hasil WD akun promosi masuk ke Developer karena Developer bagian perusahaan, tetapi ledger harus menandai sumbernya sebagai pengembalian/program promosi agar dapat diaudit.
- Tanpa toast aktivitas akun promosi agar tidak ada notifikasi palsu.
- Nama akun bervariasi dan wajar, bukan user001. Username unik. Email domain internal Arunika. WA penanda internal unik yang tidak dapat dihubungi, bukan nomor orang lain. Rekening otomatis memakai rekening Developer dengan pengecualian anti-duplikat khusus akun promosi.
- Tidak ada password global. Login langsung akun promosi dimatikan. Developer mengontrol dari page Member Promosi/Mode Kontrol teraudit.
- Di daftar member semua admin akun promosi muncul dengan badge Promosi Perusahaan sesuai hak role. Di detail jaringan member asli tampil label kecil "Posisi Promosi". Ketentuan layanan mengungkapkan perusahaan dapat menempatkan posisi promosi yang didanai perusahaan, dapat mengisi jaringan, dan dapat memicu bonus sesuai aturan.
- Akun promosi tidak chat, tidak tampil online, tidak mempunyai landing referral promosi, dan aktivitas eBook tidak dihitung dalam analitik member organik.
- Reaktivasi setelah auto-reset tidak otomatis; masuk batch dan pemeriksaan anggaran baru.
- WD akun promosi dilakukan per batch oleh Developer, dengan preview gross, biaya admin, biaya bank, bersih, tujuan rekening Developer tersamar, idempotency, dan maker-checker mengikuti aturan nominal besar yang sudah ada.
- Dashboard/laporan tiga tampilan: Global, Organik tanpa akun promosi, dan Promosi saja. Admin harus dapat melihat posisi asli dan hasil tambahan program.

## Rancangan teknis yang harus diaudit dari kode existing

- Tambahkan penanda jenis akun organik/promosi, batch promosi, pengontrol, status promosi, dan sumber pendanaan tanpa merusak data existing.
- Model batch promosi menyimpan pembuat, jumlah, snapshot kas/cadangan/anggaran/biaya, total, status, persetujuan, waktu aktivasi, dan audit.
- Generate dan aktivasi batch harus atomik/idempoten: klik dobel atau race tidak boleh membuat akun, deposit, posisi FIFO, atau bonus dobel.
- Gunakan mesin deposit/FIFO/bonus existing sejauh mungkin agar aturan sama. Pendanaan internal perusahaan harus tercatat sebagai sumber promosi, bukan bukti transfer palsu atau callback gateway palsu.
- Batch besar wajib persetujuan kedua oleh pemeriksa berbeda mengikuti pola maker-checker existing.
- Page Developer: simulator, pratinjau batch, generate/aktivasi, daftar batch, monitoring akun, filter/pencarian, detail posisi/saldo/bonus/WD, reaktivasi batch, WD batch, laporan Global/Organik/Promosi.
- Role lain tidak boleh generate/mengontrol. Payload server dipisah per role; Perusahaan Utama tidak menerima detail pendapatan Developer yang memang tidak boleh dilihatnya.
- Server ringan: agregasi database, pagination, tanpa polling berat, tanpa library besar.
- Bahasa user Bahasa Indonesia informatif, target sentuh dan aksesibilitas mengikuti perbaikan terakhir.

## Verifikasi wajib

- Database/server terisolasi, jangan mengubah data utama.
- Generate batch dan batas anggaran 10% kumulatif.
- Nama/username/email/WA/rekening unik dan pengecualian duplikat hanya akun promosi.
- Login langsung ditolak, Mode Kontrol hanya Developer dan teraudit.
- FIFO mengisi member asli, bonus referral masuk Developer, bonus siklus dan syarat WD terhitung.
- Label kecil Posisi Promosi tampil di jaringan member; badge admin tampil; tidak ada toast/chat/online/landing referral akun promosi.
- Dashboard Global = Organik + Promosi dan rekonsiliasi selisih Rp0.
- Reaktivasi hanya batch baru dan anggaran diperiksa ulang.
- WD batch biaya sama, hasil ke Developer, idempoten, maker-checker nominal besar.
- Race generate/aktivasi/WD tidak dobel.
- Typecheck, seluruh test, build, visual Chrome 414x896 dan 1440x900 untuk page Developer, jaringan member, daftar admin, dashboard laporan.
- Laporkan yang terbukti, belum terverifikasi, file berubah, dan hash commit aksesibilitas. Jangan deploy.
