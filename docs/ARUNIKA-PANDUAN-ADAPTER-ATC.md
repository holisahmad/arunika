# Panduan Pengisian Adapter ATC Esoftdream via SIP Payment

Dokumen ini menjelaskan cara mengaktifkan adapter `src/lib/payment-gateway-atc.ts` dan endpoint `POST /api/webhooks/atc` setelah dokumentasi API ATC, kredensial sandbox/produksi, dan OTP sandbox tersedia.

---

## 1. Environment Server-Only (`.env`, Jangan Pakai `NEXT_PUBLIC_`)
Isi variabel berikut di server saja (jangan pernah di-commit ke Git):
- `PAYMENT_GATEWAY_PROVIDER=atc`
- `ATC_ENV=sandbox` *(ganti `production` saat go-live)*
- `ATC_BASE_URL=https://atcsandbox-api.esoftdream.net`
- `ATC_MERCHANT_ID=...` *(atau sub-merchant SIP)*
- `ATC_CLIENT_ID=...`
- `ATC_CLIENT_SECRET=...`
- `ATC_API_KEY=...`
- `ATC_WEBHOOK_SECRET=...`
- `ATC_CALLBACK_URL=https://DOMAIN_FINAL/api/webhooks/atc`
- `ATC_ENDPOINTS_READY=true` *(set `true` hanya setelah implementasi HTTP & signature selesai diisi)*

---

## 2. Bagian yang Harus Diisi Saat Dokumentasi ATC Datang
1. **Autentikasi & Request (`src/lib/payment-gateway-atc.ts`)**:
   - Isi header otorisasi resmi ATC (API Key / Bearer / HMAC timestamp sesuai spesifikasi).
   - Isi endpoint pembuatan **QRIS**, **Virtual Account**, **Inquiry Status**, **Cancel Instruction** (jika didukung), **Bank Account Inquiry** (jika didukung), dan **Disbursement**.
   - Simpan metadata provider dan **fee perantara SIP Payment** (bila terpisah dari fee bank member) ke `gatewaySummaryJson` agar dapat diaudit tanpa mengubah tabel inti.
2. **Mapping Status (`mapAtcDepositStatus` & `mapAtcDisbursementStatus`)**:
   - Pastikan **hanya** status bayar/sukses resmi yang dipetakan ke `"PAID"` / `"COMPLETED"`.
   - Status tidak dikenal **wajib** tetap `"PENDING"` / `"PROCESSING"` (fail-safe).
3. **Verifikasi Signature Webhook (`verifyAtcWebhookSignature` & `src/app/api/webhooks/atc/route.ts`)**:
   - Sesuaikan nama header signature, algoritma hash/HMAC, dan timestamp tolerance persis dengan dokumentasi ATC.
   - Selalu gunakan `crypto.timingSafeEqual` dan **jangan** pernah menerima callback hanya dari body JSON tanpa verifikasi signature.
4. **Idempotency, Expiry, Refund & Payout Gagal**:
   - Gunakan `externalId` unik (`DEP-...` / `WD-...`) dengan `provider = "atc"` agar tidak bentrok dengan transaksi `xendit` atau `mock`.
   - Pada webhook deposit sukses: cocokkan `externalId`, `totalAmount` persis, dan status `PENDING` sebelum memanggil `approveDepositAndPlaceSlot`.
   - Pada webhook/response disbursement gagal: panggil `finalizeGatewayWithdrawalFailure` agar saldo member otomatis dikembalikan secara atomik.
5. **Migrasi Antar-Provider**:
   - Transaksi lama tetap menyimpan `provider` (`manual` / `xendit` / `atc` / `mock`) sehingga histori dan ekspor CSV Panel Keuangan tetap terpisah bersih saat berpindah dari SIP/ATC ke akun gateway mandiri di masa depan.
