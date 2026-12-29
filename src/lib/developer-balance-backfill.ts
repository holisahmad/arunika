import {
  LedgerBucket,
  PrismaClient,
  UserRole,
  WithdrawalSource,
  WithdrawalStatus,
} from "@prisma/client";

export const DEVELOPER_BACKFILL_SETTING_KEY =
  "DEVELOPER_BALANCE_BACKFILLED_AT";

export function computeDeveloperBackfillDelta(params: {
  alreadyBackfilled: boolean;
  uniqueCodeTotal: number;
  devFeeShareTotal: number;
  approvedDeveloperWdTotal: number;
  pendingDeveloperWdTotal: number;
  currentDeveloperBalance: number;
}): {
  shouldApply: boolean;
  expectedAvailableBalance: number;
  delta: number;
} {
  const expectedAvailableBalance = Math.max(
    0,
    params.uniqueCodeTotal +
      params.devFeeShareTotal -
      params.approvedDeveloperWdTotal -
      params.pendingDeveloperWdTotal
  );

  if (params.alreadyBackfilled) {
    return {
      shouldApply: false,
      expectedAvailableBalance,
      delta: 0,
    };
  }

  const delta = Math.max(
    0,
    expectedAvailableBalance - params.currentDeveloperBalance
  );

  return {
    shouldApply: true,
    expectedAvailableBalance,
    delta,
  };
}

export async function backfillDeveloperBalance(prisma: PrismaClient) {
  return prisma.$transaction(async (tx) => {
    const marker = await tx.systemSetting.findUnique({
      where: { key: DEVELOPER_BACKFILL_SETTING_KEY },
      select: { value: true },
    });

    const devUser = await tx.user.findFirst({
      where: { role: UserRole.DEVELOPER },
      orderBy: { createdAt: "asc" },
      select: { id: true, username: true },
    });

    if (!devUser) {
      return {
        skipped: true,
        reason: "Akun DEVELOPER tidak ditemukan.",
        delta: 0,
      };
    }

    await tx.wallet.upsert({
      where: { userId: devUser.id },
      create: { userId: devUser.id, developerBalance: 0 },
      update: {},
    });

    const wallets = await tx.$queryRaw<
      Array<{ id: string; developerBalance: number }>
    >`
      SELECT id, "developerBalance"
      FROM "Wallet"
      WHERE "userId" = ${devUser.id}
      FOR UPDATE
    `;
    const wallet = wallets[0];

    const [uniqueAgg, feeAgg, approvedWdAgg, pendingWdAgg] = await Promise.all([
      tx.ledgerTransaction.aggregate({
        where: {
          userId: devUser.id,
          type: "UNIQUE_CODE_IN",
          amount: { gt: 0 },
        },
        _sum: { amount: true },
      }),
      tx.ledgerTransaction.aggregate({
        where: {
          userId: devUser.id,
          type: "WD_ADMIN_FEE_DEVELOPER_SHARE",
          amount: { gt: 0 },
        },
        _sum: { amount: true },
      }),
      tx.withdrawal.aggregate({
        where: {
          userId: devUser.id,
          sourceType: WithdrawalSource.DEVELOPER,
          status: WithdrawalStatus.APPROVED,
        },
        _sum: { grossAmount: true },
      }),
      tx.withdrawal.aggregate({
        where: {
          userId: devUser.id,
          sourceType: WithdrawalSource.DEVELOPER,
          status: WithdrawalStatus.PENDING,
        },
        _sum: { grossAmount: true },
      }),
    ]);

    const calc = computeDeveloperBackfillDelta({
      alreadyBackfilled: Boolean(marker),
      uniqueCodeTotal: uniqueAgg._sum.amount ?? 0,
      devFeeShareTotal: feeAgg._sum.amount ?? 0,
      approvedDeveloperWdTotal: approvedWdAgg._sum.grossAmount ?? 0,
      pendingDeveloperWdTotal: pendingWdAgg._sum.grossAmount ?? 0,
      currentDeveloperBalance: wallet.developerBalance,
    });

    if (!calc.shouldApply) {
      return {
        skipped: true,
        reason: `Backfill sudah pernah dijalankan pada ${marker?.value}.`,
        username: devUser.username,
        currentDeveloperBalance: wallet.developerBalance,
        delta: 0,
      };
    }

    const nowIso = new Date().toISOString();

    if (calc.delta > 0) {
      await tx.wallet.update({
        where: { id: wallet.id },
        data: { developerBalance: { increment: calc.delta } },
      });
      await tx.ledgerTransaction.create({
        data: {
          userId: devUser.id,
          type: "DEVELOPER_BALANCE_BACKFILL",
          bucket: LedgerBucket.DEVELOPER_BALANCE,
          amount: calc.delta,
          description:
            "Rekonsiliasi awal Saldo Pengembang dari riwayat kode unik dan bagian biaya WD",
        },
      });
    }

    await tx.systemSetting.create({
      data: {
        key: DEVELOPER_BACKFILL_SETTING_KEY,
        value: nowIso,
      },
    });

    await tx.auditLog.create({
      data: {
        actorId: devUser.id,
        action: "DEVELOPER_BALANCE_BACKFILL",
        targetUserId: devUser.id,
        metadataJson: JSON.stringify({
          uniqueCodeTotal: uniqueAgg._sum.amount ?? 0,
          devFeeShareTotal: feeAgg._sum.amount ?? 0,
          previousBalance: wallet.developerBalance,
          delta: calc.delta,
          newBalance: wallet.developerBalance + calc.delta,
        }),
      },
    });

    return {
      skipped: false,
      username: devUser.username,
      delta: calc.delta,
      newBalance: wallet.developerBalance + calc.delta,
      backfilledAt: nowIso,
    };
  });
}
