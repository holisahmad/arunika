import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "@/lib/auth";
import { maskAccountNumber } from "@/lib/dashboard-helpers";
import { maskBankSnapshot } from "@/lib/deposit-invoice";
import { getGatewayRuntimeConfig } from "@/lib/payment-gateway";
import {
  hasFinalReferralUsername,
  isBasicProfileComplete,
} from "@/lib/auth-helpers";

export async function GET() {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: "Sesi Anda telah berakhir. Silakan login kembali." }, { status: 401 });
  }
  if (session.mustChangePassword) {
    return NextResponse.json(
      {
        error: "Anda wajib membuat password baru terlebih dahulu.",
        mustChangePassword: true,
      },
      { status: 403 }
    );
  }

  const [
    user,
    paidReferralCount,
    wallet,
    cycles,
    bankAccount,
    deposits,
    withdrawals,
    ledgerEntries,
    ebookCount,
    starterCount,
    readLogs,
  ] = await Promise.all([
    prisma.user.findUnique({
      where: { id: session.userId },
      select: {
        id: true,
        username: true,
        manualLoginId: true,
        manualLoginCreatedAt: true,
        email: true,
        contactEmail: true,
        googleEmail: true,
        googleLinkedAt: true,
        profileCompletedAt: true,
        nameChangedAt: true,
        waVerifiedAt: true,
        fullName: true,
        waNumber: true,
        city: true,
        role: true,
        referralCode: true,
        isWdFrozen: true,
        isSuspended: true,
        passwordHash: true,
        googleId: true,
        termsVersion: true,
        termsAcceptedAt: true,
        notifLiveToastOptOut: true,
        notifStarterOptOut: true,
        createdAt: true,
        referredBy: {
          select: { username: true, fullName: true },
        },
        referrals: {
          orderBy: { createdAt: "desc" },
          take: 25,
          select: {
            id: true,
            username: true,
            fullName: true,
            city: true,
            createdAt: true,
            cycles: {
              orderBy: { cycleNumber: "desc" },
              take: 1,
              select: { status: true, currentStage: true },
            },
          },
        },
      },
    }),
    prisma.user.count({
      where: {
        referredById: session.userId,
        cycles: { some: { status: { not: "REGISTERED_UNPAID" } } },
      },
    }),
    prisma.wallet.findUnique({
      where: { userId: session.userId },
      select: {
        referralBalance: true,
        cycleWithdrawableBalance: true,
        lockedStageBalance: true,
        consultantBalance: true,
        developerBalance: true,
        totalWithdrawn: true,
      },
    }),
    prisma.matrixCycle.findMany({
      where: { userId: session.userId },
      orderBy: { cycleNumber: "desc" },
      take: 2,
      select: {
        cycleNumber: true,
        status: true,
        currentStage: true,
        stage1RefCount: true,
        stage2RefCount: true,
        stage3RefCount: true,
        slots: {
          orderBy: { stage: "asc" },
          select: {
            stage: true,
            queueSeq: true,
            qualifiedAt: true,
            childrenCount: true,
            isFull: true,
            childSlots: {
              select: {
                id: true,
                userId: true,
                qualifiedAt: true,
                cycle: {
                  select: {
                    status: true,
                    currentStage: true,
                    user: {
                      select: {
                        username: true,
                        fullName: true,
                        city: true,
                        isSuspended: true,
                        accountType: true,
                      },
                    },
                  },
                },
              },
              orderBy: [{ qualifiedAt: "asc" }, { queueSeq: "asc" }],
            },
          },
        },
      },
    }),
    prisma.bankAccount.findUnique({
      where: { userId: session.userId },
      select: {
        bankName: true,
        accountNumber: true,
        accountHolderName: true,
        isLocked: true,
        wdCooldownUntil: true,
      },
    }),
    // Select eksplisit kolom deposit yang aman
    prisma.deposit.findMany({
      where: { userId: session.userId },
      orderBy: { createdAt: "desc" },
      take: 25,
      select: {
        id: true,
        cycleNumber: true,
        baseAmount: true,
        activationFee: true,
        bankFee: true,
        uniqueCode: true,
        totalAmount: true,
        paymentMethod: true,
        provider: true,
        externalId: true,
        gatewayStatus: true,
        gatewayBankCode: true,
        gatewayPayCode: true,
        gatewayExpiresAt: true,
        gatewayPaidAt: true,
        status: true,
        rejectReason: true,
        createdAt: true,
        reviewedAt: true,
      },
    }),
    // Select eksplisit kolom WD yang aman
    prisma.withdrawal.findMany({
      where: { userId: session.userId },
      orderBy: { createdAt: "desc" },
      take: 25,
      select: {
        id: true,
        sourceType: true,
        grossAmount: true,
        feeAmount: true,
        bankFee: true,
        netAmount: true,
        bankSnapshotJson: true,
        status: true,
        provider: true,
        externalId: true,
        gatewayStatus: true,
        gatewayFailureReason: true,
        gatewayCompletedAt: true,
        transferProofUrl: true,
        rejectReason: true,
        createdAt: true,
        reviewedAt: true,
      },
    }),
    prisma.ledgerTransaction.findMany({
      where: { userId: session.userId },
      orderBy: { createdAt: "desc" },
      take: 20,
      select: {
        id: true,
        type: true,
        bucket: true,
        amount: true,
        description: true,
        createdAt: true,
      },
    }),
    prisma.userEbookAllocation.count({ where: { userId: session.userId } }),
    prisma.ebook.count({ where: { isStarter: true, isActive: true } }),
    prisma.ebookReadProgress.findMany({
      where: { userId: session.userId, ebook: { isActive: true } },
      orderBy: { lastReadAt: "desc" },
      take: 3,
      select: {
        ebookId: true,
        maxPageReached: true,
        totalPages: true,
        maxPercent: true,
        lastReadAt: true,
        ebook: { select: { title: true } },
      },
    }),
  ]);

  if (!user || user.isSuspended) {
    return NextResponse.json(
      { error: "Akun tidak ditemukan atau sedang ditangguhkan sementara." },
      { status: 403 }
    );
  }

  const { passwordHash, googleId, ...safeUser } = user;
  const isDeveloper = user.role === "DEVELOPER";

  const gatewayCfg = await getGatewayRuntimeConfig();

  let developerBreakdown:
    | {
        uniqueCodeTotal: number;
        wdFeeShareTotal: number;
        bankFeeTotal: number;
      }
    | undefined;
  if (isDeveloper) {
    const devAgg = await prisma.ledgerTransaction.groupBy({
      by: ["bucket"],
      where: {
        userId: session.userId,
        bucket: {
          in: ["UNIQUE_CODE_POOL", "DEVELOPER_FEE", "DEVELOPER_BANK_FEE"],
        },
        amount: { gt: 0 },
      },
      _sum: { amount: true },
    });
    developerBreakdown = {
      uniqueCodeTotal:
        devAgg.find((r) => r.bucket === "UNIQUE_CODE_POOL")?._sum.amount ?? 0,
      wdFeeShareTotal:
        devAgg.find((r) => r.bucket === "DEVELOPER_FEE")?._sum.amount ?? 0,
      bankFeeTotal:
        devAgg.find((r) => r.bucket === "DEVELOPER_BANK_FEE")?._sum.amount ?? 0,
    };
  }

  const safeWallet = wallet
    ? {
        referralBalance: wallet.referralBalance,
        cycleWithdrawableBalance: wallet.cycleWithdrawableBalance,
        lockedStageBalance: wallet.lockedStageBalance,
        consultantBalance: wallet.consultantBalance,
        ...(isDeveloper ? { developerBalance: wallet.developerBalance } : {}),
        totalWithdrawn: wallet.totalWithdrawn,
      }
    : null;

  return NextResponse.json({
    user: {
      ...safeUser,
      hasPassword: Boolean(passwordHash),
      hasGoogle: Boolean(googleId),
      hasFinalUsername: hasFinalReferralUsername({
        manualLoginId: user.manualLoginId,
        passwordHash,
        googleId,
      }),
      isBasicProfileComplete: isBasicProfileComplete({
        fullName: user.fullName,
        waNumber: user.waNumber,
        city: user.city,
        termsVersion: user.termsVersion,
        termsAcceptedAt: user.termsAcceptedAt,
      }),
    },
    impersonatorId: session.impersonatorId || null,
    paidReferralCount,
    starterCount: Math.min(2, starterCount),
    wallet: safeWallet,
    gateway: {
      wdBankFee: gatewayCfg.wdBankFee,
      depositBankFee: gatewayCfg.depositBankFee,
      disbursementEnabled: gatewayCfg.disbursementEnabled,
      qrisEnabled: gatewayCfg.qrisEnabled,
      vaEnabled: gatewayCfg.vaEnabled,
      isMockMode: gatewayCfg.isMockMode,
    },
    ...(developerBreakdown ? { developerBreakdown } : {}),
    activeCycle: cycles[0]
      ? {
          ...cycles[0],
          prevStage3RefCount:
            cycles[1]?.status === "STAGE_3_COMPLETED"
              ? cycles[1].stage3RefCount
              : null,
        }
      : null,
    bankAccount: bankAccount
      ? {
          bankName: bankAccount.bankName,
          accountNumber: maskAccountNumber(bankAccount.accountNumber),
          accountHolderName: bankAccount.accountHolderName,
          isLocked: bankAccount.isLocked,
          wdCooldownUntil: bankAccount.wdCooldownUntil
            ? bankAccount.wdCooldownUntil.toISOString()
            : null,
        }
      : null,
    deposits,
    withdrawals: withdrawals.map((w) => ({
      id: w.id,
      sourceType: w.sourceType,
      grossAmount: w.grossAmount,
      feeAmount: w.feeAmount,
      bankFee: w.bankFee,
      netAmount: w.netAmount,
      maskedBankLabel: maskBankSnapshot(w.bankSnapshotJson),
      status: w.status,
      provider: w.provider,
      externalId: w.externalId,
      gatewayStatus: w.gatewayStatus,
      gatewayFailureReason: w.gatewayFailureReason,
      gatewayCompletedAt: w.gatewayCompletedAt,
      transferProofUrl: w.transferProofUrl,
      rejectReason: w.rejectReason,
      createdAt: w.createdAt,
      reviewedAt: w.reviewedAt,
    })),
    ledgerEntries,
    ebookCount,
    readLogs: readLogs.map((r) => ({
      ebookId: r.ebookId,
      title: r.ebook.title,
      lastPageReached: r.maxPageReached,
      totalPages: r.totalPages,
      maxPercent: r.maxPercent,
      lastReadAt: r.lastReadAt.toISOString(),
    })),
  });
}
