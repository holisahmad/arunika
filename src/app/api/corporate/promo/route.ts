import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  CycleStatus,
  DepositStatus,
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
  createPromoBatch,
  getPromoBudgetContext,
  withdrawPromoBatch,
} from "@/lib/promo-service";
import { approveDepositAndPlaceSlot } from "@/lib/matrix-engine";
import { calculateDepositBreakdown } from "@/lib/matrix-math";
import {
  computePromoPerAccountCost,
  formatPromoBatchStatusLabel,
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
  const requestedCount = Math.min(
    50,
    Math.max(1, Number(sp.get("requestedCount") ?? 1) || 1)
  );
  const q = (sp.get("q") ?? "").trim();
  const statusFilter = (sp.get("status") ?? "ALL").trim();
  const batchIdFilter = (sp.get("batchId") ?? "").trim();
  const cursor = Math.max(0, Number(sp.get("cursor") ?? 0) || 0);
  const limit = 25;

  const isDeveloper = auth.session.role === UserRole.DEVELOPER;

  const [budgetContext, batches, pendingSecondWds] = await Promise.all([
    getPromoBudgetContext(requestedCount),
    prisma.promoBatch.findMany({
      where: isDeveloper
        ? undefined
        : { status: PromoBatchStatus.PENDING_SECOND_APPROVAL },
      orderBy: { createdAt: "desc" },
      take: 30,
      include: {
        creator: { select: { username: true } },
        approvedBy: { select: { username: true } },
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
  ]);

  const batchIds = batches.map((b) => b.id);
  const promoWallets =
    isDeveloper && batchIds.length > 0
      ? await prisma.user.findMany({
          where: {
            accountType: "PROMO",
            promoBatchId: { in: batchIds },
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
    const prev = batchWithdrawableMap.get(row.promoBatchId) ?? 0;
    batchWithdrawableMap.set(
      row.promoBatchId,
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

  if (isDeveloper) {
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
    budgetContext,
    batches: batches.map((b) => ({
      id: b.id,
      code: b.code,
      kind: b.kind,
      accountCount: b.accountCount,
      perAccountCost: b.perAccountCost,
      totalEstimatedCost: b.totalEstimatedCost,
      totalActualCost: b.totalActualCost,
      status: b.status,
      statusLabel: formatPromoBatchStatusLabel(b.status),
      requiresSecondApproval: b.requiresSecondApproval,
      firstCheckedById: b.firstCheckedById,
      creatorUsername: b.creator.username,
      approvedByUsername: b.approvedBy?.username ?? null,
      withdrawableTotal: batchWithdrawableMap.get(b.id) ?? 0,
      createdAt: b.createdAt.toISOString(),
      activatedAt: b.activatedAt?.toISOString() ?? null,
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
        50,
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
              status: result.batch.status,
              totalEstimatedCost: result.batch.totalEstimatedCost,
            }),
          },
        });
      }

      return NextResponse.json({ ok: true, ...result });
    }

    if (action === "CREATE_REACTIVATION_BATCH") {
      const idempotencyKey =
        String(body.idempotencyKey ?? "").trim() ||
        `promo-reactivate-${crypto.randomUUID()}`;
      const existingIdem = await prisma.promoBatch.findUnique({
        where: { idempotencyKey },
      });
      if (existingIdem) {
        return NextResponse.json({
          ok: true,
          alreadyProcessed: true,
          batch: existingIdem,
        });
      }

      const requestedIds = Array.isArray(body.accountIds)
        ? body.accountIds.map(String).filter(Boolean).slice(0, 50)
        : [];

      const candidates = await prisma.user.findMany({
        where: {
          accountType: "PROMO",
          ...(requestedIds.length > 0 ? { id: { in: requestedIds } } : {}),
          cycles: {
            some: { status: CycleStatus.RESET_AWAITING_DEPOSIT },
          },
        },
        take: 50,
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          cycles: {
            where: { status: CycleStatus.RESET_AWAITING_DEPOSIT },
            orderBy: { cycleNumber: "desc" },
            take: 1,
            select: { cycleNumber: true },
          },
        },
      });

      if (candidates.length === 0) {
        return NextResponse.json(
          { error: "Tidak ada akun promosi yang menunggu deposit reaktivasi." },
          { status: 400 }
        );
      }

      const ctx = await getPromoBudgetContext(candidates.length);
      if (!ctx.withinBudget) {
        return NextResponse.json(
          {
            error: `Anggaran reaktivasi melebihi batas 10% kas bebas (maksimum ${ctx.maxRecommendedAccounts} akun saat ini).`,
          },
          { status: 400 }
        );
      }

      const perAccountCost = computePromoPerAccountCost(ctx.depositBankFee);
      const code = `PROMO-RE-${new Date()
        .toISOString()
        .slice(0, 10)
        .replace(/-/g, "")}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`;

      const batch = await prisma.promoBatch.create({
        data: {
          code,
          kind: "REACTIVATION",
          creatorId: auth.session.userId,
          accountCount: candidates.length,
          perAccountCost,
          totalEstimatedCost: candidates.length * perAccountCost,
          totalActualCost: 0,
          companyFreeCashSnapshot: ctx.companyFreeCash,
          wdReserveSnapshot: ctx.wdReserve,
          budgetLimitSnapshot: ctx.budgetLimit10Pct,
          budgetUsedBeforeSnapshot: ctx.activePromoUsed,
          status: PromoBatchStatus.ACTIVE,
          requiresSecondApproval: false,
          firstCheckedById: auth.session.userId,
          firstCheckedAt: new Date(),
          approvedById: auth.session.userId,
          approvedAt: new Date(),
          idempotencyKey,
        },
      });

      let actualTotalCost = 0;
      for (const c of candidates) {
        const nextCycle = c.cycles[0]?.cycleNumber ?? 2;
        const uniqueCode = crypto.randomInt(100, 999);
        const bd = calculateDepositBreakdown(uniqueCode, ctx.depositBankFee);
        actualTotalCost += bd.totalAmount;

        const dep = await prisma.deposit.create({
          data: {
            userId: c.id,
            cycleNumber: nextCycle,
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

        await approveDepositAndPlaceSlot(dep.id, auth.session.userId, {
          idempotent: true,
          gatewayPaidAt: new Date(),
          gatewaySummary: {
            fundingSource: "COMPANY_PROMO",
            promoBatchId: batch.id,
            reactivation: true,
          },
        });
      }

      const fresh = await prisma.promoBatch.update({
        where: { id: batch.id },
        data: {
          totalActualCost: actualTotalCost,
          activatedAt: new Date(),
        },
      });

      await prisma.auditLog.create({
        data: {
          actorId: auth.session.userId,
          action: "PROMO_REACTIVATION_BATCH",
          metadataJson: JSON.stringify({
            batchId: fresh.id,
            code: fresh.code,
            accountCount: fresh.accountCount,
            totalActualCost: fresh.totalActualCost,
          }),
        },
      });

      return NextResponse.json({
        ok: true,
        alreadyProcessed: false,
        batch: fresh,
      });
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
