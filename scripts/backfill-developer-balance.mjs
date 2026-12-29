import { PrismaClient, UserRole, WithdrawalSource, WithdrawalStatus, LedgerBucket } from "@prisma/client";

const SETTING_KEY = "DEVELOPER_BALANCE_BACKFILLED_AT";
const prisma = new PrismaClient();

async function main() {
  const result = await prisma.$transaction(async (tx) => {
    const marker = await tx.systemSetting.findUnique({
      where: { key: SETTING_KEY },
      select: { value: true },
    });

    if (marker) {
      return {
        skipped: true,
        reason: `Backfill sudah pernah dijalankan pada ${marker.value}.`,
      };
    }

    const devUser = await tx.user.findFirst({
      where: { role: UserRole.DEVELOPER },
      orderBy: { createdAt: "asc" },
      select: { id: true, username: true },
    });

    if (!devUser) {
      return {
        skipped: true,
        reason: "Akun DEVELOPER tidak ditemukan.",
      };
    }

    await tx.wallet.upsert({
      where: { userId: devUser.id },
      create: { userId: devUser.id, developerBalance: 0 },
      update: {},
    });

    const wallets = await tx.$queryRaw`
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

    const uniqueCodeTotal = uniqueAgg._sum.amount ?? 0;
    const devFeeShareTotal = feeAgg._sum.amount ?? 0;
    const approvedDevWd = approvedWdAgg._sum.grossAmount ?? 0;
    const pendingDevWd = pendingWdAgg._sum.grossAmount ?? 0;

    const expectedAvailable = Math.max(
      0,
      uniqueCodeTotal + devFeeShareTotal - approvedDevWd - pendingDevWd
    );
    const delta = Math.max(0, expectedAvailable - wallet.developerBalance);
    const nowIso = new Date().toISOString();

    if (delta > 0) {
      await tx.wallet.update({
        where: { id: wallet.id },
        data: { developerBalance: { increment: delta } },
      });
      await tx.ledgerTransaction.create({
        data: {
          userId: devUser.id,
          type: "DEVELOPER_BALANCE_BACKFILL",
          bucket: LedgerBucket.DEVELOPER_BALANCE,
          amount: delta,
          description:
            "Rekonsiliasi awal Saldo Pengembang dari riwayat kode unik dan bagian biaya WD",
        },
      });
    }

    await tx.systemSetting.create({
      data: {
        key: SETTING_KEY,
        value: nowIso,
      },
    });

    await tx.auditLog.create({
      data: {
        actorId: devUser.id,
        action: "DEVELOPER_BALANCE_BACKFILL",
        targetUserId: devUser.id,
        metadataJson: JSON.stringify({
          uniqueCodeTotal,
          devFeeShareTotal,
          previousBalance: wallet.developerBalance,
          delta,
          newBalance: wallet.developerBalance + delta,
        }),
      },
    });

    return {
      skipped: false,
      username: devUser.username,
      uniqueCodeTotal,
      devFeeShareTotal,
      delta,
      newBalance: wallet.developerBalance + delta,
      backfilledAt: nowIso,
    };
  });

  console.log(JSON.stringify(result, null, 2));
}

main()
  .catch((err) => {
    console.error("Backfill Saldo Pengembang gagal:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
