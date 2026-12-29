import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  CycleStatus,
  Prisma,
  PromoBatchStatus,
  UserRole,
  WithdrawalStatus,
} from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import {
  approveSecondPromoBatch,
  approveSecondPromoBatchWd,
  cancelPromoProgram,
  createPromoBatch,
  createReactivationPromoBatch,
  getPromoBudgetContext,
  kickPromoWorkerAsync,
  processPromoWorkerQueue,
  retryPromoBatchActivation,
  withdrawPromoBatch,
} from "@/lib/promo-service";
import {
  PROMO_MAX_PROGRAM_ACCOUNTS,
  formatPromoBatchStatusLabel,
  formatPromoWorkerStatusLabel,
} from "@/lib/promo-helpers";
import { maskAccountNumber } from "@/lib/dashboard-helpers";

function maskBankSnapshot(json: string | null): string {
  if (!json) return "-";
  try {
    const p = JSON.parse(json) as {
      bankName?: string;
      accountNumber?: string;
    };
    const bank = p.bankName || "Rekening";
    const num = p.accountNumber ? maskAccountNumber(p.accountNumber) : "****";
    return `${bank} ${num}`;
  } catch {
    return "Rekening tersamar";
  }
}

export async function GET(request: NextRequest) {
  const auth = await requireRole([UserRole.DEVELOPER, UserRole.ADMIN_MEMBER]);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const sp = request.nextUrl.searchParams;
  const summaryOnly = sp.get("summaryOnly") === "1";
  const requestedCount = Math.min(
    PROMO_MAX_PROGRAM_ACCOUNTS,
    Math.max(1, Number(sp.get("requestedCount") ?? 1) || 1)
  );
  const q = (sp.get("q") ?? "").trim();
  const statusFilter = (sp.get("status") ?? "ALL").trim();
  const batchIdFilter = (sp.get("batchId") ?? "").trim();
  const cursor = Math.max(0, Number(sp.get("cursor") ?? 0) || 0);
  const limit = 25;

  const isDeveloper = auth.session.role === UserRole.DEVELOPER;

  // Pastikan pekerjaan worker tetap maju secara terbatas (max 1 sub-batch) saat request/polling, serta ambil alih RUNNING basi
  const activeJobCount = await prisma.promoBatch.count({
    where: {
      parentBatchId: null,
      status: PromoBatchStatus.ACTIVE,
      workerStatus: { in: ["QUEUED", "RUNNING"] },
    },
  });
  if (activeJobCount > 0) {
    await processPromoWorkerQueue({ maxSubBatches: 1 });
    kickPromoWorkerAsync();
  }

  const [
    budgetContext,
    batches,
    pendingSecondWds,
    totalStage1OpenSlots,
    promoStage1OpenSlots,
  ] = await Promise.all([
    isDeveloper ? getPromoBudgetContext(requestedCount) : Promise.resolve(null),
    prisma.promoBatch.findMany({
      where: {
        parentBatchId: null,
      },
      orderBy: { createdAt: "desc" },
      take: 30,
      include: {
        creator: { select: { username: true } },
        approvedBy: { select: { username: true } },
        subBatches: {
          orderBy: { subBatchIndex: "asc" },
          select: {
            id: true,
            code: true,
            subBatchIndex: true,
            accountCount: true,
            processedCount: true,
            totalEstimatedCost: true,
            totalActualCost: true,
            status: true,
            workerStatus: true,
            failureReason: true,
            activatedAt: true,
          },
        },
      },
    }),
    prisma.withdrawal.findMany({
      where: {
        promoBatchId: { not: null },
        status: WithdrawalStatus.PENDING,
      },
      orderBy: { createdAt: "desc" },
      take: 20,
      select: {
        id: true,
        promoBatchId: true,
        grossAmount: true,
        feeAmount: true,
        bankFee: true,
        netAmount: true,
        bankSnapshotJson: true,
        firstCheckedById: true,
        createdAt: true,
        user: { select: { username: true } },
      },
    }),
    isDeveloper && !summaryOnly
      ? prisma.matrixSlot.count({ where: { stage: 1, isFull: false } })
      : Promise.resolve(0),
    isDeveloper && !summaryOnly
      ? prisma.matrixSlot.count({
          where: {
            stage: 1,
            isFull: false,
            cycle: { user: { accountType: "PROMO" } },
          },
        })
      : Promise.resolve(0),
  ]);

  const subBatchParentMap = new Map<string, string>();
  const allBatchIdsForWallet: string[] = [];
  for (const b of batches) {
    allBatchIdsForWallet.push(b.id);
    subBatchParentMap.set(b.id, b.id);
    for (const s of b.subBatches) {
      allBatchIdsForWallet.push(s.id);
      subBatchParentMap.set(s.id, b.id);
    }
  }

  const promoWallets =
    isDeveloper && !summaryOnly && allBatchIdsForWallet.length > 0
      ? await prisma.user.findMany({
          where: {
            accountType: "PROMO",
            promoBatchId: { in: allBatchIdsForWallet },
          },
          select: {
            promoBatchId: true,
            wallet: {
              select: {
                referralBalance: true,
                cycleWithdrawableBalance: true,
              },
            },
          },
        })
      : [];

  const batchWithdrawableMap = new Map<string, number>();
  for (const row of promoWallets) {
    if (!row.promoBatchId || !row.wallet) continue;
    const rootId = subBatchParentMap.get(row.promoBatchId) ?? row.promoBatchId;
    const prev = batchWithdrawableMap.get(rootId) ?? 0;
    batchWithdrawableMap.set(
      rootId,
      prev + row.wallet.referralBalance + row.wallet.cycleWithdrawableBalance
    );
  }

  let accounts: Array<{
    id: string;
    username: string;
    fullName: string;
    city: string;
    promoBatchId: string | null;
    createdAt: string;
    wallet: {
      referralBalance: number;
      cycleWithdrawableBalance: number;
      totalWithdrawn: number;
    } | null;
    latestCycle: {
      cycleNumber: number;
      status: string;
      currentStage: number;
      stage1RefCount: number;
      stage2RefCount: number;
      stage3RefCount: number;
    } | null;
  }> = [];
  let totalAccounts = 0;
  let nextCursor: number | null = null;
  let reactivableCount = 0;

  if (isDeveloper && !summaryOnly) {
    const where: Prisma.UserWhereInput = {
      accountType: "PROMO",
      ...(batchIdFilter ? { promoBatchId: batchIdFilter } : {}),
      ...(q
        ? {
            OR: [
              { fullName: { contains: q, mode: "insensitive" } },
              { username: { contains: q, mode: "insensitive" } },
              { city: { contains: q, mode: "insensitive" } },
            ],
          }
        : {}),
      ...(statusFilter !== "ALL"
        ? {
            cycles: {
              some: { status: statusFilter as CycleStatus },
            },
          }
        : {}),
    };

    const [rows, total, reactivable] = await Promise.all([
      prisma.user.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: cursor,
        take: limit + 1,
        select: {
          id: true,
          username: true,
          fullName: true,
          city: true,
          promoBatchId: true,
          createdAt: true,
          wallet: {
            select: {
              referralBalance: true,
              cycleWithdrawableBalance: true,
              totalWithdrawn: true,
            },
          },
          cycles: {
            orderBy: { cycleNumber: "desc" },
            take: 1,
            select: {
              cycleNumber: true,
              status: true,
              currentStage: true,
              stage1RefCount: true,
              stage2RefCount: true,
              stage3RefCount: true,
            },
          },
        },
      }),
      prisma.user.count({ where }),
      prisma.user.count({
        where: {
          accountType: "PROMO",
          cycles: { some: { status: CycleStatus.RESET_AWAITING_DEPOSIT } },
        },
      }),
    ]);

    const hasMore = rows.length > limit;
    const sliced = hasMore ? rows.slice(0, limit) : rows;
    nextCursor = hasMore ? cursor + limit : null;
    totalAccounts = total;
    reactivableCount = reactivable;
    accounts = sliced.map((u) => ({
      id: u.id,
      username: u.username,
      fullName: u.fullName,
      city: u.city,
      promoBatchId: u.promoBatchId,
      createdAt: u.createdAt.toISOString(),
      wallet: u.wallet,
      latestCycle: u.cycles[0] ?? null,
    }));
  }

  return NextResponse.json({
    role: auth.session.role,
    actorId: auth.session.userId,
    summaryOnly,
    budgetContext,
    fifoDominance:
      isDeveloper && !summaryOnly
        ? {
            totalStage1OpenSlots,
            promoStage1OpenSlots,
            promoSharePct:
              totalStage1OpenSlots > 0
                ? Math.round((promoStage1OpenSlots / totalStage1OpenSlots) * 100)
                : 0,
          }
        : null,
    batches: batches.map((b) => ({
      id: b.id,
      code: b.code,
      kind: b.kind,
      accountCount: b.accountCount,
      processedCount: b.processedCount,
      subBatchTotal: b.subBatchTotal,
      perAccountCost: isDeveloper ? b.perAccountCost : 0,
      totalEstimatedCost: b.totalEstimatedCost,
      totalActualCost: b.totalActualCost,
      status: b.status,
      statusLabel: formatPromoBatchStatusLabel(b.status),
      workerStatus: b.workerStatus,
      workerStatusLabel: formatPromoWorkerStatusLabel(b.workerStatus, b.status),
      failureReason: b.failureReason,
      requiresSecondApproval: b.requiresSecondApproval,
      firstCheckedById: b.firstCheckedById,
      creatorUsername: b.creator.username,
      approvedByUsername: b.approvedBy?.username ?? null,
      withdrawableTotal: isDeveloper ? batchWithdrawableMap.get(b.id) ?? 0 : 0,
      createdAt: b.createdAt.toISOString(),
      activatedAt: b.activatedAt?.toISOString() ?? null,
      subBatches: b.subBatches.map((s) => ({
        id: s.id,
        code: s.code,
        subBatchIndex: s.subBatchIndex,
        accountCount: s.accountCount,
        processedCount: s.processedCount,
        totalEstimatedCost: s.totalEstimatedCost,
        totalActualCost: s.totalActualCost,
        status: s.status,
        workerStatus: s.workerStatus,
        workerStatusLabel: formatPromoWorkerStatusLabel(s.workerStatus, s.status),
        failureReason: s.failureReason,
        activatedAt: s.activatedAt?.toISOString() ?? null,
      })),
    })),
    pendingSecondWds: pendingSecondWds.map((w) => ({
      id: w.id,
      promoBatchId: w.promoBatchId,
      grossAmount: w.grossAmount,
      feeAmount: w.feeAmount,
      bankFee: w.bankFee,
      netAmount: w.netAmount,
      maskedBankLabel: maskBankSnapshot(w.bankSnapshotJson),
      firstCheckedById: w.firstCheckedById,
      creatorUsername: w.user.username,
      createdAt: w.createdAt.toISOString(),
    })),
    accounts,
    totalAccounts,
    nextCursor,
    reactivableCount,
  });
}

export async function POST(request: NextRequest) {
  const auth = await requireRole([UserRole.DEVELOPER, UserRole.ADMIN_MEMBER]);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { error: "Format permintaan tidak valid." },
      { status: 400 }
    );
  }

  const action = String(body.action ?? "");
  const isDeveloper = auth.session.role === UserRole.DEVELOPER;

  try {
    if (action === "APPROVE_BATCH_SECOND") {
      const batchId = String(body.batchId ?? "").trim();
      if (!batchId) {
        return NextResponse.json(
          { error: "ID batch promosi wajib diisi." },
          { status: 400 }
        );
      }
      const batch = await approveSecondPromoBatch({
        batchId,
        approverId: auth.session.userId,
        runWorkerInline: Boolean(body.runWorkerInline),
      });
      await prisma.auditLog.create({
        data: {
          actorId: auth.session.userId,
          action: "PROMO_BATCH_SECOND_APPROVED",
          metadataJson: JSON.stringify({
            batchId: batch.id,
            code: batch.code,
            accountCount: batch.accountCount,
            totalActualCost: batch.totalActualCost,
          }),
        },
      });
      return NextResponse.json({ ok: true, batch });
    }

    if (action === "APPROVE_WD_SECOND") {
      const withdrawalId = String(body.withdrawalId ?? "").trim();
      if (!withdrawalId) {
        return NextResponse.json(
          { error: "ID penarikan batch wajib diisi." },
          { status: 400 }
        );
      }
      const wd = await approveSecondPromoBatchWd({
        withdrawalId,
        approverId: auth.session.userId,
      });
      await prisma.auditLog.create({
        data: {
          actorId: auth.session.userId,
          action: "PROMO_BATCH_WD_SECOND_APPROVED",
          metadataJson: JSON.stringify({
            withdrawalId: wd.id,
            promoBatchId: wd.promoBatchId,
            grossAmount: wd.grossAmount,
            netAmount: wd.netAmount,
          }),
        },
      });
      return NextResponse.json({ ok: true, withdrawal: wd });
    }

    if (!isDeveloper) {
      return NextResponse.json(
        {
          error:
            "Hanya Pengembang Sistem yang dapat mengelola pembuatan dan penarikan akun promosi.",
        },
        { status: 403 }
      );
    }

    if (action === "SIMULATE") {
      const accountCount = Math.min(
        PROMO_MAX_PROGRAM_ACCOUNTS,
        Math.max(1, Number(body.accountCount ?? 1) || 1)
      );
      const budgetContext = await getPromoBudgetContext(accountCount);
      return NextResponse.json({ ok: true, budgetContext });
    }

    if (action === "CREATE_BATCH") {
      const accountCount = Number(body.accountCount ?? 0);
      const idempotencyKey =
        String(body.idempotencyKey ?? "").trim() ||
        `promo-batch-${crypto.randomUUID()}`;

      const result = await createPromoBatch({
        developerId: auth.session.userId,
        accountCount,
        idempotencyKey,
        kind: "NEW",
        runWorkerInline: Boolean(body.runWorkerInline),
      });

      if (!result.alreadyProcessed) {
        await prisma.auditLog.create({
          data: {
            actorId: auth.session.userId,
            action: "PROMO_BATCH_CREATED",
            metadataJson: JSON.stringify({
              batchId: result.batch.id,
              code: result.batch.code,
              accountCount: result.batch.accountCount,
              subBatchTotal: result.batch.subBatchTotal,
              status: result.batch.status,
              totalEstimatedCost: result.batch.totalEstimatedCost,
            }),
          },
        });
      }

      return NextResponse.json({ ok: true, ...result });
    }

    if (action === "RETRY_ACTIVATION" || action === "RETRY_SUBBATCH") {
      const batchId = String(body.batchId ?? "").trim();
      if (!batchId) {
        return NextResponse.json(
          { error: "ID batch atau sub-batch promosi wajib diisi." },
          { status: 400 }
        );
      }
      const result = await retryPromoBatchActivation({
        batchId,
        actorId: auth.session.userId,
      });
      await prisma.auditLog.create({
        data: {
          actorId: auth.session.userId,
          action: "PROMO_BATCH_RETRY_ACTIVATION",
          metadataJson: JSON.stringify({
            batchId: result.batch.id,
            code: result.batch.code,
            totalActualCost: result.batch.totalActualCost,
            workerStatus: result.batch.workerStatus,
          }),
        },
      });
      return NextResponse.json({ ok: true, ...result });
    }

    if (action === "CANCEL_PROGRAM") {
      const batchId = String(body.batchId ?? "").trim();
      if (!batchId) {
        return NextResponse.json(
          { error: "ID program promosi wajib diisi." },
          { status: 400 }
        );
      }
      const batch = await cancelPromoProgram({
        batchId,
        actorId: auth.session.userId,
        reason: typeof body.reason === "string" ? body.reason : undefined,
      });
      await prisma.auditLog.create({
        data: {
          actorId: auth.session.userId,
          action: "PROMO_PROGRAM_CANCELLED",
          metadataJson: JSON.stringify({
            batchId: batch.id,
            code: batch.code,
            totalActualCost: batch.totalActualCost,
          }),
        },
      });
      return NextResponse.json({ ok: true, batch });
    }

    if (action === "RESUME_WORKER") {
      const workerResult = await processPromoWorkerQueue();
      return NextResponse.json({ ok: true, workerResult });
    }

    if (action === "CREATE_REACTIVATION_BATCH") {
      const idempotencyKey =
        String(body.idempotencyKey ?? "").trim() ||
        `promo-reactivate-${crypto.randomUUID()}`;
      const requestedIds = Array.isArray(body.accountIds)
        ? body.accountIds
            .map(String)
            .filter(Boolean)
            .slice(0, PROMO_MAX_PROGRAM_ACCOUNTS)
        : [];

      const result = await createReactivationPromoBatch({
        developerId: auth.session.userId,
        accountIds: requestedIds,
        idempotencyKey,
        runWorkerInline: Boolean(body.runWorkerInline),
      });

      if (!result.alreadyProcessed) {
        await prisma.auditLog.create({
          data: {
            actorId: auth.session.userId,
            action: "PROMO_REACTIVATION_BATCH",
            metadataJson: JSON.stringify({
              batchId: result.batch.id,
              code: result.batch.code,
              accountCount: result.batch.accountCount,
              status: result.batch.status,
              totalActualCost: result.batch.totalActualCost,
            }),
          },
        });
      }

      return NextResponse.json({ ok: true, ...result });
    }

    if (action === "WITHDRAW_BATCH") {
      const batchId = String(body.batchId ?? "").trim();
      if (!batchId) {
        return NextResponse.json(
          { error: "ID batch promosi wajib diisi." },
          { status: 400 }
        );
      }
      const idempotencyKey =
        String(body.idempotencyKey ?? "").trim() ||
        `promo-wd-${batchId}-${crypto.randomUUID()}`;

      const result = await withdrawPromoBatch({
        batchId,
        actorId: auth.session.userId,
        idempotencyKey,
      });

      if (!result.alreadyProcessed) {
        await prisma.auditLog.create({
          data: {
            actorId: auth.session.userId,
            action: "PROMO_BATCH_WD_REQUESTED",
            metadataJson: JSON.stringify({
              withdrawalId: result.withdrawal.id,
              batchId,
              grossAmount: result.withdrawal.grossAmount,
              netAmount: result.withdrawal.netAmount,
              status: result.withdrawal.status,
            }),
          },
        });
      }

      return NextResponse.json({ ok: true, ...result });
    }

    if (action === "INSPECT_ACCOUNT") {
      const userId = String(body.userId ?? "").trim();
      if (!userId) {
        return NextResponse.json(
          { error: "ID akun promosi wajib diisi." },
          { status: 400 }
        );
      }
      const detail = await prisma.user.findUnique({
        where: { id: userId },
        select: {
          id: true,
          username: true,
          fullName: true,
          city: true,
          accountType: true,
          promoBatchId: true,
          createdAt: true,
          bankAccount: {
            select: { bankName: true, accountNumber: true, isLocked: true },
          },
          wallet: {
            select: {
              referralBalance: true,
              cycleWithdrawableBalance: true,
              totalWithdrawn: true,
            },
          },
          cycles: {
            orderBy: { cycleNumber: "desc" },
            take: 5,
            select: {
              cycleNumber: true,
              status: true,
              currentStage: true,
              stage1RefCount: true,
              stage2RefCount: true,
              stage3RefCount: true,
            },
          },
          ledgerEntries: {
            orderBy: { createdAt: "desc" },
            take: 10,
            select: {
              id: true,
              type: true,
              bucket: true,
              amount: true,
              description: true,
              createdAt: true,
            },
          },
        },
      });
      if (!detail || detail.accountType !== "PROMO") {
        return NextResponse.json(
          { error: "Akun promosi tidak ditemukan." },
          { status: 404 }
        );
      }

      await prisma.auditLog.create({
        data: {
          actorId: auth.session.userId,
          action: "PROMO_ACCOUNT_INSPECTED",
          targetUserId: detail.id,
          metadataJson: JSON.stringify({ username: detail.username }),
        },
      });

      return NextResponse.json({
        ok: true,
        account: {
          id: detail.id,
          username: detail.username,
          fullName: detail.fullName,
          city: detail.city,
          promoBatchId: detail.promoBatchId,
          createdAt: detail.createdAt.toISOString(),
          maskedBank: detail.bankAccount
            ? `${detail.bankAccount.bankName} ${maskAccountNumber(
                detail.bankAccount.accountNumber
              )}`
            : "-",
          wallet: detail.wallet,
          cycles: detail.cycles,
          ledgerTransactions: detail.ledgerEntries.map((l) => ({
            ...l,
            createdAt: l.createdAt.toISOString(),
          })),
        },
      });
    }

    return NextResponse.json(
      { error: "Aksi promosi tidak dikenal." },
      { status: 400 }
    );
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Gagal memproses operasi promosi.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
