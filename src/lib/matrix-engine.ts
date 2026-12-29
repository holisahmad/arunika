import {
  CycleStatus,
  DepositStatus,
  LedgerBucket,
  Prisma,
  UserRole,
} from "@prisma/client";
import { prisma } from "./prisma";
import { MATRIX_CONSTANTS, calculateDepositBreakdown } from "./matrix-math";

type TxClient = Prisma.TransactionClient;

/**
 * Alokasi eBook acak per fase (Fase 1: 20, Fase 2: 30, Fase 3: 50).
 * Alokasi sebelumnya dipertahankan meski akun mengalami Auto-Reset.
 */
export async function allocateEbooksForPhase(
  userId: string,
  phase: 1 | 2 | 3,
  tx: TxClient
) {
  const targetQuota = MATRIX_CONSTANTS.EBOOK_QUOTA_BY_PHASE[phase];
  const existing = await tx.userEbookAllocation.findMany({
    where: { userId },
    select: { ebookId: true },
  });
  const existingIds = new Set(existing.map((e) => e.ebookId));
  const needed = Math.max(0, targetQuota - existingIds.size);
  if (needed === 0) return;

  const pickedIds: string[] = [];

  // Pada Tahap 1, masukkan eBook Starter terlebih dahulu sebagai bagian dari kuota fase (bukan bonus)
  if (phase === 1) {
    const starterBooks = await tx.ebook.findMany({
      where: {
        isActive: true,
        isStarter: true,
        id: { notIn: Array.from(existingIds) },
      },
      orderBy: { createdAt: "asc" },
      take: Math.min(2, needed),
      select: { id: true },
    });
    for (const sb of starterBooks) {
      pickedIds.push(sb.id);
      existingIds.add(sb.id);
    }
  }

  const remainingNeeded = Math.max(0, needed - pickedIds.length);
  if (remainingNeeded > 0) {
    const available = await tx.ebook.findMany({
      where: {
        isActive: true,
        id: { notIn: Array.from(existingIds) },
      },
      select: { id: true },
    });

    // Fisher-Yates shuffle agar tiap user mendapat judul acak berbeda
    for (let i = available.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [available[i], available[j]] = [available[j], available[i]];
    }

    for (const ab of available.slice(0, remainingNeeded)) {
      pickedIds.push(ab.id);
    }
  }

  if (pickedIds.length === 0) return;

  await tx.userEbookAllocation.createMany({
    data: pickedIds.map((ebookId) => ({
      userId,
      ebookId,
      grantedPhase: phase,
    })),
    skipDuplicates: true,
  });
}

/**
 * Menempatkan cycle pada antrean FIFO tahap tertentu (1, 2, atau 3)
 * dengan row-level locking (`FOR UPDATE`) agar bebas race-condition dan bebas double-slot.
 */
async function placeSlotInStage(
  cycleId: string,
  userId: string,
  stage: 1 | 2 | 3,
  tx: TxClient
) {
  // Cari slot parent terawal di stage yang sama dengan childrenCount < 5
  const parents = await tx.$queryRaw<
    Array<{ id: string; userId: string; cycleId: string; childrenCount: number }>
  >`
    SELECT id, "userId", "cycleId", "childrenCount"
    FROM "MatrixSlot"
    WHERE stage = ${stage} AND "isFull" = false
    ORDER BY "qualifiedAt" ASC, "queueSeq" ASC
    LIMIT 1
    FOR UPDATE
  `;

  const parent = parents[0] ?? null;

  const newSlot = await tx.matrixSlot.create({
    data: {
      cycleId,
      userId,
      stage,
      qualifiedAt: new Date(),
      parentSlotId: parent ? parent.id : null,
    },
  });

  if (parent) {
    const newCount = parent.childrenCount + 1;
    const isFull = newCount >= MATRIX_CONSTANTS.MAX_CHILDREN_PER_SLOT;

    await tx.matrixSlot.update({
      where: { id: parent.id },
      data: { childrenCount: newCount, isFull },
    });

    if (isFull) {
      await handleStageFilled(parent.cycleId, parent.userId, stage, tx);
    }
  }

  return newSlot;
}

/**
 * Dipanggil otomatis ketika 1 slot sudah memiliki 5 anak pada tahap 1, 2, atau 3.
 */
async function handleStageFilled(
  cycleId: string,
  userId: string,
  stage: 1 | 2 | 3,
  tx: TxClient
) {
  const reward = MATRIX_CONSTANTS.STAGE_REWARDS[stage];

  await tx.wallet.update({
    where: { userId },
    data: {
      cycleWithdrawableBalance: { increment: reward.withdrawable },
      lockedStageBalance: { increment: reward.locked },
    },
  });

  await tx.ledgerTransaction.create({
    data: {
      userId,
      type: `STAGE_${stage}_QUALIFIED_WITHDRAWABLE`,
      bucket: LedgerBucket.CYCLE_WITHDRAWABLE,
      amount: reward.withdrawable,
      referenceId: cycleId,
      description: `Pendapatan Tahap ${stage} siap WD (5 member terpenuhi)`,
    },
  });

  if (reward.locked > 0) {
    await tx.ledgerTransaction.create({
      data: {
        userId,
        type: `STAGE_${stage}_LOCKED_UPGRADE`,
        bucket: LedgerBucket.LOCKED_STAGE,
        amount: reward.locked,
        referenceId: cycleId,
        description: `Dana terkunci otomatis untuk masuk Tahap ${stage + 1}`,
      },
    });
  }

  const nextStatus =
    stage === 1
      ? CycleStatus.STAGE_1_QUALIFIED
      : stage === 2
      ? CycleStatus.STAGE_2_QUALIFIED
      : CycleStatus.STAGE_3_COMPLETED;

  await tx.matrixCycle.update({
    where: { id: cycleId },
    data: { status: nextStatus },
  });

  await tryAdvanceUserStages(userId, tx);
}

/**
 * Mengecek apakah user memenuhi syarat referral untuk auto-naik tahap (1->2, 2->3)
 * atau auto-reset pada akhir Tahap 3.
 */
export async function tryAdvanceUserStages(userId: string, tx: TxClient) {
  const cycle = await tx.matrixCycle.findFirst({
    where: { userId },
    orderBy: { cycleNumber: "desc" },
  });
  if (!cycle) return;

  // Tahap 1 Qualified -> Auto-naik ke Tahap 2 jika stage1RefCount >= 1
  if (
    cycle.status === CycleStatus.STAGE_1_QUALIFIED &&
    cycle.stage1RefCount >= MATRIX_CONSTANTS.STAGE_REWARDS[1].minReferrals
  ) {
    await tx.matrixCycle.update({
      where: { id: cycle.id },
      data: { status: CycleStatus.STAGE_2_ACTIVE, currentStage: 2 },
    });
    await allocateEbooksForPhase(userId, 2, tx);
    await placeSlotInStage(cycle.id, userId, 2, tx);
    return;
  }

  // Tahap 2 Qualified -> Auto-naik ke Tahap 3 jika stage2RefCount >= 2
  if (
    cycle.status === CycleStatus.STAGE_2_QUALIFIED &&
    cycle.stage2RefCount >= MATRIX_CONSTANTS.STAGE_REWARDS[2].minReferrals
  ) {
    await tx.matrixCycle.update({
      where: { id: cycle.id },
      data: { status: CycleStatus.STAGE_3_ACTIVE, currentStage: 3 },
    });
    await allocateEbooksForPhase(userId, 3, tx);
    await placeSlotInStage(cycle.id, userId, 3, tx);
    return;
  }

  // Tahap 3 Completed -> Auto-Reset ke Tahap 1 (menunggu deposit ulang)
  // Saldo siap WD 12.5jt & eBook tetap aman!
  if (cycle.status === CycleStatus.STAGE_3_COMPLETED) {
    await tx.matrixCycle.update({
      where: { id: cycle.id },
      data: { completedAt: new Date() },
    });

    await tx.matrixCycle.create({
      data: {
        userId,
        cycleNumber: cycle.cycleNumber + 1,
        status: CycleStatus.RESET_AWAITING_DEPOSIT,
        currentStage: 0,
      },
    });
  }
}

/**
 * Approve Deposit Tahap 1 / Re-aktivasi secara atomik.
 */
export async function approveDepositAndPlaceSlot(
  depositId: string,
  reviewerId: string | null,
  options?: {
    idempotent?: boolean;
    gatewayPaidAt?: Date;
    gatewaySummary?: Record<string, unknown>;
  }
) {
  return prisma.$transaction(async (tx) => {
    const lockedDeposits = await tx.$queryRaw<
      Array<{
        id: string;
        userId: string;
        cycleNumber: number;
        bankFee: number;
        uniqueCode: number;
        status: DepositStatus;
      }>
    >`
      SELECT id, "userId", "cycleNumber", "bankFee", "uniqueCode", status
      FROM "Deposit"
      WHERE id = ${depositId}
      FOR UPDATE
    `;

    const deposit = lockedDeposits[0];
    if (!deposit) throw new Error("Data deposit tidak ditemukan.");
    if (deposit.status !== DepositStatus.PENDING) {
      if (options?.idempotent) {
        return { alreadyProcessed: true, cycleId: null };
      }
      throw new Error("Deposit ini sudah diproses sebelumnya.");
    }

    const breakdown = calculateDepositBreakdown(
      deposit.uniqueCode,
      deposit.bankFee ?? 0
    );

    await tx.deposit.update({
      where: { id: deposit.id },
      data: {
        status: DepositStatus.APPROVED,
        ...(reviewerId ? { reviewedById: reviewerId } : {}),
        reviewedAt: options?.gatewayPaidAt ?? new Date(),
        ...(options?.gatewayPaidAt
          ? {
              gatewayStatus: "PAID",
              gatewayPaidAt: options.gatewayPaidAt,
            }
          : {}),
        ...(options?.gatewaySummary
          ? { gatewaySummaryJson: JSON.stringify(options.gatewaySummary) }
          : {}),
      },
    });

    const user = await tx.user.findUniqueOrThrow({
      where: { id: deposit.userId },
      select: { id: true, referredById: true },
    });

    // 1. Dana Aktivasi Rp 50.000 masuk ke Akun Konsultan
    const consultant = await tx.user.findFirst({
      where: { role: UserRole.CONSULTANT },
      select: { id: true },
    });
    if (consultant) {
      await tx.wallet.update({
        where: { userId: consultant.id },
        data: { consultantBalance: { increment: breakdown.activationFee } },
      });
      await tx.ledgerTransaction.create({
        data: {
          userId: consultant.id,
          type: "ACTIVATION_FEE_IN",
          bucket: LedgerBucket.CONSULTANT_BALANCE,
          amount: breakdown.activationFee,
          referenceId: deposit.id,
          description: `Dana aktivasi member dari deposit ${deposit.id}`,
        },
      });
    }

    // 2. Kode unik & biaya bank masuk ke Saldo Pengembang & ledger Developer
    const developer = await tx.user.findFirst({
      where: { role: UserRole.DEVELOPER },
      orderBy: { createdAt: "asc" },
      select: { id: true },
    });
    const devCreditTotal = breakdown.uniqueCode + breakdown.bankFee;
    if (developer && devCreditTotal > 0) {
      await tx.wallet.upsert({
        where: { userId: developer.id },
        create: {
          userId: developer.id,
          developerBalance: devCreditTotal,
        },
        update: {
          developerBalance: { increment: devCreditTotal },
        },
      });
      if (breakdown.uniqueCode > 0) {
        await tx.ledgerTransaction.create({
          data: {
            userId: developer.id,
            type: "UNIQUE_CODE_IN",
            bucket: LedgerBucket.UNIQUE_CODE_POOL,
            amount: breakdown.uniqueCode,
            referenceId: deposit.id,
            description: `Kode unik pendaftaran (${breakdown.uniqueCode})`,
          },
        });
      }
      if (breakdown.bankFee > 0) {
        await tx.ledgerTransaction.create({
          data: {
            userId: developer.id,
            type: "DEPOSIT_BANK_FEE",
            bucket: LedgerBucket.DEVELOPER_BANK_FEE,
            amount: breakdown.bankFee,
            referenceId: deposit.id,
            description: `Biaya bank deposit (${deposit.id})`,
          },
        });
      }
    }

    // 3. Bonus Referral Rp 100.000 ke pereferral langsung + update counter referral siklus
    if (user.referredById) {
      await tx.wallet.update({
        where: { userId: user.referredById },
        data: { referralBalance: { increment: breakdown.directReferralBonus } },
      });
      await tx.ledgerTransaction.create({
        data: {
          userId: user.referredById,
          type: "DIRECT_REFERRAL_BONUS",
          bucket: LedgerBucket.REFERRAL_BALANCE,
          amount: breakdown.directReferralBonus,
          referenceId: deposit.id,
          description: `Bonus referral langsung dari aktivasi Tahap 1`,
        },
      });

      const refCycles = await tx.matrixCycle.findMany({
        where: { userId: user.referredById },
        orderBy: { cycleNumber: "desc" },
        take: 2,
      });
      const latestRefCycle = refCycles[0];
      const prevRefCycle = refCycles[1];

      // Jika siklus sebelumnya sudah selesai Tahap 3 tetapi syarat 5 referral belum genap,
      // referral baru yang terverifikasi tetap melunasi syarat WD Tahap 3 siklus sebelumnya.
      if (
        prevRefCycle &&
        prevRefCycle.status === CycleStatus.STAGE_3_COMPLETED &&
        prevRefCycle.stage3RefCount <
          MATRIX_CONSTANTS.STAGE_REWARDS[3].minReferrals
      ) {
        await tx.matrixCycle.update({
          where: { id: prevRefCycle.id },
          data: { stage3RefCount: { increment: 1 } },
        });
      }

      if (latestRefCycle) {
        await tx.matrixCycle.update({
          where: { id: latestRefCycle.id },
          data: {
            stage1RefCount: { increment: 1 },
            stage2RefCount:
              latestRefCycle.currentStage >= 2 ? { increment: 1 } : undefined,
            stage3RefCount:
              latestRefCycle.currentStage >= 3 ? { increment: 1 } : undefined,
          },
        });
        await tryAdvanceUserStages(user.referredById, tx);
      }
    }

    // 4. Aktifkan siklus member & tempatkan di antrean FIFO Tahap 1
    let cycle = await tx.matrixCycle.findUnique({
      where: {
        userId_cycleNumber: {
          userId: user.id,
          cycleNumber: deposit.cycleNumber,
        },
      },
    });

    if (!cycle) {
      cycle = await tx.matrixCycle.create({
        data: {
          userId: user.id,
          cycleNumber: deposit.cycleNumber,
          status: CycleStatus.STAGE_1_ACTIVE,
          currentStage: 1,
          activatedAt: new Date(),
        },
      });
    } else {
      cycle = await tx.matrixCycle.update({
        where: { id: cycle.id },
        data: {
          status: CycleStatus.STAGE_1_ACTIVE,
          currentStage: 1,
          activatedAt: new Date(),
        },
      });
    }

    await allocateEbooksForPhase(user.id, 1, tx);
    await placeSlotInStage(cycle.id, user.id, 1, tx);

    return { depositId: deposit.id, cycleId: cycle.id };
  });
}
