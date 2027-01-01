import {
  formatCycleStatusId,
  getEbookQuotaForStage,
} from "@/lib/dashboard-helpers";

export { formatCycleStatusId, getEbookQuotaForStage };

export interface DashboardData {
  user: {
    id: string;
    username: string;
    manualLoginId?: string | null;
    manualLoginCreatedAt?: string | null;
    email: string;
    contactEmail?: string | null;
    googleEmail?: string | null;
    googleLinkedAt?: string | null;
    profileCompletedAt?: string | null;
    nameChangedAt?: string | null;
    waVerifiedAt?: string | null;
    isBasicProfileComplete?: boolean;
    hasFinalUsername?: boolean;
    fullName: string;
    waNumber: string;
    city: string;
    role: string;
    referralCode: string;
    isWdFrozen: boolean;
    hasPassword?: boolean;
    hasGoogle?: boolean;
    termsVersion?: string | null;
    termsAcceptedAt?: string | null;
    notifLiveToastOptOut?: boolean;
    notifStarterOptOut?: boolean;
    createdAt?: string;
    referredBy: {
      username: string;
      fullName: string;
    } | null;
    referrals: Array<{
      id: string;
      username: string;
      fullName: string;
      city: string;
      createdAt: string;
      cycles: Array<{
        status: string;
        currentStage: number;
      }>;
    }>;
  };
  impersonatorId: string | null;
  paidReferralCount: number;
  starterCount: number;
  wallet: {
    referralBalance: number;
    cycleWithdrawableBalance: number;
    lockedStageBalance: number;
    consultantBalance: number;
    developerBalance?: number;
    totalWithdrawn: number;
  } | null;
  developerBreakdown?: {
    uniqueCodeTotal: number;
    wdFeeShareTotal: number;
    bankFeeTotal?: number;
  };
  gateway?: {
    wdBankFee: number;
    depositBankFee: number;
    disbursementEnabled: boolean;
    qrisEnabled: boolean;
    vaEnabled: boolean;
    isMockMode: boolean;
  };
  activeCycle: {
    cycleNumber: number;
    status: string;
    currentStage: number;
    stage1RefCount: number;
    stage2RefCount: number;
    stage3RefCount: number;
    prevStage3RefCount?: number | null;
    slots: Array<{
      stage: number;
      queueSeq?: number;
      qualifiedAt?: string;
      childrenCount: number;
      isFull: boolean;
      childSlots: Array<{
        id: string;
        userId: string;
        qualifiedAt: string;
        cycle: {
          status?: string;
          currentStage?: number;
          user: {
            username: string;
            fullName: string;
            city: string;
            isSuspended?: boolean;
            accountType?: "ORGANIC" | "PROMO";
          };
        };
      }>;
    }>;
  } | null;
  bankAccount: {
    bankName: string;
    accountNumber: string;
    accountHolderName: string;
    isLocked: boolean;
    wdCooldownUntil?: string | null;
  } | null;
  deposits: Array<{
    id: string;
    cycleNumber?: number;
    baseAmount?: number;
    activationFee?: number;
    bankFee?: number;
    uniqueCode?: number;
    totalAmount: number;
    paymentMethod?: string;
    provider?: string | null;
    externalId?: string | null;
    gatewayStatus?: string | null;
    gatewayBankCode?: string | null;
    gatewayPayCode?: string | null;
    gatewayExpiresAt?: string | null;
    gatewayPaidAt?: string | null;
    proofViewUrl?: string | null;
    status: string;
    rejectReason: string | null;
    createdAt: string;
    reviewedAt?: string | null;
  }>;
  withdrawals: Array<{
    id: string;
    sourceType: string;
    grossAmount: number;
    feeAmount: number;
    bankFee?: number;
    netAmount: number;
    maskedBankLabel?: string;
    status: string;
    provider?: string | null;
    externalId?: string | null;
    gatewayStatus?: string | null;
    gatewayFailureReason?: string | null;
    gatewayCompletedAt?: string | null;
    transferProofUrl?: string | null;
    rejectReason: string | null;
    createdAt?: string;
    reviewedAt?: string | null;
  }>;
  ledgerEntries?: Array<{
    id: string;
    type: string;
    bucket: string;
    amount: number;
    description: string;
    createdAt: string;
  }>;
  ebookCount: number;
  readLogs?: Array<{
    ebookId: string;
    title: string;
    lastPageReached: number;
    totalPages: number;
    maxPercent: number;
    lastReadAt: string;
  }>;
}
