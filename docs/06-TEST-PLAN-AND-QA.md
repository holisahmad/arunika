# 06 — Test Plan & Quality Assurance (QA)

> Sistem finansial komunitas wajib **tested** sebelum rilis. Mengadopsi runner cepat (`vitest` / `node --test` + `tsx`) dari `wss-oms`, `bemoney`, dan `varena`.

---

## 1. Kategori Pengujian Wajib

### A. Unit Tests — Business Logic & Matematika Matrix
1. **Pecahan Dana Pendaftaran**: Verifikasi `550.000 + uniqueCode` terpecah tepat: `100.000` ke Referral, `400.000` ke Pool Tahap 1, `50.000` ke Konsultan, `uniqueCode` ke Pool Kode Unik.
2. **FIFO 5-Slot Placement**: Simulasi 25 member berurutan -> memastikan Member 1–5 di bawah Akun A, 6–10 di bawah Member 1, 11–15 di bawah Member 2, dst., tanpa ada member ganda.
3. **Kualifikasi & Auto-Upgrade**:
   - Tahap 1 penuh 5 anak + 0 referral -> status `QUALIFIED`, saldo `1.000.000` siap WD belum bisa ditarik, belum naik ke Tahap 2.
   - Tambah 1 referral -> otomatis naik Tahap 2 membawa `1.000.000` locked, saldo `1.000.000` bisa ditarik.
   - Tahap 2 penuh 5 anak + 2 referral -> `2.500.000` locked ke Tahap 3, `2.500.000` siap WD.
   - Tahap 3 penuh 5 anak + 5 referral -> `12.500.000` siap WD (0 locked) + **Auto-Reset ke Tahap 1**, saldo `12.500.000` & eBook tetap aman.
4. **Potongan WD 10%**: Verifikasi kalkulasi `gross`, `fee = 10%`, `net = 90%`.

### B. Concurrency & Security Tests
1. **Race Condition WD**: 2 request WD bersamaan pada saldo yang hanya cukup untuk 1x WD -> hanya 1 yang sukses, 1 ditolak.
2. **Bank Account Lock**: Upaya `PATCH` rekening saat `isLocked = true` oleh user biasa -> ditolak (`403 Forbidden`).
3. **RBAC Isolation**: `COMPANY_MAIN` tidak bisa mengakses endpoint/field `uniqueCode`, `activationFee`, atau `developerFee`.
4. **eBook Allocation & Non-Download**: Fase 1 mendapat tepat max 20, Fase 2 max 30, Fase 3 max 50, dan header response stream tidak mengandung `attachment`.
5. **Rate Limiter**: Burst request melebihi batas pada `/api/auth/login` mengembalikan `429 Too Many Requests`.

### C. Verifikasi Build & UI
- `npm run typecheck` (`tsc --noEmit`) — 0 error.
- `npm run lint` — 0 error.
- `npm run build` — sukses produksi.
- Verifikasi visual Mobile (`390x844`) vs Desktop (`1440x900`) pada halaman Landing, Dashboard, Deposit, WD, dan eBook Reader.
