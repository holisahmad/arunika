# Kerangka Adapter ATC Esoftdream via SIP Payment

## Keputusan dan batas

- Owner FIFO Global memutuskan memakai payment gateway melalui SIP Payment sementara, sampai sistem berjalan dan ada dana untuk akun sendiri ke ATC atau provider lain.
- Sandbox saja. Production belum dibuka, belum deploy, jangan commit/push sebelum Accept all dari Cak Holis.
- Dokumentasi API ATC, credential API, metode aktif, fee, settlement, webhook signature, dan disbursement belum tersedia karena OTP sandbox belum pulih.
- Jangan mengarang endpoint ATC. Buat kerangka yang aman, nonaktif jujur, dan mudah diisi saat dokumentasi datang.
- Jangan mengubah logika FIFO, bonus, saldo, ledger, maker-checker, freeze, Member Promosi, atau aturan bisnis.
- Secret hanya environment server-only, tidak masuk Git/log/UI/chat.

## Audit dulu

Baca implementasi payment gateway existing, schema Prisma, deposit, WD, webhook Xendit, mock, settings korporat, panel keuangan, test gateway, `.env.example`, dan dokumentasi gateway. Petakan bagian yang sudah provider-agnostic dan bagian yang masih khusus Xendit.

## Kerangka yang dibuat

1. Provider gateway dapat dipilih melalui environment server-only, misalnya `PAYMENT_GATEWAY_PROVIDER=xendit|atc|mock`, dengan default aman mengikuti perilaku existing.
2. Interface provider bersama untuk:
   - membuat instruksi deposit QRIS/VA;
   - membaca status deposit;
   - membatalkan instruksi bila provider mendukung;
   - membuat disbursement;
   - membaca status disbursement;
   - validasi rekening bila provider mendukung;
   - memverifikasi webhook;
   - memetakan status provider ke status internal.
3. Adapter ATC sandbox terpisah dari Xendit/mock.
4. Konfigurasi ATC server-only di `.env.example` tanpa nilai secret:
   - `ATC_ENV=sandbox`
   - `ATC_BASE_URL=https://atcsandbox-api.esoftdream.net`
   - `ATC_MERCHANT_ID=`
   - `ATC_CLIENT_ID=`
   - `ATC_CLIENT_SECRET=`
   - `ATC_API_KEY=`
   - `ATC_WEBHOOK_SECRET=`
   - `ATC_CALLBACK_URL=`
   Nama final boleh disesuaikan pola existing, tetapi jangan memakai prefix `NEXT_PUBLIC_`.
5. Bila provider ATC dipilih tetapi dokumentasi/credential belum lengkap, metode otomatis ATC tampil nonaktif jujur dan tidak membuat transaksi palsu. Manual dan provider existing tidak rusak.
6. Endpoint webhook ATC terpisah, misalnya `POST /api/webhooks/atc`, fail-closed bila secret/dokumentasi signature belum dikonfigurasi. Jangan menerima callback hanya berdasarkan body tanpa verifikasi.
7. Transaksi harus dapat menyimpan dan membedakan provider, merchant/sub-merchant, reference internal, reference provider, metode, nominal, fee provider, fee perantara SIP bila terpisah, status, settlement, dan waktu callback. Gunakan kolom existing bila cukup; migrasi hanya bila benar-benar perlu, baseline sinkron, dan data lama aman.
8. UI member memakai istilah metode pembayaran umum, tidak hardcode SIP/ATC. Panel korporat/keuangan dapat membedakan provider untuk rekonsiliasi sesuai hak role.
9. Rekonsiliasi dan ekspor dapat memisahkan manual, Xendit, ATC via SIP, dan provider berikutnya.
10. Dokumentasikan cara mengisi adapter saat dokumentasi ATC datang, termasuk mapping status, signature, idempotency, retry, expiry, refund, payout gagal, dan migrasi provider.

## Test wajib

- Provider default existing tetap berjalan.
- Provider ATC belum lengkap: nonaktif jujur, tidak ada instruksi/transaksi palsu.
- Webhook ATC tanpa konfigurasi/signature valid ditolak.
- Mapping status internal tidak mengaktifkan deposit atau menyelesaikan WD dari status tidak dikenal.
- Idempotency/reference tidak bentrok antarprovider.
- Role panel keuangan tetap terisolasi.
- Typecheck, seluruh test, dan build lolos.
- Visual halaman deposit/WD/panel keuangan 414x896 dan 1440x900 bila UI berubah; bila tidak berubah, nyatakan.

## Laporan

Laporkan file berubah, arsitektur, env baru, perilaku saat ATC belum lengkap, hasil typecheck/test/build/visual, pending changes, dan batas yang menunggu dokumentasi/OTP. Jangan commit, push, atau deploy.
