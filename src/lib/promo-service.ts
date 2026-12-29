import crypto from "node:crypto";
import {
  AccountType,
  CycleStatus,
  DepositStatus,
  LedgerBucket,
  Prisma,
  PromoBatchStatus,
  UserRole,
  WithdrawalSource,
  WithdrawalStatus,
} from "@prisma/client";
import { prisma } from "./prisma";
import {
  MATRIX_CONSTANTS,
  calculateDepositBreakdown,
  calculateWithdrawalBreakdown,
} from "./matrix-math";
import { getGatewayRuntimeConfig } from "./payment-gateway";
import { approveDepositAndPlaceSlot } from "./matrix-engine";
import {
  PromoBudgetSimulation,
  computePromoPerAccountCost,
  generateNaturalPromoIdentity,
  simulatePromoBudget,
} from "./promo-helpers";
import { LARGE_WD_THRESHOLD } from "./anti-fraud";

export async function getPromoBudgetContext(
  requestedCount = 1
): Promise<PromoBudgetSimulation & { depositBankFee: number; wdBankFee: number }> {
  const [
    organicDepAgg,
    wdApprovedAgg,
    wdPendingAgg,
    organicWithdrawableAgg,
    activeBatchesAgg,
    settings,
    gwCfg,
  ] = await Promise.all([
    prisma.deposit.aggregate({
      where: { status: DepositStatus.APPROVED, fundingSource: "USER" },
      _sum: { baseAmount: true },
    }),
    prisma.withdrawal.aggregate({
      where: { status: WithdrawalStatus.APPROVED },
      _sum: { grossAmount: true, feeAmount: true },
    }),
    prisma.withdrawal.aggregate({
      where: { status: WithdrawalStatus.PENDING },
      _sum: { grossAmount: true },
    }),
    prisma.wallet.aggregate({
      where: { user: { accountType: AccountType.ORGANIC } },
      _sum: {
        referralBalance: true,
        cycleWithdrawableBalance: true,
        consultantBalance: true,
      },
    }),
    prisma.promoBatch.aggregate({
      where: {
        status: {
          in: [PromoBatchStatus.ACTIVE, PromoBatchStatus.PENDING_SECOND_APPROVAL],
        },
      },
      _sum: { totalActualCost: true, totalEstimatedCost: true },
    }),
    prisma.systemSetting.findMany({
      where: { key: "WD_COMPANY_SHARE_PERCENT" },
    }),
    getGatewayRuntimeConfig(),
  ]);

  const companyPct = Number(settings[0]?.value ?? 80);
  const companyWdFeeIncome = Math.round(
    ((wdApprovedAgg._sum.feeAmount ?? 0) * companyPct) / 100
  );
  const companyFreeCash = Math.max(
    0,
    (organicDepAgg._sum.baseAmount ?? 0) +
      companyWdFeeIncome -
      (wdApprovedAgg._sum.grossAmount ?? 0)
  );

  const wdReserve =
    (wdPendingAgg._sum.grossAmount ?? 0) +
    (organicWithdrawableAgg._sum.referralBalance ?? 0) +
    (organicWithdrawableAgg._sum.cycleWithdrawableBalance ?? 0) +
    (organicWithdrawableAgg._sum.consultantBalance ?? 0);

  // Gunakan totalActualCost bila sudah aktif, atau totalEstimatedCost untuk batch yang masih pending persetujuan kedua
  const pendingOrActiveRows = await prisma.promoBatch.findMany({
    where: {
      status: {
        in: [PromoBatchStatus.ACTIVE, PromoBatchStatus.PENDING_SECOND_APPROVAL],
      },
    },
    select: { status: true, totalActualCost: true, totalEstimatedCost: true },
  });
  const activePromoUsed =
    pendingOrActiveRows.reduce(
      (sum, b) =>
        sum +
        (b.status === PromoBatchStatus.ACTIVE
          ? b.totalActualCost
          : b.totalEstimatedCost),
      0
    ) || (activeBatchesAgg._sum.totalActualCost ?? 0);

  const sim = simulatePromoBudget({
    companyFreeCash,
    wdReserve,
    activePromoUsed,
    depositBankFee: gwCfg.depositBankFee,
    requestedCount,
  });

  return {
    ...sim,
    depositBankFee: gwCfg.depositBankFee,
    wdBankFee: gwCfg.wdBankFee,
  };
}

async function activatePromoBatchInternal(
  batchId: string,
  actorId: string,
  depositBankFee: number
) {
  const batch = await prisma.promoBatch.findUniqueOrThrow({
    where: { id: batchId },
  });

  const dev = await prisma.user.findUniqueOrThrow({
    where: { id: batch.creatorId },
    include: { bankAccount: true },
  });
  if (!dev.bankAccount || !dev.bankAccount.isLocked) {
    throw new Error(
      "Rekening Developer wajib dikunci terlebih dahulu sebelum mengaktifkan akun promosi."
    );
  }

  const createdDepositIds: string[] = [];
  let actualTotalCost = 0;

  if (batch.kind === "REACTIVATION") {
    const resetUsers = await prisma.user.findMany({
      where: {
        accountType: AccountType.PROMO,
        cycles: { some: { status: CycleStatus.RESET_AWAITING_DEPOSIT } },
      },
      orderBy: { createdAt: "asc" },
      take: batch.accountCount,
      select: {
        id: true,
        cycles: {
          orderBy: { cycleNumber: "desc" },
          take: 1,
          select: { cycleNumber: true, status: true },
        },
      },
    });
    const eligible = resetUsers.filter(
      (u) => u.cycles[0]?.status === CycleStatus.RESET_AWAITING_DEPOSIT
    );
    if (eligible.length < batch.accountCount) {
      throw new Error(
        `Hanya tersedia ${eligible.length} akun promosi siap reaktivasi (butuh ${batch.accountCount}).`
      );
    }

    for (const u of eligible) {
      const uniqueCode = crypto.randomInt(100, 999);
      const bd = calculateDepositBreakdown(uniqueCode, depositBankFee);
      actualTotalCost += bd.totalAmount;

      const dep = await prisma.deposit.create({
        data: {
          userId: u.id,
          cycleNumber: u.cycles[0].cycleNumber,
          baseAmount: bd.baseAmount,
          activationFee: bd.activationFee,
          bankFee: bd.bankFee,
          uniqueCode: bd.uniqueCode,
          totalAmount: bd.totalAmount,
          paymentMethod: "PROMO_INTERNAL",
          provider: "internal",
          gatewayStatus: "PAID",
          fundingSource: "COMPANY_PROMO",
          promoBatchId: batch.id,
          proofImageUrl: "",
          status: DepositStatus.PENDING,
        },
        select: { id: true },
      });
      createdDepositIds.push(dep.id);
    }
  } else {
    for (let i = 0; i < batch.accountCount; i++) {
      let createdUserId = "";
      for (let attempt = 0; attempt < 8; attempt++) {
        const idn = generateNaturalPromoIdentity(i + attempt * 17);
        try {
          const u = await prisma.user.create({
            data: {
              username: idn.username,
              email: idn.email,
              passwordHash: null,
              googleId: null,
              fullName: idn.fullName,
              waNumber: idn.waNumber,
              city: idn.city,
              role: UserRole.MEMBER,
              accountType: AccountType.PROMO,
              promoBatchId: batch.id,
              referralCode: idn.referralCode,
              referredById: dev.id,
              sourceChannel: "COMPANY_PROMO",
              wallet: { create: {} },
              cycles: { create: { cycleNumber: 1 } },
              bankAccount: {
                create: {
                  bankName: dev.bankAccount.bankName,
                  accountNumber: dev.bankAccount.accountNumber,
                  accountHolderName: dev.bankAccount.accountHolderName,
                  isLocked: true,
                  lockedAt: new Date(),
                },
              },
            },
            select: { id: true },
          });
          createdUserId = u.id;
          break;
        } catch (err) {
          if (
            err instanceof Prisma.PrismaClientKnownRequestError &&
            err.code === "P2002"
          ) {
            continue;
          }
          throw err;
        }
      }
      if (!createdUserId) {
        throw new Error("Gagal membuat identitas unik akun promosi.");
      }

      const uniqueCode = crypto.randomInt(100, 999);
      const bd = calculateDepositBreakdown(uniqueCode, depositBankFee);
      actualTotalCost += bd.totalAmount;

      const dep = await prisma.deposit.create({
        data: {
          userId: createdUserId,
          cycleNumber: 1,
          baseAmount: bd.baseAmount,
          activationFee: bd.activationFee,
          bankFee: bd.bankFee,
          uniqueCode: bd.uniqueCode,
          totalAmount: bd.totalAmount,
          paymentMethod: "PROMO_INTERNAL",
          provider: "internal",
          gatewayStatus: "PAID",
          fundingSource: "COMPANY_PROMO",
          promoBatchId: batch.id,
          proofImageUrl: "",
          status: DepositStatus.PENDING,
        },
        select: { id: true },
      });
      createdDepositIds.push(dep.id);
    }
  }

  for (const depId of createdDepositIds) {
    await approveDepositAndPlaceSlot(depId, actorId, {
      idempotent: true,
      gatewayPaidAt: new Date(),
      gatewaySummary: {
        fundingSource: "COMPANY_PROMO",
        promoBatchId: batch.id,
      },
    });
  }

  await prisma.promoBatch.update({
    where: { id: batch.id },
    data: {
      status: PromoBatchStatus.ACTIVE,
      totalActualCost: actualTotalCost,
      activatedAt: new Date(),
    },
  });

  return { actualTotalCost, depositCount: createdDepositIds.length };
}

export async function createPromoBatch(params: {
  developerId: string;
  accountCount: number;
  idempotencyKey: string;
  kind?: "NEW" | "REACTIVATION";
}) {
  const { developerId, accountCount, idempotencyKey, kind = "NEW" } = params;
  if (!Number.isInteger(accountCount) || accountCount < 1 || accountCount > 50) {
    throw new Error("Jumlah akun per batch wajib 1 sampai 50.");
  }

  const existingIdem = await prisma.promoBatch.findUnique({
    where: { idempotencyKey },
  });
  if (existingIdem) {
    return { alreadyProcessed: true, batch: existingIdem };
  }

  const ctx = await getPromoBudgetContext(accountCount);
  if (!ctx.withinBudget) {
    throw new Error(
      `Anggaran promosi melebihi batas 10% kas bebas (maksimum saat ini ${ctx.maxRecommendedAccounts} akun).`
    );
  }

  const dev = await prisma.user.findUnique({
    where: { id: developerId },
    include: { bankAccount: true },
  });
  if (!dev || dev.role !== UserRole.DEVELOPER) {
    throw new Error("Hanya Pengembang Sistem yang dapat membuat batch promosi.");
  }
  if (!dev.bankAccount || !dev.bankAccount.isLocked) {
    throw new Error(
      "Kunci rekening Developer terlebih dahulu di Profil sebelum membuat batch promosi."
    );
  }

  const code = `PROMO-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-${crypto
    .randomBytes(2)
    .toString("hex")
    .toUpperCase()}`;
  const perAccountCost = computePromoPerAccountCost(ctx.depositBankFee);
  const totalEstimatedCost = accountCount * perAccountCost;
  const needsSecond = totalEstimatedCost >= LARGE_WD_THRESHOLD;

  const batch = await prisma.promoBatch.create({
    data: {
      code,
      kind,
      creatorId: developerId,
      accountCount,
      perAccountCost,
      totalEstimatedCost,
      totalActualCost: 0,
      companyFreeCashSnapshot: ctx.companyFreeCash,
      wdReserveSnapshot: ctx.wdReserve,
      budgetLimitSnapshot: ctx.budgetLimit10Pct,
      budgetUsedBeforeSnapshot: ctx.activePromoUsed,
      status: needsSecond
        ? PromoBatchStatus.PENDING_SECOND_APPROVAL
        : PromoBatchStatus.ACTIVE,
      requiresSecondApproval: needsSecond,
      firstCheckedById: developerId,
      firstCheckedAt: new Date(),
      ...(!needsSecond
        ? { approvedById: developerId, approvedAt: new Date() }
        : {}),
      idempotencyKey,
    },
  });

  if (!needsSecond) {
    await activatePromoBatchInternal(batch.id, developerId, ctx.depositBankFee);
  }

  const fresh = await prisma.promoBatch.findUniqueOrThrow({
    where: { id: batch.id },
  });
  return { alreadyProcessed: false, batch: fresh };
}

export async function approveSecondPromoBatch(params: {
  batchId: string;
  approverId: string;
}) {
  const { batchId, approverId } = params;
  const batch = await prisma.promoBatch.findUnique({
    where: { id: batchId },
  });
  if (!batch) throw new Error("Batch promosi tidak ditemukan.");
  if (batch.status !== PromoBatchStatus.PENDING_SECOND_APPROVAL) {
    throw new Error("Batch promosi ini tidak menunggu persetujuan kedua.");
  }
  if (batch.firstCheckedById === approverId) {
    throw new Error(
      "Persetujuan kedua harus dilakukan oleh admin atau pengembang yang berbeda dari pembuat batch."
    );
  }

  const ctx = await getPromoBudgetContext(batch.accountCount);
  if (batch.totalEstimatedCost > ctx.remainingBudget + batch.totalEstimatedCost) {
    throw new Error("Sisa anggaran promosi 10% sudah tidak mencukupi.");
  }

  await prisma.promoBatch.update({
    where: { id: batch.id },
    data: {
      approvedById: approverId,
      approvedAt: new Date(),
    },
  });

  await activatePromoBatchInternal(batch.id, approverId, ctx.depositBankFee);
  return prisma.promoBatch.findUniqueOrThrow({ where: { id: batch.id } });
}

export async function withdrawPromoBatch(params: {
  batchId: string;
  actorId: string;
  idempotencyKey: string;
}) {
  const { batchId, actorId, idempotencyKey } = params;

  const existingWd = await prisma.withdrawal.findUnique({
    where: { externalId: idempotencyKey },
  });
  if (existingWd) {
    return { alreadyProcessed: true, withdrawal: existingWd };
  }

  const freezeSettings = await prisma.systemSetting.findMany({
    where: { key: { in: ["FREEZE_ALL", "FREEZE_WD", "WD_COMPANY_SHARE_PERCENT"] } },
  });
  if (
    freezeSettings.some(
      (s) =>
        (s.key === "FREEZE_ALL" || s.key === "FREEZE_WD") && s.value === "true"
    )
  ) {
    throw new Error("Penarikan dana (WD) sedang dibekukan sementara.");
  }

  const companyPct = Number(
    freezeSettings.find((s) => s.key === "WD_COMPANY_SHARE_PERCENT")?.value ?? 80
  );
  const gwCfg = await getGatewayRuntimeConfig();

  const dev = await prisma.user.findUnique({
    where: { id: actorId },
    include: { bankAccount: true },
  });
  if (!dev || dev.role !== UserRole.DEVELOPER) {
    throw new Error("Hanya Pengembang Sistem yang dapat menarik hasil batch promosi.");
  }
  if (!dev.bankAccount || !dev.bankAccount.isLocked) {
    throw new Error("Rekening Developer belum terkunci.");
  }

  return prisma.$transaction(async (tx) => {
    const promoUsers = await tx.user.findMany({
      where: { promoBatchId: batchId, accountType: AccountType.PROMO },
      select: { id: true },
    });
    if (promoUsers.length === 0) {
      throw new Error("Tidak ada akun promosi pada batch ini.");
    }

    const userIds = promoUsers.map((u) => u.id);
    const wallets = await tx.$queryRaw<
      Array<{
        id: string;
        userId: string;
        referralBalance: number;
        cycleWithdrawableBalance: number;
      }>
    >`
      SELECT id, "userId", "referralBalance", "cycleWithdrawableBalance"
      FROM "Wallet"
      WHERE "userId" IN (${Prisma.join(userIds)})
      FOR UPDATE
    `;

    let totalGross = 0;
    for (const w of wallets) {
      totalGross += w.referralBalance + w.cycleWithdrawableBalance;
    }

    if (totalGross < MATRIX_CONSTANTS.MEMBER_MIN_WD) {
      throw new Error(
        `Total saldo siap WD pada batch ini kurang dari minimum Rp${MATRIX_CONSTANTS.MEMBER_MIN_WD.toLocaleString("id-ID")}.`
      );
    }

    const bd = calculateWithdrawalBreakdown(
      totalGross,
      MATRIX_CONSTANTS.WD_FEE_PERCENT,
      companyPct,
      gwCfg.wdBankFee
    );
    if (bd.netAmount <= 0) {
      throw new Error("Nominal bersih penarikan batch harus lebih besar dari Rp0.");
    }

    // Kosongkan saldo siap WD di wallet akun promosi secara atomik & catat ledger keluar
    for (const w of wallets) {
      if (w.referralBalance > 0) {
        await tx.wallet.update({
          where: { id: w.id },
          data: {
            referralBalance: 0,
            totalWithdrawn: { increment: w.referralBalance },
          },
        });
        await tx.ledgerTransaction.create({
          data: {
            userId: w.userId,
            type: "PROMO_BATCH_WD_OUT",
            bucket: LedgerBucket.REFERRAL_BALANCE,
            amount: -w.referralBalance,
            referenceId: batchId,
            description: `Penarikan batch promosi (${batchId})`,
          },
        });
      }
      if (w.cycleWithdrawableBalance > 0) {
        await tx.wallet.update({
          where: { id: w.id },
          data: {
            cycleWithdrawableBalance: 0,
            totalWithdrawn: { increment: w.cycleWithdrawableBalance },
          },
        });
        await tx.ledgerTransaction.create({
          data: {
            userId: w.userId,
            type: "PROMO_BATCH_WD_OUT",
            bucket: LedgerBucket.CYCLE_WITHDRAWABLE,
            amount: -w.cycleWithdrawableBalance,
            referenceId: batchId,
            description: `Penarikan siklus batch promosi (${batchId})`,
          },
        });
      }
    }

    const needsSecond = bd.grossAmount >= LARGE_WD_THRESHOLD;

    const wd = await tx.withdrawal.create({
      data: {
        userId: dev.id,
        sourceType: WithdrawalSource.CYCLE,
        grossAmount: bd.grossAmount,
        feePercent: bd.feePercent,
        feeAmount: bd.feeAmount,
        bankFee: bd.bankFee,
        netAmount: bd.netAmount,
        bankSnapshotJson: JSON.stringify({
          bankName: dev.bankAccount!.bankName,
          accountNumber: dev.bankAccount!.accountNumber,
          accountHolderName: dev.bankAccount!.accountHolderName,
        }),
        status: needsSecond
          ? WithdrawalStatus.PENDING
          : WithdrawalStatus.APPROVED,
        promoBatchId: batchId,
        provider: "internal",
        externalId: idempotencyKey,
        gatewayStatus: needsSecond ? "WAITING_MAKER_CHECKER" : "COMPLETED",
        gatewayCompletedAt: needsSecond ? null : new Date(),
        firstCheckedById: dev.id,
        firstCheckedAt: new Date(),
        reviewedById: needsSecond ? null : dev.id,
        reviewedAt: needsSecond ? null : new Date(),
      },
    });

    if (needsSecond) {
      return {
        alreadyProcessed: false,
        requiresSecondApproval: true,
        withdrawal: wd,
        breakdown: bd,
      };
    }

    await settlePromoBatchWithdrawalCreditsTx(tx, {
      wdId: wd.id,
      batchId,
      devId: dev.id,
      netAmount: bd.netAmount,
      companyFeeShare: bd.companyFeeShare,
      developerFeeShare: bd.developerFeeShare,
      bankFee: bd.bankFee,
      companyPct,
    });

    return {
      alreadyProcessed: false,
      requiresSecondApproval: false,
      withdrawal: wd,
      breakdown: bd,
    };
  });
}

async function settlePromoBatchWithdrawalCreditsTx(
  tx: Prisma.TransactionClient,
  params: {
    wdId: string;
    batchId: string;
    devId: string;
    netAmount: number;
    companyFeeShare: number;
    developerFeeShare: number;
    bankFee: number;
    companyPct: number;
  }
) {
  const {
    wdId,
    batchId,
    devId,
    netAmount,
    companyFeeShare,
    developerFeeShare,
    bankFee,
    companyPct,
  } = params;

  await tx.wallet.update({
    where: { userId: devId },
    data: { developerBalance: { increment: netAmount } },
  });
  await tx.ledgerTransaction.create({
    data: {
      userId: devId,
      type: "PROMO_WD_RETURN",
      bucket: LedgerBucket.PROMO_RETURN,
      amount: netAmount,
      referenceId: wdId,
      description: `Pengembalian hasil WD batch promosi (${batchId})`,
    },
  });

  if (companyFeeShare > 0) {
    const comp = await tx.user.findFirst({
      where: { role: UserRole.COMPANY_MAIN },
      orderBy: { createdAt: "asc" },
      select: { id: true },
    });
    if (comp) {
      await tx.ledgerTransaction.create({
        data: {
          userId: comp.id,
          type: "WD_ADMIN_FEE_COMPANY_SHARE",
          bucket: LedgerBucket.COMPANY_POOL,
          amount: companyFeeShare,
          referenceId: wdId,
          description: `Bagian Perusahaan (${companyPct}%) dari biaya admin WD batch promosi`,
        },
      });
    }
  }

  if (developerFeeShare > 0) {
    await tx.wallet.update({
      where: { userId: devId },
      data: { developerBalance: { increment: developerFeeShare } },
    });
    await tx.ledgerTransaction.create({
      data: {
        userId: devId,
        type: "WD_ADMIN_FEE_DEVELOPER_SHARE",
        bucket: LedgerBucket.DEVELOPER_FEE,
        amount: developerFeeShare,
        referenceId: wdId,
        description: `Bagian Developer (${100 - companyPct}%) dari biaya admin WD batch promosi`,
      },
    });
  }

  if (bankFee > 0) {
    await tx.wallet.update({
      where: { userId: devId },
      data: { developerBalance: { increment: bankFee } },
    });
    await tx.ledgerTransaction.create({
      data: {
        userId: devId,
        type: "WD_BANK_FEE",
        bucket: LedgerBucket.DEVELOPER_BANK_FEE,
        amount: bankFee,
        referenceId: wdId,
        description: `Biaya bank penarikan batch promosi (${wdId})`,
      },
    });
  }
}

export async function approveSecondPromoBatchWd(params: {
  withdrawalId: string;
  approverId: string;
}) {
  const { withdrawalId, approverId } = params;
  const shareSetting = await prisma.systemSetting.findUnique({
    where: { key: "WD_COMPANY_SHARE_PERCENT" },
  });
  const companyPct = Number(shareSetting?.value ?? 80);

  return prisma.$transaction(async (tx) => {
    const rows = await tx.$queryRaw<
      Array<{
        id: string;
        userId: string;
        promoBatchId: string | null;
        grossAmount: number;
        feeAmount: number;
        bankFee: number;
        netAmount: number;
        status: WithdrawalStatus;
        firstCheckedById: string | null;
      }>
    >`
      SELECT id, "userId", "promoBatchId", "grossAmount", "feeAmount", "bankFee", "netAmount", status, "firstCheckedById"
      FROM "Withdrawal"
      WHERE id = ${withdrawalId}
      FOR UPDATE
    `;
    const wd = rows[0];
    if (!wd || !wd.promoBatchId) {
      throw new Error("Pengajuan WD batch promosi tidak ditemukan.");
    }
    if (wd.status !== WithdrawalStatus.PENDING) {
      throw new Error("Pengajuan WD batch promosi ini sudah diproses.");
    }
    if (wd.firstCheckedById === approverId) {
      throw new Error(
        "Persetujuan kedua WD batch promosi harus dilakukan oleh admin atau pengembang yang berbeda."
      );
    }

    await tx.withdrawal.update({
      where: { id: wd.id },
      data: {
        status: WithdrawalStatus.APPROVED,
        gatewayStatus: "COMPLETED",
        gatewayCompletedAt: new Date(),
        reviewedById: approverId,
        reviewedAt: new Date(),
      },
    });

    const companyFeeShare = Math.round((wd.feeAmount * companyPct) / 100);
    const developerFeeShare = wd.feeAmount - companyFeeShare;

    await settlePromoBatchWithdrawalCreditsTx(tx, {
      wdId: wd.id,
      batchId: wd.promoBatchId,
      devId: wd.userId,
      netAmount: wd.netAmount,
      companyFeeShare,
      developerFeeShare,
      bankFee: wd.bankFee,
      companyPct,
    });

    return tx.withdrawal.findUniqueOrThrow({ where: { id: wd.id } });
  });
}
