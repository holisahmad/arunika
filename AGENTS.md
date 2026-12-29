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

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
