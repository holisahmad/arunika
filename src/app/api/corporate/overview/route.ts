import { NextResponse } from "next/server";
import { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { sanitizeSettingsForRole } from "@/lib/corporate-helpers";
import { GLOBAL_FREEZE_KEYS } from "@/lib/critical-controls";
import { formatSystemControlLabel } from "@/lib/ui-labels";

export async function GET() {
  const auth = await requireRole([
    UserRole.COMPANY_MAIN,
    UserRole.ADMIN_MEMBER,
    UserRole.CONSULTANT,
    UserRole.DEVELOPER,
  ]);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const role = auth.session.role;

  // Konsultan: riwayat dana aktivasi Rp 50.000 + saldo konsultan
  if (role === UserRole.CONSULTANT) {
    const [wallet, activationLedger] = await Promise.all([
      prisma.wallet.findUnique({ where: { userId: auth.session.userId } }),
      prisma.ledgerTransaction.findMany({
        where: { userId: auth.session.userId, bucket: "CONSULTANT_BALANCE" },
        orderBy: { createdAt: "desc" },
        take: 100,
      }),
    ]);
    return NextResponse.json({
      role,
      consultantBalance: wallet?.consultantBalance ?? 0,
      totalWithdrawn: wallet?.totalWithdrawn ?? 0,
      activationLedger,
    });
  }

  const thirtyDaysAgo = new Date(Date.now() - 30 * 86_400_000);

  const [
    totalMembers,
    activeStageCounts,
    approvedDepositsAgg,
    wdPendingAgg,
    wdApprovedAgg,
    cityBreakdown,
    settings,
    newRegistrations30d,
    unpaidStarterReaders,
    depositSubmissions30d,
    depositApproved30d,
    previewAgg,
    previewApprovedDeposits,
    organicMembersCount,
    promoMembersCount,
    promoDepositsAgg,
    promoWdPendingAgg,
    promoWdApprovedAgg,
  ] = await Promise.all([
    prisma.user.count({ where: { role: UserRole.MEMBER } }),
    prisma.matrixCycle.groupBy({
      by: ["status"],
      _count: { _all: true },
    }),
    prisma.deposit.aggregate({
      where: { status: "APPROVED" },
      _sum: { baseAmount: true, activationFee: true, uniqueCode: true },
      _count: { _all: true },
    }),
    prisma.withdrawal.aggregate({
      where: { status: "PENDING" },
      _sum: { grossAmount: true },
      _count: { _all: true },
    }),
    prisma.withdrawal.aggregate({
      where: { status: "APPROVED" },
      _sum: { grossAmount: true, netAmount: true, feeAmount: true },
      _count: { _all: true },
    }),
    prisma.user.groupBy({
      by: ["city"],
      where: { role: UserRole.MEMBER },
      _count: { _all: true },
      orderBy: { _count: { city: "desc" } },
      take: 20,
    }),
    prisma.systemSetting.findMany(),
    prisma.user.count({
      where: { role: UserRole.MEMBER, createdAt: { gte: thirtyDaysAgo } },
    }),
    prisma.user.count({
      where: {
        role: UserRole.MEMBER,
        cycles: { some: { status: "REGISTERED_UNPAID" } },
        ebookReadProgress: { some: { isStarterSegment: true } },
      },
    }),
    prisma.deposit.count({ where: { createdAt: { gte: thirtyDaysAgo } } }),
    prisma.deposit.count({
      where: { status: "APPROVED", createdAt: { gte: thirtyDaysAgo } },
    }),
    prisma.ebookPreviewLink.aggregate({
      _sum: {
        viewsCount: true,
        ctaClickCount: true,
        registrationsCount: true,
      },
    }),
    prisma.deposit.count({
      where: {
        status: "APPROVED",
        user: { sourceChannel: "EBOOK_PREVIEW" },
      },
    }),
    prisma.user.count({ where: { role: UserRole.MEMBER, accountType: "ORGANIC" } }),
    prisma.user.count({ where: { role: UserRole.MEMBER, accountType: "PROMO" } }),
    prisma.deposit.aggregate({
      where: { status: "APPROVED", fundingSource: "COMPANY_PROMO" },
      _sum: { baseAmount: true },
      _count: { _all: true },
    }),
    prisma.withdrawal.aggregate({
      where: { status: "PENDING", promoBatchId: { not: null } },
      _sum: { grossAmount: true },
      _count: { _all: true },
    }),
    prisma.withdrawal.aggregate({
      where: { status: "APPROVED", promoBatchId: { not: null } },
      _sum: { grossAmount: true, feeAmount: true },
      _count: { _all: true },
    }),
  ]);

  const totalCompanyGrossInflow = approvedDepositsAgg._sum.baseAmount ?? 0;
  const totalWdApproved = wdApprovedAgg._sum.grossAmount ?? 0;
  const totalWdAdminFee = wdApprovedAgg._sum.feeAmount ?? 0;
  const wdCompanySharePct = Number(
    settings.find((s) => s.key === "WD_COMPANY_SHARE_PERCENT")?.value ?? 80
  );
  const companyWdFeeIncome = Math.round(
    (totalWdAdminFee * wdCompanySharePct) / 100
  );
  const developerWdFeeIncome = totalWdAdminFee - companyWdFeeIncome;
  const netCompanyRemaining = Math.max(
    0,
    totalCompanyGrossInflow + companyWdFeeIncome - totalWdApproved
  );

  const promoGrossInflow = promoDepositsAgg._sum.baseAmount ?? 0;
  const promoWdApproved = promoWdApprovedAgg._sum.grossAmount ?? 0;
  const promoWdAdminFee = promoWdApprovedAgg._sum.feeAmount ?? 0;
  const promoCompanyWdFeeIncome = Math.round(
    (promoWdAdminFee * wdCompanySharePct) / 100
  );
  const promoNetRemaining = Math.max(
    0,
    promoGrossInflow + promoCompanyWdFeeIncome - promoWdApproved
  );

  const segmentBreakdown = {
    global: {
      totalMembers,
      approvedDepositCount: approvedDepositsAgg._count._all,
      totalCompanyInflow: totalCompanyGrossInflow,
      companyWdFeeIncome,
      totalWdRequested: wdPendingAgg._sum.grossAmount ?? 0,
      pendingWdCount: wdPendingAgg._count._all,
      totalWdApproved,
      netCompanyRemaining,
    },
    organic: {
      totalMembers: organicMembersCount,
      approvedDepositCount: Math.max(
        0,
        approvedDepositsAgg._count._all - promoDepositsAgg._count._all
      ),
      totalCompanyInflow: Math.max(0, totalCompanyGrossInflow - promoGrossInflow),
      companyWdFeeIncome: Math.max(0, companyWdFeeIncome - promoCompanyWdFeeIncome),
      totalWdRequested: Math.max(
        0,
        (wdPendingAgg._sum.grossAmount ?? 0) - (promoWdPendingAgg._sum.grossAmount ?? 0)
      ),
      pendingWdCount: Math.max(
        0,
        wdPendingAgg._count._all - promoWdPendingAgg._count._all
      ),
      totalWdApproved: Math.max(0, totalWdApproved - promoWdApproved),
      netCompanyRemaining: Math.max(
        0,
        totalCompanyGrossInflow -
          promoGrossInflow +
          (companyWdFeeIncome - promoCompanyWdFeeIncome) -
          (totalWdApproved - promoWdApproved)
      ),
    },
    promo: {
      totalMembers: promoMembersCount,
      approvedDepositCount: promoDepositsAgg._count._all,
      totalCompanyInflow: promoGrossInflow,
      companyWdFeeIncome: promoCompanyWdFeeIncome,
      totalWdRequested: promoWdPendingAgg._sum.grossAmount ?? 0,
      pendingWdCount: promoWdPendingAgg._count._all,
      totalWdApproved: promoWdApproved,
      netCompanyRemaining: promoNetRemaining,
    },
  };

  // Banner pembekuan aktif: query audit ringan hanya bila ada kontrol pembekuan aktif
  const activeFreezeKeys = GLOBAL_FREEZE_KEYS.filter(
    (k) => settings.find((s) => s.key === k)?.value === "true"
  );
  let activeFreezes: Array<{
    key: string;
    label: string;
    since: string | null;
    actorUsername: string | null;
    reason: string | null;
  }> = [];

  if (activeFreezeKeys.length > 0) {
    const freezeLogs = await prisma.auditLog.findMany({
      where: {
        action: { in: activeFreezeKeys.map((k) => `SETTING_${k}`) },
      },
      orderBy: { createdAt: "desc" },
      take: 24,
      select: {
        action: true,
        metadataJson: true,
        createdAt: true,
        actor: { select: { username: true } },
      },
    });

    activeFreezes = activeFreezeKeys.map((key) => {
      const actionName = `SETTING_${key}`;
      const logsForKey = freezeLogs.filter((l) => l.action === actionName);
      const matched =
        logsForKey.find((l) => {
          if (!l.metadataJson) return false;
          try {
            const parsed = JSON.parse(l.metadataJson) as { newValue?: string };
            return parsed.newValue === "true";
          } catch {
            return false;
          }
        }) ?? logsForKey[0];

      let reason: string | null = null;
      if (matched?.metadataJson) {
        try {
          const parsed = JSON.parse(matched.metadataJson) as { reason?: string };
          if (typeof parsed.reason === "string" && parsed.reason.trim()) {
            reason = parsed.reason.trim();
          }
        } catch {
          reason = null;
        }
      }

      return {
        key,
        label: formatSystemControlLabel(key),
        since: matched ? matched.createdAt.toISOString() : null,
        actorUsername: matched?.actor?.username ?? null,
        reason,
      };
    });
  }

  // ATURAN WAJIB: COMPANY_MAIN tidak boleh menerima activationFee, uniqueCode, atau rincian developerFee!
  const basePayload = {
    role,
    currentActorId: auth.session.userId,
    totalMembers,
    approvedDepositCount: approvedDepositsAgg._count._all,
    cycleStatusBreakdown: activeStageCounts.map((s) => ({
      status: s.status,
      count: s._count._all,
    })),
    totalCompanyInflow: totalCompanyGrossInflow,
    companyWdFeeIncome,
    totalWdRequested: wdPendingAgg._sum.grossAmount ?? 0,
    pendingWdCount: wdPendingAgg._count._all,
    totalWdApproved,
    netCompanyRemaining,
    segmentBreakdown,
    cityBreakdown: cityBreakdown.map((c) => ({
      city: c.city,
      count: c._count._all,
    })),
    activeFreezes,
    funnelSummary: {
      newRegistrations30d,
      unpaidStarterReaders,
      depositSubmissions30d,
      depositApproved30d,
      previewViews: previewAgg._sum.viewsCount ?? 0,
      previewCtaClicks: previewAgg._sum.ctaClickCount ?? 0,
      previewRegistrations: previewAgg._sum.registrationsCount ?? 0,
      previewApprovedDeposits,
    },
  };

  if (role === UserRole.COMPANY_MAIN) {
    return NextResponse.json(basePayload);
  }

  // ADMIN_MEMBER & DEVELOPER
  const [recentAuditLogs, devWallet, devWdBreakdown, devLedgerBreakdown] =
    role === UserRole.DEVELOPER
      ? await Promise.all([
          prisma.auditLog.findMany({
            orderBy: { createdAt: "desc" },
            take: 50,
            include: { actor: { select: { username: true, role: true } } },
          }),
          prisma.wallet.findUnique({
            where: { userId: auth.session.userId },
            select: { developerBalance: true },
          }),
          prisma.withdrawal.groupBy({
            by: ["status"],
            where: { sourceType: "DEVELOPER" },
            _sum: { grossAmount: true },
          }),
          prisma.ledgerTransaction.groupBy({
            by: ["bucket"],
            where: {
              userId: auth.session.userId,
              bucket: {
                in: ["UNIQUE_CODE_POOL", "DEVELOPER_FEE", "DEVELOPER_BANK_FEE"],
              },
              amount: { gt: 0 },
            },
            _sum: { amount: true },
          }),
        ])
      : [[], null, [], []];

  // Sumber kebenaran historis disamakan dengan akun Developer (/api/member/dashboard)
  // dari ledger UNIQUE_CODE_POOL & DEVELOPER_FEE agar selalu konsisten dengan Saldo Pengembang.
  const totalUniqueCode =
    devLedgerBreakdown.find((r) => r.bucket === "UNIQUE_CODE_POOL")?._sum
      .amount ?? 0;
  const developerWdFeeLedger =
    devLedgerBreakdown.find((r) => r.bucket === "DEVELOPER_FEE")?._sum
      .amount ?? developerWdFeeIncome;
  const developerBankFeeIncome =
    devLedgerBreakdown.find((r) => r.bucket === "DEVELOPER_BANK_FEE")?._sum
      .amount ?? 0;
  const totalDeveloperIncome =
    totalUniqueCode + developerWdFeeLedger + developerBankFeeIncome;
  const developerPendingWd =
    devWdBreakdown.find((r) => r.status === "PENDING")?._sum.grossAmount ?? 0;
  const developerWithdrawnTotal =
    devWdBreakdown.find((r) => r.status === "APPROVED")?._sum.grossAmount ?? 0;

  return NextResponse.json({
    ...basePayload,
    settings: sanitizeSettingsForRole(role, settings),
    ...(role === UserRole.DEVELOPER
      ? {
          developerMetrics: {
            totalActivationFee: approvedDepositsAgg._sum.activationFee ?? 0,
            totalUniqueCode,
            developerWdFeeIncome: developerWdFeeLedger,
            developerBankFeeIncome,
            wdDeveloperSharePercent: 100 - wdCompanySharePct,
            totalDeveloperIncome,
            developerAvailableBalance: devWallet?.developerBalance ?? 0,
            developerPendingWd,
            developerWithdrawnTotal,
          },
          recentAuditLogs,
        }
      : {}),
  });
}
