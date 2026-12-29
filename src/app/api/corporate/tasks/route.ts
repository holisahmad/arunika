import { NextResponse } from "next/server";
import { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import {
  REAL_BANK_CASH_SNAPSHOT_KEY,
  evaluateCashCoverageRatio,
  evaluateSnapshotFreshness,
  parseRealBankSnapshot,
} from "@/lib/cash-health";
import { getGatewayRuntimeConfig } from "@/lib/payment-gateway";
import {
  AdminTaskCard,
  classifyTaskPriority,
  formatQueueAgeId,
} from "@/lib/admin-tasks";

export async function GET() {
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

  const [
    pendingDepCount,
    oldestPendingDep,
    pendingWdFirstCount,
    pendingWdSecondCount,
    oldestPendingWd,
    unreadTicketCount,
    highTicketCount,
    oldestUnreadTicket,
    anonRequestCount,
    promoPendingBatchCount,
    promoPendingWdCount,
    promoWorkerActiveCount,
    promoWorkerFailedCount,
    snapshotSetting,
    walletAgg,
    pendingWdNonDevAgg,
    allPendingWdAgg,
    ledgerNonDevAgg,
    ledgerAllAgg,
    gwCfg,
  ] = await Promise.all([
    prisma.deposit.count({ where: { status: "PENDING" } }),
    prisma.deposit.findFirst({
      where: { status: "PENDING" },
      orderBy: { createdAt: "asc" },
      select: { createdAt: true },
    }),
    prisma.withdrawal.count({
      where: { status: "PENDING", firstCheckedById: null },
    }),
    prisma.withdrawal.count({
      where: { status: "PENDING", firstCheckedById: { not: null } },
    }),
    prisma.withdrawal.findFirst({
      where: { status: "PENDING" },
      orderBy: { createdAt: "asc" },
      select: { createdAt: true },
    }),
    prisma.supportTicket.count({
      where: {
        adminUnreadCount: { gt: 0 },
        status: { in: ["OPEN", "IN_PROGRESS", "PENDING_MEMBER", "PENDING_INTERNAL"] },
      },
    }),
    prisma.supportTicket.count({
      where: {
        priority: { in: ["HIGH", "URGENT"] },
        status: { in: ["OPEN", "IN_PROGRESS"] },
      },
    }),
    prisma.supportTicket.findFirst({
      where: {
        OR: [
          { adminUnreadCount: { gt: 0 } },
          { priority: { in: ["HIGH", "URGENT"] } },
        ],
        status: { in: ["OPEN", "IN_PROGRESS"] },
      },
      orderBy: { lastMessageAt: "asc" },
      select: { lastMessageAt: true },
    }),
    prisma.supportTicket.count({
      where: {
        category: "ACCOUNT",
        subject: { contains: "Anonimisasi" },
        status: { in: ["OPEN", "IN_PROGRESS"] },
      },
    }),
    prisma.promoBatch.count({
      where: { parentBatchId: null, status: "PENDING_SECOND_APPROVAL" },
    }),
    prisma.withdrawal.count({
      where: { promoBatchId: { not: null }, status: "PENDING" },
    }),
    prisma.promoBatch.count({
      where: {
        parentBatchId: null,
        status: "ACTIVE",
        workerStatus: { in: ["QUEUED", "RUNNING"] },
      },
    }),
    prisma.promoBatch.count({
      where: {
        parentBatchId: null,
        status: "ACTIVE",
        workerStatus: "FAILED",
      },
    }),
    prisma.systemSetting.findUnique({
      where: { key: REAL_BANK_CASH_SNAPSHOT_KEY },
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
    prisma.withdrawal.aggregate({
      where: { status: "PENDING", sourceType: { not: "DEVELOPER" } },
      _sum: { grossAmount: true },
    }),
    prisma.withdrawal.aggregate({
      where: { status: "PENDING" },
      _sum: { grossAmount: true },
    }),
    prisma.ledgerTransaction.aggregate({
      where: {
        bucket: {
          in: [
            "REFERRAL_BALANCE",
            "CYCLE_WITHDRAWABLE",
            "LOCKED_STAGE",
            "CONSULTANT_BALANCE",
          ],
        },
      },
      _sum: { amount: true },
    }),
    isDeveloper
      ? prisma.ledgerTransaction.aggregate({
          where: {
            bucket: {
              in: [
                "REFERRAL_BALANCE",
                "CYCLE_WITHDRAWABLE",
                "LOCKED_STAGE",
                "CONSULTANT_BALANCE",
                "DEVELOPER_BALANCE",
                "UNIQUE_CODE_POOL",
                "DEVELOPER_FEE",
                "DEVELOPER_BANK_FEE",
                "PROMO_RETURN",
              ],
            },
          },
          _sum: { amount: true },
        })
      : Promise.resolve(null),
    getGatewayRuntimeConfig(),
  ]);

  const snapshot = parseRealBankSnapshot(snapshotSetting?.value);
  const freshness = evaluateSnapshotFreshness(snapshot?.updatedAt ?? null);

  // Isolasi COMPANY_MAIN: tidak menyertakan Saldo Pengembang ke kewajiban atau rekonsiliasi
  const nonDevWalletTotal =
    (walletAgg._sum.referralBalance ?? 0) +
    (walletAgg._sum.cycleWithdrawableBalance ?? 0) +
    (walletAgg._sum.lockedStageBalance ?? 0) +
    (walletAgg._sum.consultantBalance ?? 0);
  const withdrawableLiability = isCompanyMain
    ? (walletAgg._sum.referralBalance ?? 0) +
      (walletAgg._sum.cycleWithdrawableBalance ?? 0) +
      (walletAgg._sum.consultantBalance ?? 0) +
      (pendingWdNonDevAgg._sum.grossAmount ?? 0)
    : (walletAgg._sum.referralBalance ?? 0) +
      (walletAgg._sum.cycleWithdrawableBalance ?? 0) +
      (walletAgg._sum.consultantBalance ?? 0) +
      (walletAgg._sum.developerBalance ?? 0) +
      (allPendingWdAgg._sum.grossAmount ?? 0);

  const coverage = evaluateCashCoverageRatio(
    snapshot?.amount ?? null,
    withdrawableLiability
  );

  const walletVsLedgerDiff = isDeveloper
    ? nonDevWalletTotal +
      (walletAgg._sum.developerBalance ?? 0) -
      (ledgerAllAgg?._sum.amount ?? 0)
    : nonDevWalletTotal - (ledgerNonDevAgg._sum.amount ?? 0);
  const reconciliationBalanced = walletVsLedgerDiff === 0;

  const cards: AdminTaskCard[] = [];

  const depAgeIso = oldestPendingDep?.createdAt.toISOString() ?? null;
  const depPrio = classifyTaskPriority({
    count: pendingDepCount,
    oldestIso: depAgeIso,
  });
  cards.push({
    id: "deposits-pending",
    title: "Verifikasi Deposit Manual",
    count: pendingDepCount,
    countLabel: `${pendingDepCount} antrean`,
    oldestAgeLabel: formatQueueAgeId(depAgeIso),
    priority: depPrio.priority,
    priorityLabel: depPrio.label,
    description:
      pendingDepCount > 0
        ? "Periksa bukti transfer dan kode unik pada antrean deposit tertua."
        : "Tidak ada deposit manual menunggu verifikasi.",
    href: "/corporate/finance?kind=DEPOSIT&status=PENDING",
    actionLabel: isCompanyMain ? "Lihat Antrean" : "Buka Antrean Deposit",
  });

  const wdTotal = pendingWdFirstCount + pendingWdSecondCount;
  const wdAgeIso = oldestPendingWd?.createdAt.toISOString() ?? null;
  const wdPrio = classifyTaskPriority({
    count: wdTotal,
    oldestIso: wdAgeIso,
    forceHigh: pendingWdSecondCount > 0,
  });
  cards.push({
    id: "wd-maker-checker",
    title: "Antrean WD & Maker-Checker",
    count: wdTotal,
    countLabel: `${pendingWdFirstCount} cek ke-1 • ${pendingWdSecondCount} cek ke-2`,
    oldestAgeLabel: formatQueueAgeId(wdAgeIso),
    priority: wdPrio.priority,
    priorityLabel: wdPrio.label,
    description:
      pendingWdSecondCount > 0
        ? "Ada WD >= Rp2.000.000 yang menunggu persetujuan admin kedua."
        : "Pantau pengajuan penarikan dana member dan konsultan.",
    href: "/corporate/finance?kind=WITHDRAWAL&status=PENDING",
    actionLabel: isCompanyMain ? "Pantau WD" : "Proses Antrean WD",
  });

  if (!isCompanyMain) {
    const ticketAgeIso = oldestUnreadTicket?.lastMessageAt?.toISOString() ?? null;
    const ticketPrio = classifyTaskPriority({
      count: unreadTicketCount + highTicketCount,
      oldestIso: ticketAgeIso,
      forceHigh: highTicketCount > 0,
    });
    cards.push({
      id: "support-tickets",
      title: "Chat Bantuan & Tiket Prioritas",
      count: unreadTicketCount,
      countLabel: `${unreadTicketCount} belum dibaca • ${highTicketCount} tinggi`,
      oldestAgeLabel: formatQueueAgeId(ticketAgeIso),
      priority: ticketPrio.priority,
      priorityLabel: ticketPrio.label,
      description:
        "Tangani kendala WD, lock rekening, deposit, dan reset password member.",
      href: "/corporate/chat",
      actionLabel: "Buka Ruang Chat",
    });

    const promoApprovalTotal = promoPendingBatchCount + promoPendingWdCount;
    const promoPrio = classifyTaskPriority({
      count: promoApprovalTotal + promoWorkerFailedCount,
      forceHigh: promoApprovalTotal > 0 || promoWorkerFailedCount > 0,
    });
    cards.push({
      id: "promo-approvals",
      title: "Persetujuan & Worker Promosi",
      count: promoApprovalTotal + promoWorkerFailedCount,
      countLabel: `${promoPendingBatchCount} batch • ${promoPendingWdCount} WD • ${promoWorkerFailedCount} gagal`,
      oldestAgeLabel: promoWorkerActiveCount > 0 ? "Sedang berjalan" : "-",
      priority: promoPrio.priority,
      priorityLabel: promoPrio.label,
      description:
        promoWorkerFailedCount > 0
          ? "Terdapat sub-batch worker promosi gagal yang perlu dilanjutkan."
          : "Persetujuan kedua batch/WD promosi >= Rp2.000.000 dan status antrean worker.",
      href: "/corporate/promo",
      actionLabel: "Buka Panel Promosi",
    });

    cards.push({
      id: "anonymization-requests",
      title: "Permintaan Anonimisasi Akun",
      count: anonRequestCount,
      countLabel: `${anonRequestCount} permintaan aktif`,
      oldestAgeLabel: "-",
      priority: anonRequestCount > 0 ? "TINGGI" : "NORMAL",
      priorityLabel:
        anonRequestCount > 0 ? "Prioritas Tinggi" : "Normal",
      description:
        "Verifikasi akun bersaldo Rp0 tanpa transaksi pending lalu eksekusi dari Panel Korporat.",
      href: "/corporate/chat",
      actionLabel: "Cek Tiket Privasi",
    });
  }

  cards.push({
    id: "cash-snapshot-reconciliation",
    title: "Snapshot Kas & Rekonsiliasi",
    count:
      (!reconciliationBalanced ? 1 : 0) +
      (freshness.isStale ? 1 : 0) +
      (coverage.level === "KRITIS" ? 1 : 0),
    countLabel: `Kas: ${coverage.statusLabel} (${coverage.ratioLabel}) • ${
      reconciliationBalanced ? "Seimbang" : "Selisih"
    }`,
    oldestAgeLabel: freshness.label,
    priority:
      !reconciliationBalanced || coverage.level === "KRITIS"
        ? "TINGGI"
        : freshness.isStale || coverage.level === "WASPADA"
        ? "SEDANG"
        : "NORMAL",
    priorityLabel:
      !reconciliationBalanced || coverage.level === "KRITIS"
        ? "Prioritas Tinggi"
        : freshness.isStale || coverage.level === "WASPADA"
        ? "Prioritas Sedang"
        : "Normal",
    description: !reconciliationBalanced
      ? "Ditemukan selisih wallet vs ledger! Segera audit di Panel Keuangan."
      : freshness.isStale
      ? "Snapshot kas bank riil perlu diperbarui (maksimal setiap 24 jam)."
      : "Rekonsiliasi seimbang dan snapshot kas dalam kondisi segar.",
    href: "/corporate/finance",
    actionLabel: "Buka Panel Keuangan",
  });

  return NextResponse.json({
    role,
    generatedAt: new Date().toISOString(),
    reconciliationBalanced,
    ...(isDeveloper ? { walletVsLedgerDiff } : {}),
    gateway: {
      qrisEnabled: gwCfg.qrisEnabled,
      vaEnabled: gwCfg.vaEnabled,
      disbursementEnabled: gwCfg.disbursementEnabled,
      isMockMode: gwCfg.isMockMode,
    },
    cards,
  });
}
