-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('COMPANY_MAIN', 'ADMIN_MEMBER', 'CONSULTANT', 'DEVELOPER', 'MEMBER');

-- CreateEnum
CREATE TYPE "CycleStatus" AS ENUM ('REGISTERED_UNPAID', 'STAGE_1_ACTIVE', 'STAGE_1_QUALIFIED', 'STAGE_2_ACTIVE', 'STAGE_2_QUALIFIED', 'STAGE_3_ACTIVE', 'STAGE_3_COMPLETED', 'RESET_AWAITING_DEPOSIT');

-- CreateEnum
CREATE TYPE "DepositStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "WithdrawalSource" AS ENUM ('REFERRAL', 'CYCLE', 'CONSULTANT', 'DEVELOPER');

-- CreateEnum
CREATE TYPE "WithdrawalStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "TicketStatus" AS ENUM ('OPEN', 'IN_PROGRESS', 'PENDING_MEMBER', 'PENDING_INTERNAL', 'RESOLVED', 'CLOSED');

-- CreateEnum
CREATE TYPE "TicketCategory" AS ENUM ('DEPOSIT', 'WITHDRAWAL', 'BANK_LOCK', 'EBOOK', 'ACCOUNT', 'OTHER');

-- CreateEnum
CREATE TYPE "TicketPriority" AS ENUM ('LOW', 'NORMAL', 'HIGH', 'URGENT');

-- CreateEnum
CREATE TYPE "LedgerBucket" AS ENUM ('REFERRAL_BALANCE', 'CYCLE_WITHDRAWABLE', 'LOCKED_STAGE', 'CONSULTANT_BALANCE', 'DEVELOPER_BALANCE', 'COMPANY_POOL', 'UNIQUE_CODE_POOL', 'DEVELOPER_FEE', 'DEVELOPER_BANK_FEE', 'PROMO_RETURN');

-- CreateEnum
CREATE TYPE "AccountType" AS ENUM ('ORGANIC', 'PROMO');

-- CreateEnum
CREATE TYPE "PromoBatchStatus" AS ENUM ('PENDING_SECOND_APPROVAL', 'ACTIVE', 'COMPLETED', 'CANCELLED');

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "username" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "manualLoginId" TEXT,
    "passwordHash" TEXT,
    "googleId" TEXT,
    "googleEmail" TEXT,
    "contactEmail" TEXT,
    "waVerifiedAt" TIMESTAMP(3),
    "profileCompletedAt" TIMESTAMP(3),
    "nameChangedAt" TIMESTAMP(3),
    "googleLinkedAt" TIMESTAMP(3),
    "manualLoginCreatedAt" TIMESTAMP(3),
    "fullName" TEXT NOT NULL,
    "waNumber" TEXT NOT NULL,
    "city" TEXT NOT NULL,
    "role" "UserRole" NOT NULL DEFAULT 'MEMBER',
    "accountType" "AccountType" NOT NULL DEFAULT 'ORGANIC',
    "promoBatchId" TEXT,
    "referralCode" TEXT NOT NULL,
    "referredById" TEXT,
    "sourceChannel" TEXT,
    "previewLinkId" TEXT,
    "isSuspended" BOOLEAN NOT NULL DEFAULT false,
    "isWdFrozen" BOOLEAN NOT NULL DEFAULT false,
    "mustChangePassword" BOOLEAN NOT NULL DEFAULT false,
    "tempPasswordExpiresAt" TIMESTAMP(3),
    "sessionVersion" INTEGER NOT NULL DEFAULT 1,
    "termsVersion" TEXT,
    "termsAcceptedAt" TIMESTAMP(3),
    "lastNotifSeenAt" TIMESTAMP(3),
    "notifLiveToastOptOut" BOOLEAN NOT NULL DEFAULT false,
    "notifStarterOptOut" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BankAccount" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "bankName" TEXT NOT NULL,
    "accountNumber" TEXT NOT NULL,
    "accountHolderName" TEXT NOT NULL,
    "isLocked" BOOLEAN NOT NULL DEFAULT false,
    "lockedAt" TIMESTAMP(3),
    "wdCooldownUntil" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BankAccount_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Wallet" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "referralBalance" INTEGER NOT NULL DEFAULT 0,
    "cycleWithdrawableBalance" INTEGER NOT NULL DEFAULT 0,
    "lockedStageBalance" INTEGER NOT NULL DEFAULT 0,
    "consultantBalance" INTEGER NOT NULL DEFAULT 0,
    "developerBalance" INTEGER NOT NULL DEFAULT 0,
    "totalWithdrawn" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Wallet_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MatrixCycle" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "cycleNumber" INTEGER NOT NULL DEFAULT 1,
    "status" "CycleStatus" NOT NULL DEFAULT 'REGISTERED_UNPAID',
    "currentStage" INTEGER NOT NULL DEFAULT 0,
    "stage1RefCount" INTEGER NOT NULL DEFAULT 0,
    "stage2RefCount" INTEGER NOT NULL DEFAULT 0,
    "stage3RefCount" INTEGER NOT NULL DEFAULT 0,
    "activatedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MatrixCycle_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MatrixSlot" (
    "id" TEXT NOT NULL,
    "cycleId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "stage" INTEGER NOT NULL,
    "queueSeq" SERIAL NOT NULL,
    "qualifiedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "parentSlotId" TEXT,
    "childrenCount" INTEGER NOT NULL DEFAULT 0,
    "isFull" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "MatrixSlot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Deposit" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "cycleNumber" INTEGER NOT NULL DEFAULT 1,
    "baseAmount" INTEGER NOT NULL DEFAULT 500000,
    "activationFee" INTEGER NOT NULL DEFAULT 50000,
    "bankFee" INTEGER NOT NULL DEFAULT 0,
    "uniqueCode" INTEGER NOT NULL,
    "totalAmount" INTEGER NOT NULL,
    "paymentMethod" TEXT NOT NULL DEFAULT 'TRANSFER_MANUAL',
    "provider" TEXT,
    "externalId" TEXT,
    "gatewayStatus" TEXT,
    "gatewayBankCode" TEXT,
    "gatewayPayCode" TEXT,
    "gatewayExpiresAt" TIMESTAMP(3),
    "gatewayPaidAt" TIMESTAMP(3),
    "gatewaySummaryJson" TEXT,
    "proofImageUrl" TEXT NOT NULL DEFAULT '',
    "proofHash" TEXT,
    "fundingSource" TEXT NOT NULL DEFAULT 'USER',
    "promoBatchId" TEXT,
    "status" "DepositStatus" NOT NULL DEFAULT 'PENDING',
    "rejectReason" TEXT,
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Deposit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Withdrawal" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "sourceType" "WithdrawalSource" NOT NULL,
    "grossAmount" INTEGER NOT NULL,
    "feePercent" INTEGER NOT NULL DEFAULT 10,
    "feeAmount" INTEGER NOT NULL,
    "bankFee" INTEGER NOT NULL DEFAULT 0,
    "netAmount" INTEGER NOT NULL,
    "bankSnapshotJson" TEXT NOT NULL,
    "status" "WithdrawalStatus" NOT NULL DEFAULT 'PENDING',
    "promoBatchId" TEXT,
    "provider" TEXT,
    "externalId" TEXT,
    "gatewayStatus" TEXT,
    "gatewayCompletedAt" TIMESTAMP(3),
    "gatewayFailureReason" TEXT,
    "gatewaySummaryJson" TEXT,
    "transferProofUrl" TEXT,
    "transferProofHash" TEXT,
    "rejectReason" TEXT,
    "firstCheckedById" TEXT,
    "firstCheckedAt" TIMESTAMP(3),
    "firstCheckNote" TEXT,
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Withdrawal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PromoBatch" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'NEW',
    "parentBatchId" TEXT,
    "subBatchIndex" INTEGER NOT NULL DEFAULT 0,
    "subBatchTotal" INTEGER NOT NULL DEFAULT 1,
    "creatorId" TEXT NOT NULL,
    "accountCount" INTEGER NOT NULL,
    "processedCount" INTEGER NOT NULL DEFAULT 0,
    "perAccountCost" INTEGER NOT NULL,
    "totalEstimatedCost" INTEGER NOT NULL,
    "totalActualCost" INTEGER NOT NULL DEFAULT 0,
    "companyFreeCashSnapshot" INTEGER NOT NULL,
    "wdReserveSnapshot" INTEGER NOT NULL,
    "budgetLimitSnapshot" INTEGER NOT NULL,
    "budgetUsedBeforeSnapshot" INTEGER NOT NULL,
    "status" "PromoBatchStatus" NOT NULL DEFAULT 'ACTIVE',
    "workerStatus" TEXT NOT NULL DEFAULT 'DONE',
    "workerHeartbeatAt" TIMESTAMP(3),
    "failureReason" TEXT,
    "targetUserIdsJson" TEXT,
    "requiresSecondApproval" BOOLEAN NOT NULL DEFAULT false,
    "firstCheckedById" TEXT,
    "firstCheckedAt" TIMESTAMP(3),
    "approvedById" TEXT,
    "approvedAt" TIMESTAMP(3),
    "activatedAt" TIMESTAMP(3),
    "idempotencyKey" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PromoBatch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LedgerTransaction" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "bucket" "LedgerBucket" NOT NULL,
    "amount" INTEGER NOT NULL,
    "referenceId" TEXT,
    "description" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LedgerTransaction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Ebook" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "synopsis" TEXT NOT NULL,
    "filePath" TEXT NOT NULL,
    "coverWebpUrl" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "isStarter" BOOLEAN NOT NULL DEFAULT false,
    "isShareable" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Ebook_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EbookPreviewLink" (
    "id" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "ebookId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "viewsCount" INTEGER NOT NULL DEFAULT 0,
    "maxPageSeen" INTEGER NOT NULL DEFAULT 0,
    "ctaClickCount" INTEGER NOT NULL DEFAULT 0,
    "registrationsCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EbookPreviewLink_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EbookReadProgress" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "ebookId" TEXT NOT NULL,
    "maxPageReached" INTEGER NOT NULL DEFAULT 1,
    "totalPages" INTEGER NOT NULL DEFAULT 1,
    "maxPercent" INTEGER NOT NULL DEFAULT 0,
    "lastReadDate" TEXT NOT NULL,
    "isStarterSegment" BOOLEAN NOT NULL DEFAULT false,
    "lastReadAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EbookReadProgress_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EbookDailyStat" (
    "id" TEXT NOT NULL,
    "ebookId" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "segment" TEXT NOT NULL,
    "sessions" INTEGER NOT NULL DEFAULT 0,
    "uniqueReaders" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EbookDailyStat_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserEbookAllocation" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "ebookId" TEXT NOT NULL,
    "grantedPhase" INTEGER NOT NULL DEFAULT 1,
    "grantedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UserEbookAllocation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SupportTicket" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "category" "TicketCategory" NOT NULL DEFAULT 'OTHER',
    "priority" "TicketPriority" NOT NULL DEFAULT 'NORMAL',
    "status" "TicketStatus" NOT NULL DEFAULT 'OPEN',
    "assignedToId" TEXT,
    "pendingReason" TEXT,
    "closeReason" TEXT,
    "followUpAt" TIMESTAMP(3),
    "lastMessageAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastMessagePreview" TEXT,
    "lastSenderRole" TEXT,
    "adminUnreadCount" INTEGER NOT NULL DEFAULT 1,
    "memberUnreadCount" INTEGER NOT NULL DEFAULT 0,
    "adminLastReadAt" TIMESTAMP(3),
    "memberLastReadAt" TIMESTAMP(3),
    "resolutionNote" TEXT,
    "resolvedById" TEXT,
    "resolvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SupportTicket_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SupportChatMessage" (
    "id" TEXT NOT NULL,
    "ticketId" TEXT,
    "roomUserId" TEXT NOT NULL,
    "senderId" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "imageUrlsJson" TEXT,
    "isInternal" BOOLEAN NOT NULL DEFAULT false,
    "isRead" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SupportChatMessage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "targetUserId" TEXT,
    "metadataJson" TEXT,
    "ipAddress" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SystemSetting" (
    "key" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SystemSetting_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_username_key" ON "User"("username");

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "User_manualLoginId_key" ON "User"("manualLoginId");

-- CreateIndex
CREATE UNIQUE INDEX "User_googleId_key" ON "User"("googleId");

-- CreateIndex
CREATE UNIQUE INDEX "User_googleEmail_key" ON "User"("googleEmail");

-- CreateIndex
CREATE UNIQUE INDEX "User_referralCode_key" ON "User"("referralCode");

-- CreateIndex
CREATE INDEX "User_role_idx" ON "User"("role");

-- CreateIndex
CREATE INDEX "User_accountType_idx" ON "User"("accountType");

-- CreateIndex
CREATE INDEX "User_promoBatchId_idx" ON "User"("promoBatchId");

-- CreateIndex
CREATE INDEX "User_city_idx" ON "User"("city");

-- CreateIndex
CREATE INDEX "User_waNumber_idx" ON "User"("waNumber");

-- CreateIndex
CREATE INDEX "User_referredById_idx" ON "User"("referredById");

-- CreateIndex
CREATE INDEX "User_sourceChannel_idx" ON "User"("sourceChannel");

-- CreateIndex
CREATE INDEX "User_previewLinkId_idx" ON "User"("previewLinkId");

-- CreateIndex
CREATE INDEX "User_createdAt_idx" ON "User"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "BankAccount_userId_key" ON "BankAccount"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "Wallet_userId_key" ON "Wallet"("userId");

-- CreateIndex
CREATE INDEX "MatrixCycle_status_currentStage_idx" ON "MatrixCycle"("status", "currentStage");

-- CreateIndex
CREATE UNIQUE INDEX "MatrixCycle_userId_cycleNumber_key" ON "MatrixCycle"("userId", "cycleNumber");

-- CreateIndex
CREATE INDEX "MatrixSlot_stage_isFull_qualifiedAt_queueSeq_idx" ON "MatrixSlot"("stage", "isFull", "qualifiedAt", "queueSeq");

-- CreateIndex
CREATE INDEX "MatrixSlot_parentSlotId_idx" ON "MatrixSlot"("parentSlotId");

-- CreateIndex
CREATE INDEX "MatrixSlot_userId_stage_idx" ON "MatrixSlot"("userId", "stage");

-- CreateIndex
CREATE UNIQUE INDEX "MatrixSlot_cycleId_stage_key" ON "MatrixSlot"("cycleId", "stage");

-- CreateIndex
CREATE UNIQUE INDEX "Deposit_externalId_key" ON "Deposit"("externalId");

-- CreateIndex
CREATE INDEX "Deposit_status_createdAt_idx" ON "Deposit"("status", "createdAt");

-- CreateIndex
CREATE INDEX "Deposit_userId_createdAt_idx" ON "Deposit"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "Deposit_proofHash_idx" ON "Deposit"("proofHash");

-- CreateIndex
CREATE INDEX "Deposit_gatewayStatus_idx" ON "Deposit"("gatewayStatus");

-- CreateIndex
CREATE INDEX "Deposit_fundingSource_idx" ON "Deposit"("fundingSource");

-- CreateIndex
CREATE INDEX "Deposit_promoBatchId_idx" ON "Deposit"("promoBatchId");

-- CreateIndex
CREATE UNIQUE INDEX "Withdrawal_externalId_key" ON "Withdrawal"("externalId");

-- CreateIndex
CREATE INDEX "Withdrawal_status_createdAt_idx" ON "Withdrawal"("status", "createdAt");

-- CreateIndex
CREATE INDEX "Withdrawal_userId_createdAt_idx" ON "Withdrawal"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "Withdrawal_gatewayStatus_idx" ON "Withdrawal"("gatewayStatus");

-- CreateIndex
CREATE INDEX "Withdrawal_promoBatchId_idx" ON "Withdrawal"("promoBatchId");

-- CreateIndex
CREATE UNIQUE INDEX "PromoBatch_code_key" ON "PromoBatch"("code");

-- CreateIndex
CREATE UNIQUE INDEX "PromoBatch_idempotencyKey_key" ON "PromoBatch"("idempotencyKey");

-- CreateIndex
CREATE INDEX "PromoBatch_status_createdAt_idx" ON "PromoBatch"("status", "createdAt");

-- CreateIndex
CREATE INDEX "PromoBatch_workerStatus_createdAt_idx" ON "PromoBatch"("workerStatus", "createdAt");

-- CreateIndex
CREATE INDEX "PromoBatch_parentBatchId_subBatchIndex_idx" ON "PromoBatch"("parentBatchId", "subBatchIndex");

-- CreateIndex
CREATE INDEX "PromoBatch_creatorId_idx" ON "PromoBatch"("creatorId");

-- CreateIndex
CREATE INDEX "LedgerTransaction_userId_createdAt_idx" ON "LedgerTransaction"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "LedgerTransaction_bucket_createdAt_idx" ON "LedgerTransaction"("bucket", "createdAt");

-- CreateIndex
CREATE INDEX "Ebook_isActive_idx" ON "Ebook"("isActive");

-- CreateIndex
CREATE INDEX "Ebook_isStarter_isActive_idx" ON "Ebook"("isStarter", "isActive");

-- CreateIndex
CREATE UNIQUE INDEX "EbookPreviewLink_tokenHash_key" ON "EbookPreviewLink"("tokenHash");

-- CreateIndex
CREATE INDEX "EbookPreviewLink_userId_ebookId_idx" ON "EbookPreviewLink"("userId", "ebookId");

-- CreateIndex
CREATE INDEX "EbookPreviewLink_ebookId_revokedAt_expiresAt_idx" ON "EbookPreviewLink"("ebookId", "revokedAt", "expiresAt");

-- CreateIndex
CREATE INDEX "EbookReadProgress_ebookId_maxPercent_idx" ON "EbookReadProgress"("ebookId", "maxPercent");

-- CreateIndex
CREATE INDEX "EbookReadProgress_ebookId_lastReadAt_idx" ON "EbookReadProgress"("ebookId", "lastReadAt");

-- CreateIndex
CREATE UNIQUE INDEX "EbookReadProgress_userId_ebookId_key" ON "EbookReadProgress"("userId", "ebookId");

-- CreateIndex
CREATE INDEX "EbookDailyStat_date_segment_idx" ON "EbookDailyStat"("date", "segment");

-- CreateIndex
CREATE UNIQUE INDEX "EbookDailyStat_ebookId_date_segment_key" ON "EbookDailyStat"("ebookId", "date", "segment");

-- CreateIndex
CREATE INDEX "UserEbookAllocation_userId_grantedPhase_idx" ON "UserEbookAllocation"("userId", "grantedPhase");

-- CreateIndex
CREATE UNIQUE INDEX "UserEbookAllocation_userId_ebookId_key" ON "UserEbookAllocation"("userId", "ebookId");

-- CreateIndex
CREATE INDEX "SupportTicket_status_updatedAt_idx" ON "SupportTicket"("status", "updatedAt");

-- CreateIndex
CREATE INDEX "SupportTicket_status_priority_lastMessageAt_idx" ON "SupportTicket"("status", "priority", "lastMessageAt");

-- CreateIndex
CREATE INDEX "SupportTicket_assignedToId_status_idx" ON "SupportTicket"("assignedToId", "status");

-- CreateIndex
CREATE INDEX "SupportTicket_category_status_idx" ON "SupportTicket"("category", "status");

-- CreateIndex
CREATE INDEX "SupportTicket_userId_createdAt_idx" ON "SupportTicket"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "SupportChatMessage_ticketId_createdAt_idx" ON "SupportChatMessage"("ticketId", "createdAt");

-- CreateIndex
CREATE INDEX "SupportChatMessage_ticketId_isInternal_createdAt_idx" ON "SupportChatMessage"("ticketId", "isInternal", "createdAt");

-- CreateIndex
CREATE INDEX "SupportChatMessage_roomUserId_createdAt_idx" ON "SupportChatMessage"("roomUserId", "createdAt");

-- CreateIndex
CREATE INDEX "AuditLog_actorId_createdAt_idx" ON "AuditLog"("actorId", "createdAt");

-- CreateIndex
CREATE INDEX "AuditLog_action_createdAt_idx" ON "AuditLog"("action", "createdAt");

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_promoBatchId_fkey" FOREIGN KEY ("promoBatchId") REFERENCES "PromoBatch"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_referredById_fkey" FOREIGN KEY ("referredById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_previewLinkId_fkey" FOREIGN KEY ("previewLinkId") REFERENCES "EbookPreviewLink"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BankAccount" ADD CONSTRAINT "BankAccount_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Wallet" ADD CONSTRAINT "Wallet_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MatrixCycle" ADD CONSTRAINT "MatrixCycle_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MatrixSlot" ADD CONSTRAINT "MatrixSlot_cycleId_fkey" FOREIGN KEY ("cycleId") REFERENCES "MatrixCycle"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MatrixSlot" ADD CONSTRAINT "MatrixSlot_parentSlotId_fkey" FOREIGN KEY ("parentSlotId") REFERENCES "MatrixSlot"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Deposit" ADD CONSTRAINT "Deposit_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Deposit" ADD CONSTRAINT "Deposit_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Withdrawal" ADD CONSTRAINT "Withdrawal_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Withdrawal" ADD CONSTRAINT "Withdrawal_firstCheckedById_fkey" FOREIGN KEY ("firstCheckedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Withdrawal" ADD CONSTRAINT "Withdrawal_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PromoBatch" ADD CONSTRAINT "PromoBatch_creatorId_fkey" FOREIGN KEY ("creatorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PromoBatch" ADD CONSTRAINT "PromoBatch_parentBatchId_fkey" FOREIGN KEY ("parentBatchId") REFERENCES "PromoBatch"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PromoBatch" ADD CONSTRAINT "PromoBatch_firstCheckedById_fkey" FOREIGN KEY ("firstCheckedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PromoBatch" ADD CONSTRAINT "PromoBatch_approvedById_fkey" FOREIGN KEY ("approvedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LedgerTransaction" ADD CONSTRAINT "LedgerTransaction_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EbookPreviewLink" ADD CONSTRAINT "EbookPreviewLink_ebookId_fkey" FOREIGN KEY ("ebookId") REFERENCES "Ebook"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EbookPreviewLink" ADD CONSTRAINT "EbookPreviewLink_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EbookReadProgress" ADD CONSTRAINT "EbookReadProgress_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EbookReadProgress" ADD CONSTRAINT "EbookReadProgress_ebookId_fkey" FOREIGN KEY ("ebookId") REFERENCES "Ebook"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EbookDailyStat" ADD CONSTRAINT "EbookDailyStat_ebookId_fkey" FOREIGN KEY ("ebookId") REFERENCES "Ebook"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserEbookAllocation" ADD CONSTRAINT "UserEbookAllocation_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserEbookAllocation" ADD CONSTRAINT "UserEbookAllocation_ebookId_fkey" FOREIGN KEY ("ebookId") REFERENCES "Ebook"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupportTicket" ADD CONSTRAINT "SupportTicket_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupportTicket" ADD CONSTRAINT "SupportTicket_assignedToId_fkey" FOREIGN KEY ("assignedToId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupportTicket" ADD CONSTRAINT "SupportTicket_resolvedById_fkey" FOREIGN KEY ("resolvedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupportChatMessage" ADD CONSTRAINT "SupportChatMessage_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "SupportTicket"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupportChatMessage" ADD CONSTRAINT "SupportChatMessage_roomUserId_fkey" FOREIGN KEY ("roomUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupportChatMessage" ADD CONSTRAINT "SupportChatMessage_senderId_fkey" FOREIGN KEY ("senderId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

