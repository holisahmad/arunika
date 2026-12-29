import { prisma } from "./prisma";
import {
  RiskSignalBadge,
  buildRiskSignals,
  isNewAccountWithinDays,
  requiresMakerChecker,
} from "./anti-fraud";

export interface QueueRiskContext {
  duplicateWaUserIds: Set<string>;
  duplicateBankUserIds: Set<string>;
  reusedProofDepositIds: Set<string>;
}

/**
 * Mengambil sinyal risiko ringan secara batch (tanpa N+1, tanpa membocorkan WA/rekening penuh)
 * untuk antrean deposit/WD admin.
 */
export async function loadQueueRiskContext(params: {
  userIds: string[];
  depositIdsWithHash?: Array<{ id: string; proofHash: string | null }>;
}): Promise<QueueRiskContext> {
  const uniqueUserIds = [...new Set(params.userIds)].filter(Boolean);
  const duplicateWaUserIds = new Set<string>();
  const duplicateBankUserIds = new Set<string>();
  const reusedProofDepositIds = new Set<string>();

  if (uniqueUserIds.length > 0) {
    const [users, banks] = await Promise.all([
      prisma.user.findMany({
        where: { id: { in: uniqueUserIds } },
        select: { id: true, waNumber: true },
      }),
      prisma.bankAccount.findMany({
        where: { userId: { in: uniqueUserIds }, isLocked: true },
        select: { userId: true, accountNumber: true },
      }),
    ]);

    const waValues = [...new Set(users.map((u) => u.waNumber).filter(Boolean))];
    if (waValues.length > 0) {
      const waGroups = await prisma.user.groupBy({
        by: ["waNumber"],
        where: { waNumber: { in: waValues } },
        _count: { _all: true },
      });
      const dupWaSet = new Set(
        waGroups.filter((g) => g._count._all > 1).map((g) => g.waNumber)
      );
      for (const u of users) {
        if (dupWaSet.has(u.waNumber)) duplicateWaUserIds.add(u.id);
      }
    }

    const acctValues = [
      ...new Set(banks.map((b) => b.accountNumber).filter(Boolean)),
    ];
    if (acctValues.length > 0) {
      const acctGroups = await prisma.bankAccount.groupBy({
        by: ["accountNumber"],
        where: { accountNumber: { in: acctValues }, isLocked: true },
        _count: { _all: true },
      });
      const dupAcctSet = new Set(
        acctGroups.filter((g) => g._count._all > 1).map((g) => g.accountNumber)
      );
      for (const b of banks) {
        if (dupAcctSet.has(b.accountNumber)) duplicateBankUserIds.add(b.userId);
      }
    }
  }

  const hashes = [
    ...new Set(
      (params.depositIdsWithHash || [])
        .map((d) => d.proofHash)
        .filter((h): h is string => Boolean(h))
    ),
  ];
  if (hashes.length > 0) {
    const hashGroups = await prisma.deposit.groupBy({
      by: ["proofHash"],
      where: { proofHash: { in: hashes } },
      _count: { _all: true },
    });
    const dupHashSet = new Set(
      hashGroups
        .filter((g) => g._count._all > 1 && g.proofHash)
        .map((g) => g.proofHash as string)
    );
    for (const d of params.depositIdsWithHash || []) {
      if (d.proofHash && dupHashSet.has(d.proofHash)) {
        reusedProofDepositIds.add(d.id);
      }
    }
  }

  return {
    duplicateWaUserIds,
    duplicateBankUserIds,
    reusedProofDepositIds,
  };
}

export function getDepositRiskSignals(
  ctx: QueueRiskContext,
  depositId: string,
  userId: string
): RiskSignalBadge[] {
  return buildRiskSignals({
    reusedProof: ctx.reusedProofDepositIds.has(depositId),
    duplicateWa: ctx.duplicateWaUserIds.has(userId),
    duplicateBank: ctx.duplicateBankUserIds.has(userId),
  });
}

export function getWithdrawalRiskSignals(
  ctx: QueueRiskContext,
  params: {
    userId: string;
    grossAmount: number;
    userCreatedAt?: Date;
    status: string;
  }
): RiskSignalBadge[] {
  const isLarge = requiresMakerChecker(params.grossAmount);
  return buildRiskSignals({
    duplicateWa: ctx.duplicateWaUserIds.has(params.userId),
    duplicateBank: ctx.duplicateBankUserIds.has(params.userId),
    requiresSecondApproval: params.status === "PENDING" && isLarge,
    newAccountLargeWd:
      isLarge &&
      Boolean(params.userCreatedAt && isNewAccountWithinDays(params.userCreatedAt)),
  });
}
