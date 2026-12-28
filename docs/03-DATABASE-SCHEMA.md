# 03 — Database Schema & Connection Architecture

> **Engine:** PostgreSQL 17 + Prisma ORM (diadopsi dari `bemoney` & `varena` untuk integritas transaksional ACID & row-level locking).
> **Prinsip Ringan:** Connection pooling (`connection_limit`), composite index pada kolom antrean (`stage`, `status`, `qualifiedAt`), dan pemisahan ledger agar query dashboard tetap < 50ms.

---

## 1. Strategi Koneksi Database Ringan & Skalabel

1. **Singleton Prisma Client** (`src/lib/prisma.ts`) dengan `globalThis` guard saat development dan pool limit terukur (`?connection_limit=15&pool_timeout=10`) saat produksi.
2. **Read-Optimized Aggregations**: Statistik dashboard (`COMPANY_MAIN`, `ADMIN_MEMBER`, `DEVELOPER`) menggunakan query `aggregate` / `groupBy` terindeks — tidak memuat seluruh row member ke memori Node.js.
3. **Concurrency Control**: Penempatan slot FIFO dan pengajuan WD menggunakan `prisma.$transaction` dengan `SELECT ... FOR UPDATE` pada tabel antrean/wallet untuk mencegah *race condition* jika 100+ transaksi terjadi bersamaan.

---

## 2. Daftar Entitas Inti (Prisma Models)

| Model | Fungsi Utama | Relasi & Indeks Kritis |
|---|---|---|
| `User` | Data akun, role (`COMPANY_MAIN`, `ADMIN_MEMBER`, `CONSULTANT`, `DEVELOPER`, `MEMBER`), username, email, Google ID, `waNumber`, `city`, `referredById`, `isSuspended`, `isWdFrozen` | Unique: `email`, `username`, `referralCode`; Index: `role`, `city`, `referredById` |
| `BankAccount` | Rekening WD member (1 user 1 rekening mengikat), `bankName`, `accountNumber`, `accountHolderName`, `isLocked`, `lockedAt` | Unique: `userId` |
| `Wallet` | Saldo terpisah: `referralBalance`, `cycleWithdrawableBalance`, `lockedStageBalance`, `consultantBalance`, `totalWithdrawn` | Unique: `userId` (constraint `>= 0`) |
| `MatrixCycle` | Siklus aktif per user (`cycleNumber`: 1, 2, ...), `currentStage` (0=unpaid, 1, 2, 3, 4=reset), `stage1RefCount`, `stage2RefCount`, `stage3RefCount` | Unique: `(userId, cycleNumber)` |
| `MatrixSlot` | Node antrean FIFO per tahap (`stage`: 1, 2, 3), `queueSeq`, `qualifiedAt`, `parentSlotId`, `childrenCount` (max 5), `isFull` | Index: `(stage, isFull, qualifiedAt, queueSeq)` untuk lookup parent FIFO O(log N) |
| `Deposit` | Pengajuan deposit Tahap 1 / Re-aktivasi: `baseAmount` (500000), `activationFee` (50000), `uniqueCode`, `totalAmount`, `proofImageUrl` (WebP), `status` (`PENDING`, `APPROVED`, `REJECTED`), `rejectReason`, `reviewedById` | Index: `(status, createdAt)`, `userId` |
| `Withdrawal` | Pengajuan WD: `sourceType` (`REFERRAL`, `CYCLE`, `CONSULTANT`), `grossAmount`, `feePercent` (10), `feeAmount`, `netAmount`, `bankSnapshotJson`, `status` (`PENDING`, `APPROVED`, `REJECTED`), `rejectReason`, `reviewedById` | Index: `(status, createdAt)`, `userId` |
| `LedgerTransaction` | Buku besar immutable (double-entry audit) setiap pergerakan dana: `userId`, `type`, `amount`, `balanceBucket`, `referenceId`, `description` | Index: `(userId, createdAt)`, `type` |
| `Ebook` | Katalog eBook PDF: `title`, `synopsis`, `filePath` (private storage, bukan `public/`), `coverWebpUrl`, `isActive` | Index: `isActive` |
| `UserEbookAllocation` | Alokasi acak per user (20 di Fase 1, +10 di Fase 2 = 30, +20 di Fase 3 = 50), tetap ada saat reset | Unique: `(userId, ebookId)` |
| `SupportChatMessage` | Pesan chat antara Member dan Admin Member (`roomId`, `senderId`, `message`, `isRead`) | Index: `(roomId, createdAt)` |
| `AuditLog` | Log seluruh aksi sensitif (Approve/Reject Deposit & WD, Impersonate start/stop, Freeze/Suspend, Bank Unlock, Setting change) | Index: `(actorId, createdAt)`, `action` |
| `SystemSetting` | Pengaturan dinamis & freeze per modul: `FREEZE_ALL`, `FREEZE_REGISTER`, `FREEZE_DEPOSIT`, `FREEZE_WD`, `DEVELOPER_FEE_PERCENT`, `WD_FEE_PERCENT`, `APP_NAME` | Unique: `key` |

---

## 3. Diagram Relasi Ringkas (ERD)

```mermaid
erDiagram
    User ||--o| BankAccount : "owns (lockable)"
    User ||--|| Wallet : "has balances"
    User ||--o{ MatrixCycle : "cycles"
    MatrixCycle ||--o{ MatrixSlot : "places in stage 1..3"
    MatrixSlot ||--o{ MatrixSlot : "max 5 children"
    User ||--o{ Deposit : "submits"
    User ||--o{ Withdrawal : "requests"
    User ||--o{ LedgerTransaction : "records"
    User ||--o{ UserEbookAllocation : "assigned 20/30/50"
    Ebook ||--o{ UserEbookAllocation : "allocated"
    User ||--o{ AuditLog : "audited"
```
