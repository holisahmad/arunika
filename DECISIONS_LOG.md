# DECISIONS_LOG — Architecture Decision Records (ADR)

| ID | Keputusan | Alasan & Konteks | Referensi Adopsi |
|---|---|---|---|
| **ADR-001** | **Next.js App Router + React 19 + TypeScript + Tailwind** | Satu codebase fullstack yang cepat, SEO-friendly untuk Landing Page `/r/[username]`, dan mendukung PWA/Mobile-first. | `bemoney`, `varena`, `wss-oms` |
| **ADR-002** | **PostgreSQL 17 + Prisma ORM dengan Connection Pooling** | Operasi matriks FIFO dan dompet finansial membutuhkan transaksi ACID dan row-level locking (`SELECT ... FOR UPDATE`) yang tidak aman jika hanya memakai SQLite di produksi. | `bemoney`, `varena` |
| **ADR-003** | **FIFO Matrix Berbasis `qualifiedAt` + `queueSeq`** | Menjamin urutan murni berdasarkan jam konfirmasi tanpa kemungkinan dua member saling mendahului secara tidak sah atau terhitung ganda di dua parent. | `ketentuansistem.md` |
| **ADR-004** | **Pemisahan Saldo Eksplisit di Tabel `Wallet` + `LedgerTransaction`** | Memisahkan `referralBalance`, `cycleWithdrawableBalance`, `lockedStageBalance`, dan `consultantBalance` agar audit dan aturan WD per jenis saldo 100% akurat. | `bemoney`, `varena` |
| **ADR-005** | **Adaptive Shell: Mobile Android-Like vs Desktop Executive** | Menggunakan layout kondisional responsif: Bottom Navigation + Bottom-Up Sheet di mobile (`<768px`), Sidebar + Bento Table di desktop (`>=768px`). | Prompt User & `skills.sh` |
| **ADR-006** | **Non-Downloadable PDF via Private Stream + Canvas Viewer** | File PDF disimpan di luar `public/`, dikirim inline dengan auth check + dirender ke `<canvas>` ber-watermark agar tidak mudah diunduh massal. | `ketentuansistem.md` |
| **ADR-007** | **Kompresi WebP Otomatis (`sharp`) untuk Semua Gambar & Bukti Transfer** | Menjaga sistem tetap sangat ringan, hemat bandwidth mobile, dan cepat dimuat. | `bemoney` |
| **ADR-008** | **Centralized Brand Config (`src/config/brand.ts`)** | Memungkinkan pemilik proyek mengganti nama sistem, tagline, dan kontak tanpa menyentuh logika inti. | Prompt User |
