# AGENTS.md — Standar Engineering & AI Skills

Dokumen ini menjadi pedoman wajib bagi engineer dan AI agent yang mengerjakan proyek ini.

## 1. Referensi Skills (`skills.sh` & GitHub)
Jika ingin menginstal panduan skill tambahan ke workspace:
- `npx skills add https://github.com/nextlevelbuilder/ui-ux-pro-max-skill --skill ui-ux-pro-max`
- `npx skills add https://github.com/vercel-labs/agent-skills --skill web-design-guidelines`
- `npx skills add prisma/skills --list`

## 2. Aturan Wajib Kode & Keamanan
1. **Atomic Transactions**: Semua mutasi saldo (`Wallet`), penempatan `MatrixSlot`, dan `Withdrawal` WAJIB berada dalam `prisma.$transaction` dengan row locking.
2. **RBAC Server-Side**: Jangan pernah mengandalkan penyembunyian UI saja. Selalu validasi `session.role` di API route/Server Action.
3. **Visibilitas `COMPANY_MAIN`**: Query untuk `COMPANY_MAIN` tidak boleh mengembalikan data `activationFee`, `uniqueCode`, maupun rincian `developerFee`.
4. **Centralized Branding**: Gunakan `BRAND_CONFIG` dari `src/config/brand.ts` untuk nama aplikasi, bukan hardcode string.
5. **WebP & Asset Ringan**: Semua gambar di `public/images/` dan upload bukti transfer wajib berformat `.webp`.
6. **Testing**: Setiap perubahan pada `matrix-engine` atau `wallet-service` wajib disertai unit test yang lolos sebelum commit.
