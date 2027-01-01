# Brief Implementasi Identitas Login FIFO Global — Fase 5 Keamanan Identitas

Tanggal: 1 Januari 2027
Project: D:\project-code\www\arunika
Status awal: Fase 1–4 selesai dan Accept all; working tree 39 pending changes; belum commit/push/deploy.

## Keputusan yang wajib dipertahankan
- Semua @myfifoglobal.com hanya identitas login, bukan mailbox email sungguhan.
- Semua member termasuk manajemen boleh Google bila dihubungkan eksplisit; audit log mencatat email Google manajemen.
- Google tidak auto-link dari email lama.
- Username terkunci; nama boleh berubah dengan audit; referralCode lama dipertahankan.
- User Google-only tidak ditampilkan username internal sebagai link referral final.
- OTP WhatsApp tetap diparkir; jangan pairing, mengaktifkan OTP, atau mengklaim WA terverifikasi.
- Jangan mengubah/merusak fitur selain keamanan identitas login. Bila dampak serius, berhenti pada bagian itu dan laporkan.
- Jangan hapus data simulasi. Jangan commit/push/deploy.

## Scope Fase 5
Audit dulu, lalu perbaiki gap keamanan identitas yang terbukti, seminimal mungkin dan server ringan/request minimal:
1. Rate limit / anti brute force untuk login manual, register, Google login/link/unlink, buat akun manual, dan endpoint sensitif identitas lain yang relevan. Gunakan mekanisme existing bila ada; jangan tambah service/dependency berat tanpa alasan kuat. Perlindungan harus mempertimbangkan IP dan identitas secara aman, tidak mengunci user sah permanen, dan tidak membocorkan keberadaan akun.
2. Account enumeration dan pesan error: login/register/Google/link/unlink/manual-account tidak membocorkan lebih dari yang memang diperlukan produk. Bedakan kebutuhan UX register username/email unik dari login yang harus generik.
3. Verifikasi token Google: audience/client ID, issuer, expiry, email_verified, subject/googleId, dan penolakan token tidak valid/kedaluwarsa/salah audience. Jangan log token.
4. Session/cookie: HttpOnly, SameSite, Secure di production, path, expiry, sessionVersion/revocation setelah unlink/perubahan sensitif, akun suspend/promo, Mode Bantuan tidak bisa mengubah identitas.
5. CSRF/origin untuk POST/PATCH identitas berbasis cookie, termasuk link/unlink/manual-account/profile name. Gunakan pola existing; jangan merusak alur Google Identity Services.
6. Password: hashing existing, kebijakan panjang/kompleksitas yang konsisten, konfirmasi password, timing-safe compare bila relevan, tidak ada password/hash/token/secret di response/log/audit.
7. Audit log identitas: login/link/unlink/manual-account/ubah nama dan kegagalan sensitif yang perlu, tanpa password/token/secret/nomor WA penuh. Email Google manajemen tetap tercatat sesuai keputusan.
8. Privasi referral/landing/marketing/profile: field publik minimal; catat perilaku wa.me existing apa adanya, jangan mengubah keputusan bisnis tanpa laporan.
9. Header/cache response auth sensitif bila relevan dan aman (mis. no-store), tanpa mengubah SEO landing publik.
10. Regresi Fase 1–4 tetap lolos.

## Verifikasi wajib
- Typecheck, test penuh, build.
- E2E database terisolasi untuk skenario keamanan yang diubah, termasuk rate limit dan token Google invalid/salah audience/kedaluwarsa bila dapat diuji dengan stub.
- Visual hanya bila UI berubah; bila berubah uji 414x896 dan 1440x900 overflow 0.
- Data simulasi dan data keuangan DB lokal utama tidak berubah.
- Laporan docs/audit-identitas-login-fase-5-2027-01-01/LAPORAN.md berisi temuan sebelum/sesudah, file berubah, bukti verifikasi, dampak fitur lain, dan yang belum terverifikasi.
- Berhenti untuk Accept all Cak Holis.
