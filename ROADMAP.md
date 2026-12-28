# ROADMAP — Peta Jalan Implementasi Korporat

## Phase 0: Corporate Blueprint & Brand Identity (SELESAI)
- [x] Analisis ketentuan sistem (`docs/ketentuansistem.md`) & adopsi pola dari `bemoney`, `wss-oms`, `smpk`, `varena`
- [x] Penyusunan dokumen PRD, Business Logic Engine, Database Schema, Security & Anti-DDoS, UI/UX & Asset Spec, Test Plan, ADR, dan Roadmap
- [ ] Konfirmasi nama sistem final oleh pemilik proyek (dapat diubah kapan saja via `src/config/brand.ts`)

## Phase 1: Project Foundation, Database & Brand Assets
- [ ] Inisialisasi Next.js App Router + TypeScript + Tailwind CSS + Prisma 6 + PostgreSQL 17 (`.postgres_data`)
- [ ] Implementasi `src/config/brand.ts` (centralized branding) & generate aset SVG/WebP (Logo, Favicon, App Icons, Hero Parallax, Cover) via `sharp`
- [ ] Setup `prisma/schema.prisma`, indeks komposit FIFO, dan seed 4 akun korporat awal (`COMPANY_MAIN`, `ADMIN_MEMBER`, `CONSULTANT`, `DEVELOPER`) + data uji

## Phase 2: Auth, Security Layer & 3-Stage FIFO Matrix Engine
- [ ] Autentikasi `jose` JWT (`HttpOnly` cookie), `bcryptjs` (cost 12), Google OAuth, dan capture Referral Cookie (30 hari)
- [ ] Rate Limiter & Anti-DDoS Middleware + Security Headers (`next.config.ts`)
- [ ] Implementasi **FIFO 5-Slot Matrix Engine** (`$transaction` + `SELECT ... FOR UPDATE`), distribusi dana (`500k + 50k + uniqueCode`), auto-upgrade Tahap 1 -> 2 -> 3, Auto-Reset, dan WD (potongan 10% + Bank Lock)

## Phase 3: Portals & Core Features
- [ ] Member Portal (Mobile-First Android-like shell + Desktop workspace): Dashboard saldo terpisah, Deposit WebP upload, WD, Lock Rekening, Link Referral & Landing Page `/r/[username]` (auto-WA), Help Center
- [ ] Non-Downloadable eBook System: Upload admin/developer, alokasi acak 20 / 30 / 50 per fase (persisten saat reset), PDF.js canvas viewer + watermark
- [ ] Corporate Portals: `COMPANY_MAIN` (terisolasi dari kode unik/aktivasi/% dev), `ADMIN_MEMBER` (Approve/Reject Deposit & WD, Live Chat, Impersonate, Module Freeze), `CONSULTANT` (Dana aktivasi 50k + WD min 50k), `DEVELOPER` (Super Admin, semua dana, Suspend All/User, Audit Log, Settings)

## Phase 4: Polish, Parallax UI/UX & Automated Testing
- [ ] Animasi parallax hero, soft scrolling, bottom-up transitions, dan bottom-up sheet pada mobile
- [ ] Eksekusi seluruh suite unit & integration test (FIFO, matematika, concurrency WD, RBAC, rate limit)
- [ ] Verifikasi `tsc --noEmit`, `lint`, `build`, dan uji visual Mobile vs Desktop
