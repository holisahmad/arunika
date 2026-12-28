# 04 — Security, Anti-Hacking & Anti-DDoS Architecture

> Platform finansial komunitas wajib menerapkan **Defense-in-Depth**. Seluruh aturan keamanan ini diadopsi dan ditingkatkan dari pola keamanan `bemoney` dan `varena`.

---

## 1. Perlindungan Anti-DDoS & Rate Limiting

| Lapisan | Mekanisme | Batas Default (Dapat Disesuaikan) |
|---|---|---|
| **Edge / Middleware** | Sliding-window rate limiter per IP + fingerprint endpoint | Umum: 120 req/menit; Auth/Login: 5 req/menit; Deposit/WD: 5 req/menit |
| **Payload Guard** | Batas ukuran body JSON (`max 1 MB`) & upload gambar (`max 5 MB` sebelum kompresi WebP) | Reject HTTP `413` sebelum diproses |
| **Bot & Brute-Force Guard** | Exponential backoff saat gagal login + honeypot field pada form registrasi + validasi origin/referer | Lock sementara 15 menit setelah 5x gagal login |
| **Database Protection** | Connection pool limit + timeout query agar banjir request tidak melumpuhkan PostgreSQL | `connection_limit=15`, `statement_timeout=5000ms` |

---

## 2. Autentikasi, Session & RBAC

1. **Session Token (`jose` JWT)**:
   - Disimpan pada cookie `HttpOnly`, `Secure` (production), `SameSite=Lax`, durasi terbatas + rotasi secret via `.env`.
   - Tidak pernah menyimpan token sensitif di `localStorage`.
2. **Password Hashing**:
   - `bcryptjs` dengan cost factor **12**.
   - Validasi kompleksitas password pada registrasi & ubah password.
3. **Google OAuth**:
   - Verifikasi token ID / state OAuth server-side; tetap mengikat referral cookie jika ada.
4. **Role-Based Access Control (RBAC) Server-Side**:
   - Setiap API route dan Server Action memverifikasi `session.role` di server, bukan hanya menyembunyikan tombol di UI.
   - `COMPANY_MAIN` secara eksplisit diblokir di level query dari melihat `activationFee`, `uniqueCode`, dan rincian `developerFee`.
5. **Impersonation Aman (Khusus `ADMIN_MEMBER` & `DEVELOPER`)**:
   - Masuk ke akun member untuk bantuan dilakukan lewat **impersonation token bertanda tangan khusus** (`impersonatorId` tercatat di session & banner UI).
   - Setiap aksi saat impersonate tercatat di `AuditLog` dengan `actorId = adminId` dan `targetUserId = memberId`.

---

## 3. Proteksi Finansial & Anti-Pembobolan

1. **Bank Account Lock (`BankAccount.isLocked`)**:
   - Member mengisi bank, nomor rekening, dan nama pemilik (mengikat).
   - Setelah member menekan **Kunci Rekening**, endpoint `PATCH /api/bank-account` menolak segala perubahan meski penyerang berhasil membobol password/email member.
   - Penarikan (WD) hanya dikirim ke snapshot rekening yang terkunci tersebut.
2. **Transaksi Atomik & Anti-Race-Condition**:
   - Approve Deposit, penempatan slot 5-anak FIFO, auto-upgrade tahap, dan pengajuan WD dibungkus dalam `prisma.$transaction` dengan `SELECT ... FOR UPDATE`.
   - Pengajuan WD paralel tidak bisa membuat saldo minus (DB `CHECK (balance >= 0)`).
3. **Module & Global Freeze (Circuit Breaker)**:
   - `ADMIN_MEMBER` dan `DEVELOPER` dapat membekukan modul secara independen (`FREEZE_REGISTER`, `FREEZE_DEPOSIT`, `FREEZE_WD`) atau mengaktifkan `FREEZE_ALL` (Maintenance Mode) secara instan.
   - `DEVELOPER` memiliki wewenang `SUSPEND_ALL` dan `SUSPEND_USER`.

---

## 4. Proteksi eBook PDF (Non-Downloadable)

1. File PDF asli disimpan di **direktori privat di luar `public/`** (atau private blob storage) sehingga tidak bisa diakses langsung via URL statis.
2. Endpoint `/api/ebooks/[id]/stream`:
   - Memverifikasi session aktif & kepemilikan alokasi (`UserEbookAllocation`).
   - Mengirimkan header `Content-Disposition: inline`, `X-Content-Type-Options: nosniff`, `Cache-Control: no-store, private`.
3. **Browser Viewer**:
   - Dirender halaman per halaman menggunakan `<canvas>` (PDF.js) tanpa toolbar download/print, memblokir context-menu/shortcut save, serta menampilkan **watermark dinamis** (Username + Timestamp) di atas halaman.

---

## 5. HTTP Security Headers (`next.config.ts`)
- `Strict-Transport-Security` (HSTS)
- `X-Frame-Options: DENY`
- `X-Content-Type-Options: nosniff`
- `Referrer-Policy: strict-origin-when-cross-origin`
- `Content-Security-Policy` (CSP) ketat untuk mencegah XSS.
