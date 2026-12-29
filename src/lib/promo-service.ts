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
  PROMO_MAX_ACCOUNTS_PER_SUBBATCH,
  PROMO_MAX_PROGRAM_ACCOUNTS,
  PromoBudgetSimulation,
  computePromoPerAccountCost,
  generateNaturalPromoIdentity,
  simulatePromoBudget,
  splitPromoIntoSubBatches,
} from "./promo-helpers";
import { LARGE_WD_THRESHOLD } from "./anti-fraud";

const PROMO_BUDGET_LOCK_KEY = 928374651;
const PROMO_WORKER_LOCK_KEY = 928374652;
export const PROMO_WORKER_STALE_MS = 180_000; // 3 menit tanpa heartbeat dianggap basi

async function touchWorkerHeartbeat(batchId: string, parentBatchId?: string | null) {
  const now = new Date();
  await prisma.promoBatch.update({
    where: { id: batchId },
    data: { workerHeartbeatAt: now },
  });
  if (parentBatchId) {
    await prisma.promoBatch.update({
      where: { id: parentBatchId },
      data: { workerHeartbeatAt: now },
    });
  }
}

export async function recoverStaleRunningBatches(
  staleMs = PROMO_WORKER_STALE_MS
) {
  const cutoff = new Date(Date.now() - staleMs);
  const res = await prisma.promoBatch.updateMany({
    where: {
      status: PromoBatchStatus.ACTIVE,
      workerStatus: "RUNNING",
      OR: [
        { workerHeartbeatAt: { lt: cutoff } },
        { workerHeartbeatAt: null, updatedAt: { lt: cutoff } },
      ],
    },
    data: {
      workerStatus: "QUEUED",
      workerHeartbeatAt: null,
      failureReason: null,
    },
  });
  return res.count;
}

type DbClient = Prisma.TransactionClient | typeof prisma;

export async function getPromoBudgetContext(
  requestedCount = 1,
  db: DbClient = prisma
): Promise<PromoBudgetSimulation & { depositBankFee: number; wdBankFee: number }> {
  const [
    organicDepAgg,
    wdApprovedAgg,
    wdPendingAgg,
    organicWithdrawableAgg,
    rootPrograms,
    settings,
    gwCfg,
  ] = await Promise.all([
    db.deposit.aggregate({
      where: { status: DepositStatus.APPROVED, fundingSource: "USER" },
      _sum: { baseAmount: true },
    }),
    db.withdrawal.aggregate({
      where: { status: WithdrawalStatus.APPROVED },
      _sum: { grossAmount: true, feeAmount: true },
    }),
    db.withdrawal.aggregate({
      where: { status: WithdrawalStatus.PENDING },
      _sum: { grossAmount: true },
    }),
    db.wallet.aggregate({
      where: { user: { accountType: AccountType.ORGANIC } },
      _sum: {
        referralBalance: true,
        cycleWithdrawableBalance: true,
        consultantBalance: true,
      },
    }),
    // Hitung hanya program induk (parentBatchId: null) agar sub-batch tidak dihitung ganda
    db.promoBatch.findMany({
      where: {
        parentBatchId: null,
        OR: [
          {
            status: {
              in: [PromoBatchStatus.ACTIVE, PromoBatchStatus.PENDING_SECOND_APPROVAL],
            },
          },
          {
            status: PromoBatchStatus.CANCELLED,
            totalActualCost: { gt: 0 },
          },
        ],
      },
      select: {
        status: true,
        workerStatus: true,
        activatedAt: true,
        totalActualCost: true,
        totalEstimatedCost: true,
      },
    }),
    db.systemSetting.findMany({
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

  // Program selesai penuh -> biaya aktual; program dibatalkan -> hanya biaya aktual yang terlanjur terpakai (sisa dilepas);
  // program antre/berjalan/pending persetujuan kedua -> kunci estimasi penuhnya agar tidak ditembus program lain.
  const activePromoUsed = rootPrograms.reduce((sum, b) => {
    if (b.status === PromoBatchStatus.CANCELLED) {
      return sum + b.totalActualCost;
    }
    if (
      b.status === PromoBatchStatus.ACTIVE &&
      b.workerStatus === "DONE" &&
      b.activatedAt !== null
    ) {
      return sum + b.totalActualCost;
    }
    return sum + Math.max(b.totalActualCost, b.totalEstimatedCost);
  }, 0);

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

async function syncBatchAndParentTotals(batchId: string) {
  const target = await prisma.promoBatch.findUnique({
    where: { id: batchId },
    select: { id: true, parentBatchId: true },
  });
  if (!target) return { actualTotalCost: 0, approvedCount: 0 };

  const agg = await prisma.deposit.aggregate({
    where: { promoBatchId: batchId, status: DepositStatus.APPROVED },
    _sum: { totalAmount: true },
    _count: { _all: true },
  });
  const actualTotalCost = agg._sum.totalAmount ?? 0;
  const approvedCount = agg._count._all;

  await prisma.promoBatch.update({
    where: { id: batchId },
    data: {
      totalActualCost: actualTotalCost,
      processedCount: approvedCount,
    },
  });

  if (target.parentBatchId) {
    const subs = await prisma.promoBatch.findMany({
      where: { parentBatchId: target.parentBatchId },
      select: { totalActualCost: true, processedCount: true },
    });
    await prisma.promoBatch.update({
      where: { id: target.parentBatchId },
      data: {
        totalActualCost: subs.reduce((s, b) => s + b.totalActualCost, 0),
        processedCount: subs.reduce((s, b) => s + b.processedCount, 0),
      },
    });
  }

  return { actualTotalCost, approvedCount };
}

async function activatePromoBatchInternal(
  batchId: string,
  actorId: string,
  depositBankFee: number,
  targetReactivateUserIds?: string[]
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

  // Idempoten: lanjutkan deposit PENDING yang sudah terbuat untuk batch ini jika ada
  const existingDeposits = await prisma.deposit.findMany({
    where: { promoBatchId: batch.id },
    orderBy: { createdAt: "asc" },
    select: { id: true, userId: true, status: true },
  });

  const remainingToCreate = Math.max(
    0,
    batch.accountCount - existingDeposits.length
  );

  if (remainingToCreate > 0) {
    if (batch.kind === "REACTIVATION") {
      const existingUserIds = new Set(existingDeposits.map((d) => d.userId));
      const parsedIds =
        targetReactivateUserIds && targetReactivateUserIds.length > 0
          ? targetReactivateUserIds
          : batch.targetUserIdsJson
          ? (JSON.parse(batch.targetUserIdsJson) as string[])
          : [];

      const resetUsers = await prisma.user.findMany({
        where: {
          accountType: AccountType.PROMO,
          ...(parsedIds.length > 0 ? { id: { in: parsedIds } } : {}),
          id: { notIn: Array.from(existingUserIds) },
          cycles: { some: { status: CycleStatus.RESET_AWAITING_DEPOSIT } },
        },
        orderBy: { createdAt: "asc" },
        take: remainingToCreate,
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
      if (eligible.length < remainingToCreate) {
        throw new Error(
          `Hanya tersedia ${eligible.length} akun promosi siap reaktivasi (butuh ${remainingToCreate}).`
        );
      }

      for (const u of eligible) {
        const uniqueCode = crypto.randomInt(100, 999);
        const bd = calculateDepositBreakdown(uniqueCode, depositBankFee);
        await prisma.deposit.create({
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
        });
      }
    } else {
      for (let i = 0; i < remainingToCreate; i++) {
        let createdUserId = "";
        for (let attempt = 0; attempt < 8; attempt++) {
          const idn = generateNaturalPromoIdentity(
            existingDeposits.length + i + attempt * 17 + batch.subBatchIndex * 31
          );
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
        await prisma.deposit.create({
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
        });
      }
    }
  }

  const pendingDeposits = await prisma.deposit.findMany({
    where: { promoBatchId: batch.id, status: DepositStatus.PENDING },
    orderBy: { createdAt: "asc" },
    select: { id: true },
  });

  for (const dep of pendingDeposits) {
    await approveDepositAndPlaceSlot(dep.id, actorId, {
      idempotent: true,
      gatewayPaidAt: new Date(),
      gatewaySummary: {
        fundingSource: "COMPANY_PROMO",
        promoBatchId: batch.id,
        reactivation: batch.kind === "REACTIVATION",
      },
    });
    await syncBatchAndParentTotals(batch.id);
    await touchWorkerHeartbeat(batch.id, batch.parentBatchId);
  }

  const finalSync = await syncBatchAndParentTotals(batch.id);
  if (finalSync.approvedCount >= batch.accountCount) {
    await prisma.promoBatch.update({
      where: { id: batch.id },
      data: {
        status: PromoBatchStatus.ACTIVE,
        workerStatus: "DONE",
        workerHeartbeatAt: new Date(),
        failureReason: null,
        totalActualCost: finalSync.actualTotalCost,
        processedCount: finalSync.approvedCount,
        activatedAt: new Date(),
      },
    });
  }

  return {
    actualTotalCost: finalSync.actualTotalCost,
    depositCount: finalSync.approvedCount,
  };
}

/**
 * Worker berurutan tunggal berbasis PostgreSQL session advisory lock.
 * Memproses sub-batch (maks. 25 akun) satu per satu berdasarkan urutan subBatchIndex
 * agar antrean FIFO deterministik, tahan restart, dan ringan bagi server.
 */
let inProcessWorkerLock = false;

export async function processPromoWorkerQueue(opts?: {
  maxSubBatches?: number;
  staleMs?: number;
}) {
  if (inProcessWorkerLock) {
    return { busy: true, processedSubBatches: 0, recoveredStaleCount: 0 };
  }
  inProcessWorkerLock = true;

  try {
    const lockRows = await prisma.$queryRaw<Array<{ locked: boolean }>>`
      SELECT pg_try_advisory_lock(${PROMO_WORKER_LOCK_KEY}) AS locked
    `;
    if (!lockRows[0]?.locked) {
      return { busy: true, processedSubBatches: 0, recoveredStaleCount: 0 };
    }

    let processedSubBatches = 0;
    let recoveredStaleCount = 0;
    const maxSteps = opts?.maxSubBatches ?? 100;

    try {
      recoveredStaleCount = await recoverStaleRunningBatches(
        opts?.staleMs ?? PROMO_WORKER_STALE_MS
      );
      const gwCfg = await getGatewayRuntimeConfig();

      while (processedSubBatches < maxSteps) {
        const parent = await prisma.promoBatch.findFirst({
          where: {
            parentBatchId: null,
            status: PromoBatchStatus.ACTIVE,
            workerStatus: { in: ["QUEUED", "RUNNING"] },
          },
          orderBy: { createdAt: "asc" },
          select: { id: true, approvedById: true, creatorId: true },
        });
        if (!parent) break;

        const nextSub = await prisma.promoBatch.findFirst({
          where: {
            parentBatchId: parent.id,
            status: PromoBatchStatus.ACTIVE,
            workerStatus: { in: ["RUNNING", "QUEUED"] },
          },
          orderBy: { subBatchIndex: "asc" },
        });

        if (!nextSub) {
          // Cek apakah seluruh sub-batch sudah selesai (atau ada yang FAILED/CANCELLED)
          const remainingBad = await prisma.promoBatch.count({
            where: {
              parentBatchId: parent.id,
              workerStatus: { in: ["FAILED", "QUEUED", "RUNNING"] },
            },
          });
          if (remainingBad === 0) {
            await prisma.promoBatch.update({
              where: { id: parent.id },
              data: {
                workerStatus: "DONE",
                workerHeartbeatAt: new Date(),
                failureReason: null,
                activatedAt: new Date(),
              },
            });
          }
          break;
        }

        const leaseAt = new Date();
        await prisma.promoBatch.update({
          where: { id: parent.id },
          data: {
            workerStatus: "RUNNING",
            workerHeartbeatAt: leaseAt,
            failureReason: null,
          },
        });
        await prisma.promoBatch.update({
          where: { id: nextSub.id },
          data: {
            workerStatus: "RUNNING",
            workerHeartbeatAt: leaseAt,
            failureReason: null,
          },
        });

        const actorId = parent.approvedById ?? parent.creatorId;
        try {
          await activatePromoBatchInternal(
            nextSub.id,
            actorId,
            gwCfg.depositBankFee
          );
          processedSubBatches += 1;

          const stillPending = await prisma.promoBatch.count({
            where: {
              parentBatchId: parent.id,
              status: PromoBatchStatus.ACTIVE,
              workerStatus: { in: ["QUEUED", "RUNNING", "FAILED"] },
            },
          });
          if (stillPending === 0) {
            await prisma.promoBatch.update({
              where: { id: parent.id },
              data: {
                workerStatus: "DONE",
                workerHeartbeatAt: new Date(),
                failureReason: null,
                activatedAt: new Date(),
              },
            });
          }
        } catch (err) {
          const msg =
            err instanceof Error
              ? err.message
              : "Terjadi kesalahan saat mengaktifkan sub-batch promosi.";
          await syncBatchAndParentTotals(nextSub.id);
          await prisma.promoBatch.update({
            where: { id: nextSub.id },
            data: {
              workerStatus: "FAILED",
              workerHeartbeatAt: new Date(),
              failureReason: msg,
            },
          });
          await prisma.promoBatch.update({
            where: { id: parent.id },
            data: {
              workerStatus: "FAILED",
              workerHeartbeatAt: new Date(),
              failureReason: `Sub-batch #${nextSub.subBatchIndex} gagal: ${msg}`,
            },
          });
          break;
        }
      }
    } finally {
      await prisma.$queryRaw`SELECT pg_advisory_unlock(${PROMO_WORKER_LOCK_KEY})`;
    }

    return { busy: false, processedSubBatches, recoveredStaleCount };
  } finally {
    inProcessWorkerLock = false;
  }
}

export function kickPromoWorkerAsync() {
  setTimeout(() => {
    void processPromoWorkerQueue().catch(() => {
      // Error sudah dicatat pada failureReason sub-batch di DB
    });
  }, 10);
}

export async function retryPromoBatchActivation(params: {
  batchId: string;
  actorId: string;
}) {
  const { batchId } = params;
  const target = await prisma.promoBatch.findUnique({ where: { id: batchId } });
  if (!target) {
    throw new Error("Batch atau sub-batch promosi tidak ditemukan.");
  }

  const parentId = target.parentBatchId ?? target.id;
  const parent = await prisma.promoBatch.findUniqueOrThrow({
    where: { id: parentId },
  });
  if (parent.status !== PromoBatchStatus.ACTIVE) {
    throw new Error(
      "Hanya program berstatus aktif yang dapat dilanjutkan."
    );
  }

  await prisma.promoBatch.updateMany({
    where: {
      parentBatchId: parent.id,
      workerStatus: "FAILED",
      ...(target.parentBatchId ? { id: target.id } : {}),
    },
    data: {
      workerStatus: "QUEUED",
      failureReason: null,
    },
  });

  await prisma.promoBatch.update({
    where: { id: parent.id },
    data: {
      workerStatus: "QUEUED",
      failureReason: null,
    },
  });

  const workerResult = await processPromoWorkerQueue();
  const fresh = await prisma.promoBatch.findUniqueOrThrow({
    where: { id: parent.id },
  });
  return {
    alreadyCompleted: fresh.workerStatus === "DONE",
    batch: fresh,
    workerResult,
  };
}

export async function cancelPromoProgram(params: {
  batchId: string;
  actorId: string;
  reason?: string;
}) {
  const { batchId, reason } = params;
  const parent = await prisma.promoBatch.findUnique({ where: { id: batchId } });
  if (!parent || parent.parentBatchId !== null) {
    throw new Error("Program promosi induk tidak ditemukan.");
  }
  if (parent.status === PromoBatchStatus.CANCELLED) {
    throw new Error("Program promosi ini sudah dibatalkan.");
  }
  if (parent.status === PromoBatchStatus.ACTIVE && parent.workerStatus === "DONE") {
    throw new Error("Program yang sudah selesai penuh tidak dapat dibatalkan.");
  }

  await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(${PROMO_BUDGET_LOCK_KEY})`;

    const staleCutoff = new Date(Date.now() - PROMO_WORKER_STALE_MS);
    await tx.promoBatch.updateMany({
      where: {
        parentBatchId: parent.id,
        OR: [
          { workerStatus: { in: ["PENDING_APPROVAL", "QUEUED", "FAILED"] } },
          {
            workerStatus: "RUNNING",
            OR: [
              { workerHeartbeatAt: { lt: staleCutoff } },
              { workerHeartbeatAt: null, updatedAt: { lt: staleCutoff } },
            ],
          },
        ],
      },
      data: {
        status: PromoBatchStatus.CANCELLED,
        workerStatus: "CANCELLED",
        failureReason: reason?.trim() || "Dibatalkan oleh Pengembang Sistem.",
      },
    });

    const doneSubs = await tx.promoBatch.findMany({
      where: { parentBatchId: parent.id, workerStatus: "DONE" },
      select: { totalActualCost: true, processedCount: true },
    });

    await tx.promoBatch.update({
      where: { id: parent.id },
      data: {
        status: PromoBatchStatus.CANCELLED,
        workerStatus: "CANCELLED",
        failureReason: reason?.trim() || "Dibatalkan oleh Pengembang Sistem.",
        totalActualCost: doneSubs.reduce((s, b) => s + b.totalActualCost, 0),
        processedCount: doneSubs.reduce((s, b) => s + b.processedCount, 0),
      },
    });
  });

  return prisma.promoBatch.findUniqueOrThrow({ where: { id: parent.id } });
}

async function createPromoBatchLocked(params: {
  developerId: string;
  accountCount: number;
  idempotencyKey: string;
  kind: "NEW" | "REACTIVATION";
  targetReactivateUserIds?: string[];
  runWorkerInline?: boolean;
}) {
  const {
    developerId,
    accountCount,
    idempotencyKey,
    kind,
    targetReactivateUserIds,
    runWorkerInline = false,
  } = params;
  if (
    !Number.isInteger(accountCount) ||
    accountCount < 1 ||
    accountCount > PROMO_MAX_PROGRAM_ACCOUNTS
  ) {
    throw new Error(
      `Jumlah akun per program minimal 1 dan maksimal ${PROMO_MAX_PROGRAM_ACCOUNTS} akun.`
    );
  }

  const txResult = await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(${PROMO_BUDGET_LOCK_KEY})`;

    const existingIdem = await tx.promoBatch.findUnique({
      where: { idempotencyKey },
    });
    if (existingIdem) {
      return { alreadyProcessed: true as const, batch: existingIdem };
    }

    const ctx = await getPromoBudgetContext(accountCount, tx);
    if (!ctx.withinBudget) {
      throw new Error(
        `Anggaran program melebihi batas 10% kas bebas (maksimum saat ini ${ctx.maxRecommendedAccounts} akun).`
      );
    }

    const dev = await tx.user.findUnique({
      where: { id: developerId },
      include: { bankAccount: true },
    });
    if (!dev || dev.role !== UserRole.DEVELOPER) {
      throw new Error(
        "Hanya Pengembang Sistem yang dapat membuat program promosi."
      );
    }
    if (!dev.bankAccount || !dev.bankAccount.isLocked) {
      throw new Error(
        "Kunci rekening Developer terlebih dahulu di Profil sebelum membuat program promosi."
      );
    }

    const prefix = kind === "REACTIVATION" ? "PROMO-RE" : "PROMO";
    const baseCode = `${prefix}-${new Date()
      .toISOString()
      .slice(0, 10)
      .replace(/-/g, "")}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`;
    const perAccountCost = computePromoPerAccountCost(ctx.depositBankFee);
    const totalEstimatedCost = accountCount * perAccountCost;
    const needsSecond = totalEstimatedCost >= LARGE_WD_THRESHOLD;
    const chunks = splitPromoIntoSubBatches(
      accountCount,
      PROMO_MAX_ACCOUNTS_PER_SUBBATCH
    );

    const parent = await tx.promoBatch.create({
      data: {
        code: baseCode,
        kind,
        parentBatchId: null,
        subBatchIndex: 0,
        subBatchTotal: chunks.length,
        creatorId: developerId,
        accountCount,
        processedCount: 0,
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
        workerStatus: needsSecond ? "PENDING_APPROVAL" : "QUEUED",
        requiresSecondApproval: needsSecond,
        firstCheckedById: developerId,
        firstCheckedAt: new Date(),
        ...(!needsSecond
          ? { approvedById: developerId, approvedAt: new Date() }
          : {}),
        idempotencyKey,
      },
    });

    let offset = 0;
    for (let idx = 0; idx < chunks.length; idx++) {
      const chunkSize = chunks[idx];
      const subIds = targetReactivateUserIds
        ? targetReactivateUserIds.slice(offset, offset + chunkSize)
        : undefined;
      offset += chunkSize;

      await tx.promoBatch.create({
        data: {
          code: `${baseCode}-S${idx + 1}`,
          kind,
          parentBatchId: parent.id,
          subBatchIndex: idx + 1,
          subBatchTotal: chunks.length,
          creatorId: developerId,
          accountCount: chunkSize,
          processedCount: 0,
          perAccountCost,
          totalEstimatedCost: chunkSize * perAccountCost,
          totalActualCost: 0,
          companyFreeCashSnapshot: ctx.companyFreeCash,
          wdReserveSnapshot: ctx.wdReserve,
          budgetLimitSnapshot: ctx.budgetLimit10Pct,
          budgetUsedBeforeSnapshot: ctx.activePromoUsed,
          status: needsSecond
            ? PromoBatchStatus.PENDING_SECOND_APPROVAL
            : PromoBatchStatus.ACTIVE,
          workerStatus: needsSecond ? "PENDING_APPROVAL" : "QUEUED",
          targetUserIdsJson: subIds ? JSON.stringify(subIds) : null,
          requiresSecondApproval: false,
          firstCheckedById: developerId,
          firstCheckedAt: new Date(),
          ...(!needsSecond
            ? { approvedById: developerId, approvedAt: new Date() }
            : {}),
          idempotencyKey: `${idempotencyKey}#sub-${idx + 1}`,
        },
      });
    }

    return {
      alreadyProcessed: false as const,
      batch: parent,
      needsSecond,
    };
  });

  if (txResult.alreadyProcessed) {
    return { alreadyProcessed: true, batch: txResult.batch };
  }

  if (!txResult.needsSecond) {
    if (runWorkerInline) {
      await processPromoWorkerQueue();
    } else {
      // Proses maksimal 1 sub-batch langsung pada request (aman di serverless), sisanya diteruskan async & saat polling
      await processPromoWorkerQueue({ maxSubBatches: 1 });
      kickPromoWorkerAsync();
    }
  }

  const fresh = await prisma.promoBatch.findUniqueOrThrow({
    where: { id: txResult.batch.id },
  });
  return { alreadyProcessed: false, batch: fresh };
}

export async function createPromoBatch(params: {
  developerId: string;
  accountCount: number;
  idempotencyKey: string;
  kind?: "NEW" | "REACTIVATION";
  runWorkerInline?: boolean;
}) {
  return createPromoBatchLocked({
    developerId: params.developerId,
    accountCount: params.accountCount,
    idempotencyKey: params.idempotencyKey,
    kind: params.kind ?? "NEW",
    runWorkerInline: params.runWorkerInline,
  });
}

export async function createReactivationPromoBatch(params: {
  developerId: string;
  accountIds?: string[];
  idempotencyKey: string;
  runWorkerInline?: boolean;
}) {
  const requestedIds = Array.isArray(params.accountIds)
    ? params.accountIds.map(String).filter(Boolean).slice(0, PROMO_MAX_PROGRAM_ACCOUNTS)
    : [];

  const candidates = await prisma.user.findMany({
    where: {
      accountType: AccountType.PROMO,
      ...(requestedIds.length > 0 ? { id: { in: requestedIds } } : {}),
      cycles: {
        some: { status: CycleStatus.RESET_AWAITING_DEPOSIT },
      },
    },
    take: PROMO_MAX_PROGRAM_ACCOUNTS,
    orderBy: { createdAt: "asc" },
    select: { id: true },
  });

  if (candidates.length === 0) {
    throw new Error("Tidak ada akun promosi yang menunggu deposit reaktivasi.");
  }

  return createPromoBatchLocked({
    developerId: params.developerId,
    accountCount: candidates.length,
    idempotencyKey: params.idempotencyKey,
    kind: "REACTIVATION",
    targetReactivateUserIds: candidates.map((c) => c.id),
    runWorkerInline: params.runWorkerInline,
  });
}

export async function approveSecondPromoBatch(params: {
  batchId: string;
  approverId: string;
  runWorkerInline?: boolean;
}) {
  const { batchId, approverId, runWorkerInline = false } = params;

  const lockResult = await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(${PROMO_BUDGET_LOCK_KEY})`;

    const batch = await tx.promoBatch.findUnique({
      where: { id: batchId },
    });
    if (!batch || batch.parentBatchId !== null) {
      throw new Error("Program promosi tidak ditemukan.");
    }
    if (batch.status !== PromoBatchStatus.PENDING_SECOND_APPROVAL) {
      throw new Error("Program promosi ini tidak menunggu persetujuan kedua.");
    }
    if (batch.firstCheckedById === approverId) {
      throw new Error(
        "Persetujuan kedua harus dilakukan oleh admin atau pengembang yang berbeda dari pembuat program."
      );
    }

    const ctx = await getPromoBudgetContext(0, tx);
    if (ctx.activePromoUsed > ctx.budgetLimit10Pct) {
      throw new Error(
        "Sisa anggaran promosi 10% sudah tidak mencukupi untuk menyetujui program ini."
      );
    }

    const now = new Date();
    await tx.promoBatch.update({
      where: { id: batch.id },
      data: {
        status: PromoBatchStatus.ACTIVE,
        workerStatus: "QUEUED",
        approvedById: approverId,
        approvedAt: now,
      },
    });
    await tx.promoBatch.updateMany({
      where: { parentBatchId: batch.id },
      data: {
        status: PromoBatchStatus.ACTIVE,
        workerStatus: "QUEUED",
        approvedById: approverId,
        approvedAt: now,
      },
    });

    return { batchId: batch.id };
  });

  if (runWorkerInline) {
    await processPromoWorkerQueue();
  } else {
    // Proses maksimal 1 sub-batch langsung pada request persetujuan (aman di serverless), sisanya diteruskan async & saat polling
    await processPromoWorkerQueue({ maxSubBatches: 1 });
    kickPromoWorkerAsync();
  }
  return prisma.promoBatch.findUniqueOrThrow({ where: { id: lockResult.batchId } });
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
      where: {
        accountType: AccountType.PROMO,
        OR: [{ promoBatchId: batchId }, { promoBatch: { parentBatchId: batchId } }],
      },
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
