import { NextResponse } from "next/server";
import { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { maskBankSnapshot } from "@/lib/deposit-invoice";
import { isBankCooldownActive } from "@/lib/admin-assistance";
import {
  buildFinanceCsv,
  canApproveFinanceQueue,
  classifyQueueAgeBucket,
  computeFinanceReconciliation,
  FinanceCsvRow,
  FinancePeriod,
  isLargeFinanceAmount,
  resolveFinancePeriodRange,
} from "@/lib/finance-helpers";
import { RiskSignalBadge, requiresMakerChecker } from "@/lib/anti-fraud";
import {
  getDepositRiskSignals,
  getWithdrawalRiskSignals,
  loadQueueRiskContext,
} from "@/lib/anti-fraud-server";
import {
  REAL_BANK_CASH_SNAPSHOT_KEY,
  evaluateCashCoverageRatio,
  evaluatePromoQueueShare,
  evaluateSnapshotFreshness,
  parseRealBankSnapshot,
} from "@/lib/cash-health";

export async function GET(request: Request) {
  const auth = await requireRole([
    UserRole.COMPANY_MAIN,
    UserRole.ADMIN_MEMBER,
    UserRole.DEVELOPER,
  ]);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const role = auth.session.role;
  const isDeveloper = role === UserRole.DEVELOPER;
  const isCompanyMain = role === UserRole.COMPANY_MAIN;
  const canApprove = canApproveFinanceQueue(role);

  const { searchParams } = new URL(request.url);
  const period = (searchParams.get("period") || "30d") as FinancePeriod;
  const fromStr = searchParams.get("from");
  const toStr = searchParams.get("to");
  const kindFilter = searchParams.get("kind") || "ALL"; // ALL | DEPOSIT | WITHDRAWAL
  const statusFilter = searchParams.get("status") || "PENDING"; // ALL | PENDING | APPROVED | REJECTED
  const sourceFilter = searchParams.get("source") || "ALL";
  const q = (searchParams.get("q") || "").trim().toLowerCase();
  const sortOrder = searchParams.get("sort") === "newest" ? "newest" : "oldest";
  const page = Math.max(1, Number.parseInt(searchParams.get("page") || "1", 10) || 1);
  const limit = Math.min(50, Math.max(5, Number.parseInt(searchParams.get("limit") || "20", 10) || 20));
  const exportMode = searchParams.get("export") === "csv";

  const { start, end, label: periodLabel } = resolveFinancePeriodRange(
    period,
    fromStr,
    toStr
  );

  const dateWhere =
    start && end ? { createdAt: { gte: start, lte: end } } : {};

  const [
    depAggAll,
    wdAggAll,
    settings,
    walletAgg,
    negativeWalletsCount,
    ledgerGroup,
    periodDeposits,
    periodWithdrawals,
    pendingDepositsAll,
    pendingWithdrawalsAll,
    pendingDepAllAgg,
    pendingWdAllAgg,
    cooldownBanksCount,
    totalStage1OpenSlots,
    promoStage1OpenSlots,
    pendingWdNonDevAgg,
  ] = await Promise.all([
    prisma.deposit.groupBy({
      by: ["status"],
      where: dateWhere,
      _sum: {
        totalAmount: true,
        baseAmount: true,
        activationFee: true,
        bankFee: true,
        uniqueCode: true,
      },
      _count: { _all: true },
    }),
    prisma.withdrawal.groupBy({
      by: ["status"],
      where: dateWhere,
      _sum: {
        grossAmount: true,
        feeAmount: true,
        bankFee: true,
        netAmount: true,
      },
      _count: { _all: true },
    }),
    prisma.systemSetting.findMany({
      where: {
        key: {
          in: [
            "WD_COMPANY_SHARE_PERCENT",
            "WD_DEVELOPER_SHARE_PERCENT",
            REAL_BANK_CASH_SNAPSHOT_KEY,
          ],
        },
      },
    }),
    prisma.wallet.aggregate({
      _sum: {
        referralBalance: true,
        cycleWithdrawableBalance: true,
        lockedStageBalance: true,
        consultantBalance: true,
        developerBalance: true,
      },
    }),
    prisma.wallet.count({
      where: {
        OR: [
          { referralBalance: { lt: 0 } },
          { cycleWithdrawableBalance: { lt: 0 } },
          { lockedStageBalance: { lt: 0 } },
          { consultantBalance: { lt: 0 } },
          { developerBalance: { lt: 0 } },
        ],
      },
    }),
    prisma.ledgerTransaction.groupBy({
      by: ["bucket"],
      where: {
        type: { not: "DEVELOPER_BACKFILL_INITIAL" },
      },
      _sum: { amount: true },
    }),
    prisma.deposit.findMany({
      where: {
        ...dateWhere,
        ...(statusFilter !== "ALL"
          ? { status: statusFilter as "PENDING" | "APPROVED" | "REJECTED" }
          : {}),
      },
      orderBy: { createdAt: sortOrder === "newest" ? "desc" : "asc" },
      take: 300,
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
        gatewayStatus: true,
        proofImageUrl: canApprove,
        proofHash: canApprove,
        status: true,
        rejectReason: true,
        createdAt: true,
        reviewedAt: true,
        user: {
          select: {
            id: true,
            username: true,
            fullName: true,
            city: true,
          },
        },
      },
    }),
    prisma.withdrawal.findMany({
      where: {
        ...dateWhere,
        ...(statusFilter !== "ALL"
          ? { status: statusFilter as "PENDING" | "APPROVED" | "REJECTED" }
          : {}),
        ...(sourceFilter !== "ALL"
          ? {
              sourceType: sourceFilter as
                | "REFERRAL"
                | "CYCLE"
                | "CONSULTANT"
                | "DEVELOPER",
            }
          : {}),
      },
      orderBy: { createdAt: sortOrder === "newest" ? "desc" : "asc" },
      take: 300,
      select: {
        id: true,
        sourceType: true,
        grossAmount: true,
        feePercent: true,
        feeAmount: true,
        bankFee: true,
        netAmount: true,
        bankSnapshotJson: true,
        status: true,
        provider: true,
        gatewayStatus: true,
        rejectReason: true,
        firstCheckedById: true,
        firstCheckedAt: true,
        firstCheckedBy: { select: { username: true } },
        createdAt: true,
        reviewedAt: true,
        user: {
          select: {
            id: true,
            username: true,
            fullName: true,
            city: true,
            createdAt: true,
            bankAccount: {
              select: { wdCooldownUntil: true },
            },
          },
        },
      },
    }),
    prisma.deposit.findMany({
      where: { status: "PENDING" },
      orderBy: { createdAt: "asc" },
      take: 300,
      select: {
        id: true,
        totalAmount: true,
        createdAt: true,
        user: { select: { username: true } },
      },
    }),
    prisma.withdrawal.findMany({
      where: { status: "PENDING" },
      orderBy: { createdAt: "asc" },
      take: 300,
      select: {
        id: true,
        grossAmount: true,
        createdAt: true,
        user: { select: { username: true } },
      },
    }),
    prisma.deposit.aggregate({
      where: { status: "PENDING" },
      _count: { _all: true },
    }),
    prisma.withdrawal.aggregate({
      where: { status: "PENDING" },
      _count: { _all: true },
      _sum: { grossAmount: true },
    }),
    prisma.bankAccount.count({
      where: { wdCooldownUntil: { gt: new Date() } },
    }),
    prisma.matrixSlot.count({ where: { stage: 1, isFull: false } }),
    prisma.matrixSlot.count({
      where: {
        stage: 1,
        isFull: false,
        cycle: { user: { accountType: "PROMO" } },
      },
    }),
    prisma.withdrawal.aggregate({
      where: { status: "PENDING", sourceType: { not: "DEVELOPER" } },
      _sum: { grossAmount: true },
    }),
  ]);

  const depApproved = depAggAll.find((r) => r.status === "APPROVED");
  const depPending = depAggAll.find((r) => r.status === "PENDING");
  const depRejected = depAggAll.find((r) => r.status === "REJECTED");

  const wdApproved = wdAggAll.find((r) => r.status === "APPROVED");
  const wdPending = wdAggAll.find((r) => r.status === "PENDING");
  const wdRejected = wdAggAll.find((r) => r.status === "REJECTED");

  const wdCompanySharePct = Number(
    settings.find((s) => s.key === "WD_COMPANY_SHARE_PERCENT")?.value ?? 80
  );

  // Hitung rekonsiliasi dari data nyata DB
  const walletSumTotal =
    (walletAgg._sum.referralBalance ?? 0) +
    (walletAgg._sum.cycleWithdrawableBalance ?? 0) +
    (walletAgg._sum.lockedStageBalance ?? 0) +
    (walletAgg._sum.consultantBalance ?? 0) +
    (walletAgg._sum.developerBalance ?? 0);

  const walletBuckets = new Set([
    "REFERRAL_BALANCE",
    "CYCLE_WITHDRAWABLE",
    "LOCKED_STAGE",
    "CONSULTANT_BALANCE",
    "DEVELOPER_BALANCE",
    "UNIQUE_CODE_POOL",
    "DEVELOPER_FEE",
    "DEVELOPER_BANK_FEE",
    "PROMO_RETURN",
  ]);
  const ledgerNetSumTotal = ledgerGroup
    .filter((l) => walletBuckets.has(l.bucket))
    .reduce((acc, l) => acc + (l._sum.amount ?? 0), 0);

  const rec = computeFinanceReconciliation({
    depositApprovedTotal: depApproved?._sum.totalAmount ?? 0,
    depositBaseTotal: depApproved?._sum.baseAmount ?? 0,
    depositActivationTotal: depApproved?._sum.activationFee ?? 0,
    depositBankFeeTotal: depApproved?._sum.bankFee ?? 0,
    depositUniqueCodeTotal: depApproved?._sum.uniqueCode ?? 0,
    wdApprovedGross: wdApproved?._sum.grossAmount ?? 0,
    wdApprovedFee: wdApproved?._sum.feeAmount ?? 0,
    wdApprovedBankFee: wdApproved?._sum.bankFee ?? 0,
    wdApprovedNet: wdApproved?._sum.netAmount ?? 0,
    wdCompanySharePct,
    walletSumTotal,
    ledgerNetSumTotal,
    negativeWalletCount: negativeWalletsCount,
  });

  // Gabung antrean deposit & WD sesuai filter
  const now = new Date();
  const queueItems: Array<{
    kind: "DEPOSIT" | "WITHDRAWAL";
    id: string;
    createdAt: string;
    reviewedAt: string | null;
    status: string;
    rejectReason: string | null;
    username: string;
    fullName: string;
    city: string;
    sourceOrMethod: string;
    provider?: string | null;
    gatewayStatus?: string | null;
    grossAmount: number;
    feeAmount: number;
    bankFee?: number;
    netAmount: number;
    maskedBankLabel?: string;
    proofImageUrl?: string | null;
    ageBucket: string;
    ageLabel: string;
    isStale: boolean;
    isLargeAmount: boolean;
    hasCooldownActive: boolean;
    baseAmount?: number;
    activationFee?: number;
    uniqueCode?: number;
    requiresSecondApproval?: boolean;
    firstCheckedById?: string | null;
    firstCheckedAt?: string | null;
    firstCheckedByUsername?: string | null;
    riskSignals?: RiskSignalBadge[];
  }> = [];

  const riskCtx = canApprove
    ? await loadQueueRiskContext({
        userIds: [
          ...periodDeposits.map((d) => d.user.id),
          ...periodWithdrawals.map((w) => w.user.id),
        ],
        depositIdsWithHash: periodDeposits.map((d) => ({
          id: d.id,
          proofHash: d.proofHash ?? null,
        })),
      })
    : null;

  if (kindFilter === "ALL" || kindFilter === "DEPOSIT") {
    for (const d of periodDeposits) {
      if (sourceFilter !== "ALL" && d.paymentMethod !== sourceFilter) continue;
      if (
        q &&
        !d.user.username.toLowerCase().includes(q) &&
        !d.user.fullName.toLowerCase().includes(q) &&
        !d.user.city.toLowerCase().includes(q)
      ) {
        continue;
      }
      const age = classifyQueueAgeBucket(d.createdAt, now);
      const shownGross = isCompanyMain ? d.baseAmount : d.totalAmount;
      queueItems.push({
        kind: "DEPOSIT",
        id: d.id,
        createdAt: d.createdAt.toISOString(),
        reviewedAt: d.reviewedAt ? d.reviewedAt.toISOString() : null,
        status: d.status,
        rejectReason: d.rejectReason,
        username: d.user.username,
        fullName: d.user.fullName,
        city: d.user.city,
        sourceOrMethod: d.paymentMethod,
        provider: d.provider,
        gatewayStatus: d.gatewayStatus,
        grossAmount: shownGross,
        feeAmount: 0,
        bankFee: isCompanyMain ? 0 : d.bankFee,
        netAmount: shownGross,
        proofImageUrl: canApprove ? d.proofImageUrl : null,
        ageBucket: age.bucket,
        ageLabel: age.label,
        isStale: d.status === "PENDING" && age.isStale,
        isLargeAmount: isLargeFinanceAmount("DEPOSIT", d.totalAmount),
        hasCooldownActive: false,
        ...(riskCtx
          ? { riskSignals: getDepositRiskSignals(riskCtx, d.id, d.user.id) }
          : {}),
        ...(isDeveloper
          ? {
              baseAmount: d.baseAmount,
              activationFee: d.activationFee,
              uniqueCode: d.uniqueCode,
            }
          : {}),
      });
    }
  }

  if (kindFilter === "ALL" || kindFilter === "WITHDRAWAL") {
    for (const w of periodWithdrawals) {
      if (isCompanyMain && w.sourceType === "DEVELOPER") continue;
      if (
        q &&
        !w.user.username.toLowerCase().includes(q) &&
        !w.user.fullName.toLowerCase().includes(q) &&
        !w.user.city.toLowerCase().includes(q)
      ) {
        continue;
      }
      const age = classifyQueueAgeBucket(w.createdAt, now);
      queueItems.push({
        kind: "WITHDRAWAL",
        id: w.id,
        createdAt: w.createdAt.toISOString(),
        reviewedAt: w.reviewedAt ? w.reviewedAt.toISOString() : null,
        status: w.status,
        rejectReason: w.rejectReason,
        username: w.user.username,
        fullName: w.user.fullName,
        city: w.user.city,
        sourceOrMethod: w.sourceType,
        provider: w.provider,
        gatewayStatus: w.gatewayStatus,
        grossAmount: w.grossAmount,
        feeAmount: w.feeAmount,
        bankFee: w.bankFee,
        netAmount: w.netAmount,
        maskedBankLabel: maskBankSnapshot(w.bankSnapshotJson),
        ageBucket: age.bucket,
        ageLabel: age.label,
        isStale: w.status === "PENDING" && age.isStale,
        isLargeAmount: isLargeFinanceAmount("WITHDRAWAL", w.grossAmount),
        hasCooldownActive: isBankCooldownActive(w.user.bankAccount?.wdCooldownUntil),
        requiresSecondApproval: requiresMakerChecker(w.grossAmount),
        firstCheckedById: w.firstCheckedById ?? null,
        firstCheckedAt: w.firstCheckedAt ? w.firstCheckedAt.toISOString() : null,
        firstCheckedByUsername: w.firstCheckedBy?.username ?? null,
        ...(riskCtx
          ? {
              riskSignals: getWithdrawalRiskSignals(riskCtx, {
                userId: w.user.id,
                grossAmount: w.grossAmount,
                userCreatedAt: w.user.createdAt,
                status: w.status,
              }),
            }
          : {}),
      });
    }
  }

  queueItems.sort((a, b) => {
    const ta = new Date(a.createdAt).getTime();
    const tb = new Date(b.createdAt).getTime();
    return sortOrder === "newest" ? tb - ta : ta - tb;
  });

  if (exportMode) {
    const csvRows: FinanceCsvRow[] = queueItems.map((item) => ({
      kind: item.kind,
      id: item.id,
      createdAt: item.createdAt,
      username: item.username,
      fullName: item.fullName,
      city: item.city,
      status: item.status,
      sourceOrMethod: item.sourceOrMethod,
      provider: item.provider ?? "manual",
      grossAmount: item.grossAmount,
      feeAmount: item.feeAmount,
      netAmount: item.netAmount,
      maskedBankLabel: item.maskedBankLabel,
      ...(isDeveloper
        ? {
            baseAmount: item.baseAmount,
            activationFee: item.activationFee,
            uniqueCode: item.uniqueCode,
          }
        : {}),
    }));
    const csv = buildFinanceCsv(csvRows, role);
    const dateTag = now.toISOString().slice(0, 10);
    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="arunika-keuangan-${dateTag}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  }

  // Arus masuk-keluar harian ringan dari transaksi disetujui pada periode
  const dailyMap = new Map<string, { date: string; inflow: number; outflow: number }>();
  for (const d of periodDeposits) {
    if (d.status !== "APPROVED") continue;
    const key = d.createdAt.toISOString().slice(0, 10);
    const cur = dailyMap.get(key) || { date: key, inflow: 0, outflow: 0 };
    cur.inflow += isCompanyMain ? d.baseAmount : d.totalAmount;
    dailyMap.set(key, cur);
  }
  for (const w of periodWithdrawals) {
    if (w.status !== "APPROVED") continue;
    if (isCompanyMain && w.sourceType === "DEVELOPER") continue;
    const key = w.createdAt.toISOString().slice(0, 10);
    const cur = dailyMap.get(key) || { date: key, inflow: 0, outflow: 0 };
    cur.outflow += w.netAmount;
    dailyMap.set(key, cur);
  }
  const dailyFlow = Array.from(dailyMap.values())
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-14);

  // Hitung bucket umur antrean pending global
  const ageBuckets = { lt1h: 0, "1to6h": 0, "6to24h": 0, gt24h: 0 };
  for (const p of [...pendingDepositsAll, ...pendingWithdrawalsAll]) {
    const b = classifyQueueAgeBucket(p.createdAt, now).bucket;
    ageBuckets[b] += 1;
  }

  // Pengecualian nyata
  const exceptions: Array<{
    id: string;
    severity: "high" | "medium";
    title: string;
    description: string;
    nextStep: string;
  }> = [];

  if (ageBuckets.gt24h > 0) {
    exceptions.push({
      id: "stale-pending",
      severity: "high",
      title: `${ageBuckets.gt24h} antrean menunggu lebih dari 24 jam`,
      description:
        "Terdapat pengajuan deposit atau penarikan dana yang melewati batas tunggu 24 jam.",
      nextStep: "Filter antrean dengan urutan Terlama Dulu lalu proses verifikasi.",
    });
  }

  const largePendingCount = [
    ...pendingDepositsAll.filter((d) => isLargeFinanceAmount("DEPOSIT", d.totalAmount)),
    ...pendingWithdrawalsAll.filter((w) => isLargeFinanceAmount("WITHDRAWAL", w.grossAmount)),
  ].length;
  if (largePendingCount > 0) {
    exceptions.push({
      id: "large-pending",
      severity: "medium",
      title: `${largePendingCount} transaksi pending nominal besar`,
      description:
        "Terdapat pengajuan deposit (≥ Rp600.000) atau WD (≥ Rp1.000.000) yang memerlukan pemeriksaan ekstra.",
      nextStep: "Periksa bukti transfer atau tujuan rekening tersamar sebelum menyetujui.",
    });
  }

  if (cooldownBanksCount > 0) {
    exceptions.push({
      id: "bank-cooldown",
      severity: "medium",
      title: `${cooldownBanksCount} akun dalam masa tunggu rekening baru 24 jam`,
      description:
        "Penarikan dana ke rekening yang baru dibuka kuncinya ditahan sementara selama 24 jam.",
      nextStep: "Pantau hingga masa tunggu selesai atau cek audit buka kunci rekening.",
    });
  }

  if (!rec.isBalanced) {
    exceptions.push({
      id: "reconciliation-diff",
      severity: "high",
      title: "Ditemukan selisih pada rekonsiliasi keuangan",
      description: `Selisih wallet vs ledger: Rp${Math.abs(rec.walletVsLedgerDiff).toLocaleString("id-ID")}, saldo negatif: ${rec.negativeWalletCount} akun.`,
      nextStep: "Periksa mutasi ledger dan audit log terkait sebelum penutupan periode.",
    });
  }

  const totalItems = queueItems.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / limit));
  const safePage = Math.min(page, totalPages);
  const pagedQueues = queueItems.slice((safePage - 1) * limit, safePage * limit);

  const companyBaseInflow = depApproved?._sum.baseAmount ?? 0;
  const wdNetPaid = wdApproved?._sum.netAmount ?? 0;
  const periodInflowForRole = isCompanyMain
    ? companyBaseInflow + rec.companyWdFeeShare
    : depApproved?._sum.totalAmount ?? 0;

  // Indikator Peringatan Dini Kas (COMPANY_MAIN tidak melihat saldo Developer)
  const snapshotRaw = settings.find(
    (s) => s.key === REAL_BANK_CASH_SNAPSHOT_KEY
  )?.value;
  const snapshot = parseRealBankSnapshot(snapshotRaw);
  const nonDevPendingWd = pendingWdNonDevAgg._sum.grossAmount ?? 0;
  const allPendingWd = pendingWdAllAgg._sum.grossAmount ?? 0;
  const companyWithdrawableLiability =
    (walletAgg._sum.referralBalance ?? 0) +
    (walletAgg._sum.cycleWithdrawableBalance ?? 0) +
    (walletAgg._sum.consultantBalance ?? 0) +
    nonDevPendingWd;
  const totalWithdrawableLiability = isCompanyMain
    ? companyWithdrawableLiability
    : (walletAgg._sum.referralBalance ?? 0) +
      (walletAgg._sum.cycleWithdrawableBalance ?? 0) +
      (walletAgg._sum.consultantBalance ?? 0) +
      (walletAgg._sum.developerBalance ?? 0) +
      allPendingWd;

  const coverage = evaluateCashCoverageRatio(
    snapshot?.amount ?? null,
    totalWithdrawableLiability
  );
  const freshness = evaluateSnapshotFreshness(snapshot?.updatedAt ?? null);
  const promoQueue = evaluatePromoQueueShare(
    promoStage1OpenSlots,
    totalStage1OpenSlots
  );

  return NextResponse.json({
    role,
    currentActorId: auth.session.userId,
    canApprove,
    period,
    periodLabel,
    summary: {
      depositApprovedCount: depApproved?._count._all ?? 0,
      depositApprovedCompanyBase: companyBaseInflow,
      depositPendingCount: depPending?._count._all ?? 0,
      depositPendingAmount: isCompanyMain
        ? depPending?._sum.baseAmount ?? 0
        : depPending?._sum.totalAmount ?? 0,
      depositRejectedCount: depRejected?._count._all ?? 0,
      wdRequestedCount: wdPending?._count._all ?? 0,
      wdRequestedAmount: wdPending?._sum.grossAmount ?? 0,
      wdApprovedCount: wdApproved?._count._all ?? 0,
      wdApprovedGross: wdApproved?._sum.grossAmount ?? 0,
      wdApprovedFee: wdApproved?._sum.feeAmount ?? 0,
      wdApprovedNetPaid: wdNetPaid,
      wdRejectedCount: wdRejected?._count._all ?? 0,
      companyWdFeeShare: rec.companyWdFeeShare,
      periodInflow: periodInflowForRole,
      periodOutflow: wdNetPaid,
      periodNetCashflow: periodInflowForRole - wdNetPaid,
      ...(isDeveloper
        ? {
            depositApprovedTotal: depApproved?._sum.totalAmount ?? 0,
            depositActivationTotal: depApproved?._sum.activationFee ?? 0,
            depositBankFeeTotal: depApproved?._sum.bankFee ?? 0,
            depositUniqueCodeTotal: depApproved?._sum.uniqueCode ?? 0,
            wdApprovedBankFee: wdApproved?._sum.bankFee ?? 0,
            developerWdFeeShare: rec.developerWdFeeShare,
            developerWalletBalance: walletAgg._sum.developerBalance ?? 0,
          }
        : {}),
    },
    ageBuckets,
    pendingQueueMeta: {
      pendingDepositTotal: pendingDepAllAgg._count._all,
      pendingWithdrawalTotal: pendingWdAllAgg._count._all,
      sampleLimit: 300,
    },
    dailyFlow,
    reconciliation: {
      statusLabel: rec.statusLabel,
      isBalanced: rec.isBalanced,
      wdMathDiff: rec.wdMathDiff,
      ...(isDeveloper
        ? {
            depositComponentDiff: rec.depositComponentDiff,
            walletVsLedgerDiff: rec.walletVsLedgerDiff,
            negativeWalletCount: rec.negativeWalletCount,
          }
        : {}),
    },
    exceptions,
    cashHealth: {
      canEditSnapshot: !isCompanyMain,
      withdrawableLiability: totalWithdrawableLiability,
      realBankCash: snapshot?.amount ?? null,
      snapshotNote: snapshot?.note ?? null,
      snapshotUpdatedAt: snapshot?.updatedAt ?? null,
      snapshotUpdatedBy: snapshot?.updatedByUsername ?? null,
      coverageLevel: coverage.level,
      coverageStatusLabel: coverage.statusLabel,
      coverageRatio: coverage.ratio,
      coverageRatioLabel: coverage.ratioLabel,
      isSnapshotStale: freshness.isStale,
      snapshotAgeHours: freshness.ageHours,
      snapshotFreshnessLabel: freshness.label,
      promoQueue,
    },
    queues: {
      items: pagedQueues,
      page: safePage,
      totalPages,
      totalItems,
    },
  });
}

export async function POST(request: Request) {
  const auth = await requireRole([UserRole.DEVELOPER, UserRole.ADMIN_MEMBER]);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { error: "Format permintaan snapshot kas tidak valid." },
      { status: 400 }
    );
  }

  const rawAmount = Number(body.amount);
  if (!Number.isFinite(rawAmount) || rawAmount < 0 || rawAmount > 100_000_000_000) {
    return NextResponse.json(
      { error: "Nominal kas bank riil harus berupa angka Rp0 atau lebih." },
      { status: 400 }
    );
  }

  const amount = Math.round(rawAmount);
  const note =
    typeof body.note === "string" && body.note.trim()
      ? body.note.trim().slice(0, 160)
      : null;

  const actor = await prisma.user.findUnique({
    where: { id: auth.session.userId },
    select: { username: true },
  });

  const payload = {
    amount,
    note,
    updatedAt: new Date().toISOString(),
    updatedByUsername: actor?.username ?? auth.session.role,
  };

  await prisma.$transaction(async (tx) => {
    await tx.systemSetting.upsert({
      where: { key: REAL_BANK_CASH_SNAPSHOT_KEY },
      update: { value: JSON.stringify(payload) },
      create: {
        key: REAL_BANK_CASH_SNAPSHOT_KEY,
        value: JSON.stringify(payload),
      },
    });
    await tx.auditLog.create({
      data: {
        actorId: auth.session.userId,
        action: "REAL_BANK_CASH_SNAPSHOT_UPDATED",
        metadataJson: JSON.stringify(payload),
      },
    });
  });

  return NextResponse.json({ ok: true, snapshot: payload });
}
