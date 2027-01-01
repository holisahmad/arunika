# Fase 1 Identitas Login FIFO Global

Status: diperintahkan Cak Holis 1 Januari 2027. Kerjakan hanya Fase 1, lalu berhenti untuk laporan dan Accept all.

## Konteks keputusan

- Semua `@myfifoglobal.com` hanya identitas login, bukan mailbox email sungguhan.
- Manajemen termasuk Developer hanya login manual, tanpa Google.
- Mitra dapat mempunyai manual `username@myfifoglobal.com` dan/atau Google pada satu userId yang sama.
- Mitra manual dapat menghubungkan Google di Pengaturan pada fase berikutnya.
- Mitra Google boleh opsional membuat username manual berakhiraan terkunci + password pada fase berikutnya.
- Username terkunci setelah dibuat karena mengikat login, link referral, dan landing page. Nama boleh berubah.
- User baru diarahkan ke Profil/Lengkapi Data tetapi boleh melewati ke Home pada fase berikutnya.
- Brief OTP WhatsApp masih diparkir; jangan mengaktifkan OTP atau mengklaim WA terverifikasi.
- Data simulasi yang sudah dibuat direncanakan dihapus semua sebelum deploy. Data yang dipertahankan hanya akun manajemen. Karena itu backfill tidak perlu menyelamatkan data simulasi.
- Jangan mengubah atau merusak fitur selain identitas login. Jika ditemukan dampak serius di luar fitur ini, berhenti pada bagian itu dan laporkan ke Cak Holis sebelum melanjutkan.

## Scope Fase 1

1. Audit code auth saat ini dan halaman/fitur terdampak: register manual, register/login Google, login, ganti password, reset bantuan admin, profil, referral, landing, seed/pembuatan akun manajemen, akun promosi, Mode Bantuan, session/role.
2. Cari semua pemakaian `User.email`, `username`, `googleId`, dan `referralCode`.
3. Rancang migrasi expand-and-contract yang aman:
   - tambah kolom nullable `manualLoginId`, `googleEmail`, `contactEmail`, `waVerifiedAt`, `profileCompletedAt`, `nameChangedAt`, `googleLinkedAt`, `manualLoginCreatedAt` bila memang diperlukan;
   - pertimbangkan membuat `username` nullable hanya untuk mitra Google yang belum membuat akun manual;
   - constraint unik untuk username, manualLoginId, googleId, googleEmail;
   - jangan langsung menghapus kolom `email` lama pada Fase 1;
   - jangan menebak googleId dari email.
4. Buat script atau rencana backfill idempoten dengan mode dry-run. Fokus hanya akun manajemen yang akan dipertahankan; data simulasi cukup dilaporkan jumlah/kategorinya dan tidak perlu diselamatkan.
5. Uji migrasi/backfill hanya pada database uji terisolasi. Jangan mengubah database lokal utama, jangan menghapus data simulasi sekarang, dan jangan mengubah data keuangan.
6. Buat laporan Fase 1 di `docs/audit-identitas-login-fase-1-2027-01-01/LAPORAN.md` berisi:
   - peta file dan alur auth saat ini;
   - dampak ke fitur lain;
   - rancangan schema/migrasi final;
   - hasil dry-run backfill akun manajemen;
   - konflik dan risiko serius;
   - file yang diubah;
   - test yang dijalankan dan hasilnya;
   - yang belum terverifikasi;
   - rekomendasi Fase 2.

## Batas keras

- Hanya Fase 1. Jangan mengerjakan UI register/login/linking Google/profil/referral fase berikutnya.
- Jangan mengubah logika FIFO, deposit, WD, wallet, ledger, bonus, eBook, chat, gateway, atau panel keuangan.
- Jangan menghapus data simulasi sekarang.
- Jangan commit, push, atau deploy.
- Jangan menulis secret/password/token di laporan.
- Bila migrasi berpotensi merusak fitur lain atau membutuhkan perubahan besar di luar identitas, berhenti dan laporkan dampaknya sebelum melanjutkan.

## Verifikasi

- Typecheck.
- Test relevan dan test suite yang wajar untuk perubahan schema.
- Build bila perubahan code/schema menyentuh runtime.
- Migrasi dan backfill dry-run pada database uji terisolasi.
- Pastikan akun manajemen tetap dapat login dengan cara lama selama transisi Fase 1.
- Pastikan akun promosi tetap tidak dapat login.
- Laporkan pending changes dan berhenti untuk Accept all Cak Holis.
