import {
  LedgerBucket,
  UserRole,
  WithdrawalSource,
  WithdrawalStatus,
} from "@prisma/client";
import { prisma } from "./prisma";
import {
  MATRIX_CONSTANTS,
  calculateWithdrawalBreakdown,
  shouldCreditDeveloperBankFee,
} from "./matrix-math";
import {
  BANK_UNLOCK_COOLDOWN_HOURS,
  formatCooldownEndId,
  isBankCooldownActive,
} from "./admin-assistance";
import {
  evaluateWithdrawalApprovalStep,
  normalizeBankAccountDigits,
} from "./anti-fraud";

export async function requestWithdrawal(
  userId: string,
  sourceType: WithdrawalSource,
  grossAmount: number,
  options?: {
    bankFee?: number;
    provider?: string;
    externalId?: string;
    gatewayStatus?: string;
  }
) {
  return prisma.$transaction(async (tx) => {
    const freezeSettings = await tx.systemSetting.findMany({
      where: { key: { in: ["FREEZE_ALL", "FREEZE_WD"] } },
    });
    if (freezeSettings.some((s) => s.value === "true")) {
      throw new Error("Penarikan dana (WD) sedang dibekukan sementara oleh Admin.");
    }

    if (!Number.isInteger(grossAmount) || grossAmount <= 0) {
      throw new Error("Nominal penarikan harus bilangan bulat positif.");
    }

    const user = await tx.user.findUniqueOrThrow({
      where: { id: userId },
      include: { bankAccount: true },
    });

    if (user.isSuspended || user.isWdFrozen) {
      throw new Error("Akun Anda sedang dibekukan untuk penarikan dana.");
    }
    if (!user.bankAccount || !user.bankAccount.isLocked) {
      throw new Error(
        "Silakan lengkapi dan kunci rekening bank tujuan terlebih dahulu."
      );
    }
    if (isBankCooldownActive(user.bankAccount.wdCooldownUntil)) {
      const untilLabel = formatCooldownEndId(user.bankAccount.wdCooldownUntil);
      throw new Error(
        `Masa tunggu keamanan 24 jam setelah pembukaan kunci rekening masih aktif hingga ${untilLabel}.`
      );
    }

    if (
      sourceType === WithdrawalSource.CONSULTANT &&
      user.role !== UserRole.CONSULTANT
    ) {
      throw new Error("Saldo aktivasi hanya dapat ditarik oleh Akun Konsultan.");
    }
    if (
      sourceType === WithdrawalSource.DEVELOPER &&
      user.role !== UserRole.DEVELOPER
    ) {
      throw new Error(
        "Saldo Pengembang hanya dapat ditarik oleh Akun Pengembang Sistem."
      );
    }

    const minWd =
      sourceType === WithdrawalSource.CONSULTANT
        ? MATRIX_CONSTANTS.CONSULTANT_MIN_WD
        : MATRIX_CONSTANTS.MEMBER_MIN_WD;
    if (grossAmount < minWd) {
      throw new Error(
        `Minimal penarikan ${
          sourceType === WithdrawalSource.CONSULTANT
            ? "Konsultan"
            : sourceType === WithdrawalSource.DEVELOPER
            ? "Saldo Pengembang"
            : "Member"
        } adalah Rp ${minWd.toLocaleString("id-ID")}.`
      );
    }

    // Validasi syarat referral untuk WD siklus
    if (sourceType === WithdrawalSource.CYCLE) {
      const cycles = await tx.matrixCycle.findMany({
        where: { userId },
        orderBy: { cycleNumber: "desc" },
        take: 2,
      });
      const latestCycle = cycles[0];
      if (!latestCycle) {
        throw new Error("Belum ada siklus aktif.");
      }

      const prevCycle = cycles[1];
      const prevStage3Completed = prevCycle?.status === "STAGE_3_COMPLETED";
      const prevStage3Met =
        prevStage3Completed &&
        prevCycle.stage3RefCount >=
          MATRIX_CONSTANTS.STAGE_REWARDS[3].minReferrals;

      if (latestCycle.status === "RESET_AWAITING_DEPOSIT") {
        const refCount = prevCycle
          ? prevCycle.stage3RefCount
          : latestCycle.stage3RefCount;
        if (refCount < MATRIX_CONSTANTS.STAGE_REWARDS[3].minReferrals) {
          throw new Error("Syarat WD Tahap 3: minimal 5 referral Tahap 1.");
        }
      } else if (
        latestCycle.currentStage === 1 &&
        latestCycle.stage1RefCount <
          MATRIX_CONSTANTS.STAGE_REWARDS[1].minReferrals &&
        !prevStage3Met
      ) {
        if (prevStage3Completed) {
          throw new Error("Syarat WD Tahap 3: minimal 5 referral Tahap 1.");
        }
        throw new Error(
          "Syarat WD Tahap 1: minimal 1 referral langsung Tahap 1."
        );
      } else if (
        latestCycle.currentStage === 2 &&
        latestCycle.status === "STAGE_2_QUALIFIED" &&
        latestCycle.stage2RefCount <
          MATRIX_CONSTANTS.STAGE_REWARDS[2].minReferrals
      ) {
        throw new Error("Syarat WD Tahap 2: minimal 2 referral Tahap 1.");
      } else if (
        latestCycle.currentStage === 3 &&
        latestCycle.status === "STAGE_3_COMPLETED" &&
        latestCycle.stage3RefCount <
          MATRIX_CONSTANTS.STAGE_REWARDS[3].minReferrals
      ) {
        throw new Error("Syarat WD Tahap 3: minimal 5 referral Tahap 1.");
      }
    }

    // Row-level lock pada Wallet
    const wallets = await tx.$queryRaw<
      Array<{
        id: string;
        referralBalance: number;
        cycleWithdrawableBalance: number;
        consultantBalance: number;
        developerBalance: number;
      }>
    >`
      SELECT id, "referralBalance", "cycleWithdrawableBalance", "consultantBalance", "developerBalance"
      FROM "Wallet"
      WHERE "userId" = ${userId}
      FOR UPDATE
    `;
    const wallet = wallets[0];
    if (!wallet) throw new Error("Dompet tidak ditemukan.");

    const available =
      sourceType === WithdrawalSource.REFERRAL
        ? wallet.referralBalance
        : sourceType === WithdrawalSource.CYCLE
        ? wallet.cycleWithdrawableBalance
        : sourceType === WithdrawalSource.CONSULTANT
        ? wallet.consultantBalance
        : wallet.developerBalance;

    if (grossAmount > available) {
      throw new Error("Saldo tidak mencukupi untuk penarikan ini.");
    }
    if (
      grossAmount % MATRIX_CONSTANTS.WD_STEP !== 0 &&
      grossAmount !== available
    ) {
      throw new Error(
        `Nominal penarikan harus kelipatan Rp ${MATRIX_CONSTANTS.WD_STEP.toLocaleString("id-ID")} (atau tarik seluruh saldo).`
      );
    }

    // Cegah dobel klik / idempotensi ringan dalam 15 detik terakhir
    const recentDuplicate = await tx.withdrawal.findFirst({
      where: {
        userId,
        sourceType,
        grossAmount,
        status: WithdrawalStatus.PENDING,
        createdAt: { gte: new Date(Date.now() - 15_000) },
      },
      select: { id: true },
    });
    if (recentDuplicate) {
      throw new Error(
        "Pengajuan WD yang sama baru saja dikirim. Mohon tunggu sebentar."
      );
    }

    const feePct =
      sourceType === WithdrawalSource.DEVELOPER
        ? 0
        : MATRIX_CONSTANTS.WD_FEE_PERCENT;
    const bankFee = options?.bankFee ?? 0;
    const breakdown = calculateWithdrawalBreakdown(
      grossAmount,
      feePct,
      80,
      bankFee
    );
    if (breakdown.netAmount <= 0) {
      throw new Error(
        `Nominal penarikan harus lebih besar dari total biaya admin + biaya bank (Rp ${(
          breakdown.feeAmount + breakdown.bankFee
        ).toLocaleString("id-ID")}).`
      );
    }

    // Hold saldo secara atomik
    await tx.wallet.update({
      where: { id: wallet.id },
      data:
        sourceType === WithdrawalSource.REFERRAL
          ? { referralBalance: { decrement: grossAmount } }
          : sourceType === WithdrawalSource.CYCLE
          ? { cycleWithdrawableBalance: { decrement: grossAmount } }
          : sourceType === WithdrawalSource.CONSULTANT
          ? { consultantBalance: { decrement: grossAmount } }
          : { developerBalance: { decrement: grossAmount } },
    });

    const wd = await tx.withdrawal.create({
      data: {
        userId,
        sourceType,
        grossAmount: breakdown.grossAmount,
        feePercent: breakdown.feePercent,
        feeAmount: breakdown.feeAmount,
        bankFee: breakdown.bankFee,
        netAmount: breakdown.netAmount,
        ...(options?.provider ? { provider: options.provider } : {}),
        ...(options?.externalId ? { externalId: options.externalId } : {}),
        ...(options?.gatewayStatus
          ? { gatewayStatus: options.gatewayStatus }
          : {}),
        bankSnapshotJson: JSON.stringify({
          bankName: user.bankAccount.bankName,
          accountNumber: user.bankAccount.accountNumber,
          accountHolderName: user.bankAccount.accountHolderName,
        }),
        status: WithdrawalStatus.PENDING,
      },
    });

    const holdBucket =
      sourceType === WithdrawalSource.REFERRAL
        ? LedgerBucket.REFERRAL_BALANCE
        : sourceType === WithdrawalSource.CYCLE
        ? LedgerBucket.CYCLE_WITHDRAWABLE
        : sourceType === WithdrawalSource.CONSULTANT
        ? LedgerBucket.CONSULTANT_BALANCE
        : LedgerBucket.DEVELOPER_BALANCE;

    await tx.ledgerTransaction.create({
      data: {
        userId,
        type: "WD_HOLD",
        bucket: holdBucket,
        amount: -breakdown.grossAmount,
        referenceId: wd.id,
        description: `Penahanan saldo untuk pengajuan WD (bersih Rp${breakdown.netAmount.toLocaleString("id-ID")})`,
      },
    });

    return wd;
  });
}

export async function reviewWithdrawal(
  withdrawalId: string,
  reviewerId: string,
  action: "APPROVED" | "REJECTED",
  rejectReason?: string,
  checkNote?: string
) {
  return prisma.$transaction(async (tx) => {
    const rows = await tx.$queryRaw<
      Array<{
        id: string;
        userId: string;
        sourceType: WithdrawalSource;
        grossAmount: number;
        feeAmount: number;
        bankFee: number;
        status: WithdrawalStatus;
        firstCheckedById: string | null;
      }>
    >`
      SELECT id, "userId", "sourceType", "grossAmount", "feeAmount", "bankFee", status, "firstCheckedById"
      FROM "Withdrawal"
      WHERE id = ${withdrawalId}
      FOR UPDATE
    `;

    const wd = rows[0];
    if (!wd) throw new Error("Pengajuan WD tidak ditemukan.");
    if (wd.status !== WithdrawalStatus.PENDING) {
      throw new Error("Pengajuan WD ini sudah diproses sebelumnya.");
    }

    if (action === "REJECTED") {
      if (!rejectReason || rejectReason.trim().length < 3) {
        throw new Error("Alasan penolakan wajib diisi.");
      }

      await tx.withdrawal.update({
        where: { id: wd.id },
        data: {
          status: WithdrawalStatus.REJECTED,
          rejectReason: rejectReason.trim(),
          reviewedById: reviewerId,
          reviewedAt: new Date(),
        },
      });

      // Kembalikan saldo ke bucket asal
      const bucket =
        wd.sourceType === WithdrawalSource.REFERRAL
          ? LedgerBucket.REFERRAL_BALANCE
          : wd.sourceType === WithdrawalSource.CYCLE
          ? LedgerBucket.CYCLE_WITHDRAWABLE
          : wd.sourceType === WithdrawalSource.CONSULTANT
          ? LedgerBucket.CONSULTANT_BALANCE
          : LedgerBucket.DEVELOPER_BALANCE;

      await tx.wallet.update({
        where: { userId: wd.userId },
        data:
          wd.sourceType === WithdrawalSource.REFERRAL
            ? { referralBalance: { increment: wd.grossAmount } }
            : wd.sourceType === WithdrawalSource.CYCLE
            ? { cycleWithdrawableBalance: { increment: wd.grossAmount } }
            : wd.sourceType === WithdrawalSource.CONSULTANT
            ? { consultantBalance: { increment: wd.grossAmount } }
            : { developerBalance: { increment: wd.grossAmount } },
      });

      await tx.ledgerTransaction.create({
        data: {
          userId: wd.userId,
          type: "WD_REFUND_REJECTED",
          bucket,
          amount: wd.grossAmount,
          referenceId: wd.id,
          description: `Pengembalian saldo WD ditolak: ${rejectReason.trim()}`,
        },
      });

      return { status: "REJECTED" as const };
    }

    const decision = evaluateWithdrawalApprovalStep({
      grossAmount: wd.grossAmount,
      ownerId: wd.userId,
      actorId: reviewerId,
      firstCheckedById: wd.firstCheckedById,
    });
    if (!decision.ok) {
      throw new Error(decision.error);
    }

    if (decision.step === "FIRST_CHECK") {
      await tx.withdrawal.update({
        where: { id: wd.id },
        data: {
          firstCheckedById: reviewerId,
          firstCheckedAt: new Date(),
          firstCheckNote: checkNote?.trim() || null,
        },
      });
      return { status: "FIRST_CHECKED" as const };
    }

    await tx.withdrawal.update({
      where: { id: wd.id },
      data: {
        status: WithdrawalStatus.APPROVED,
        reviewedById: reviewerId,
        reviewedAt: new Date(),
      },
    });

    await tx.wallet.update({
      where: { userId: wd.userId },
      data: { totalWithdrawn: { increment: wd.grossAmount } },
    });

    // Distribusi Biaya Admin WD 10%: 80% Perusahaan, 20% Developer (dari SystemSetting)
    if (wd.feeAmount > 0) {
      const shareSetting = await tx.systemSetting.findUnique({
        where: { key: "WD_COMPANY_SHARE_PERCENT" },
      });
      const companyPct = Number(shareSetting?.value ?? 80);
      if (!Number.isFinite(companyPct) || companyPct < 0 || companyPct > 100) {
        throw new Error("Konfigurasi pembagian biaya WD perusahaan tidak valid.");
      }
      const companyShare = Math.round((wd.feeAmount * companyPct) / 100);
      const devShare = wd.feeAmount - companyShare;

      const [companyUser, devUser] = await Promise.all([
        tx.user.findFirst({
          where: { role: UserRole.COMPANY_MAIN },
          orderBy: { createdAt: "asc" },
          select: { id: true },
        }),
        tx.user.findFirst({
          where: { role: UserRole.DEVELOPER },
          orderBy: { createdAt: "asc" },
          select: { id: true },
        }),
      ]);

      if (companyShare > 0) {
        if (!companyUser) {
          throw new Error(
            "Akun penerima biaya perusahaan (COMPANY_MAIN) tidak ditemukan."
          );
        }
        await tx.ledgerTransaction.create({
          data: {
            userId: companyUser.id,
            type: "WD_ADMIN_FEE_COMPANY_SHARE",
            bucket: LedgerBucket.COMPANY_POOL,
            amount: companyShare,
            referenceId: wd.id,
            description: `Bagian Perusahaan (${companyPct}%) dari biaya admin WD 10%`,
          },
        });
      }

      if (devShare > 0) {
        if (!devUser) {
          throw new Error(
            "Akun penerima biaya developer (DEVELOPER) tidak ditemukan."
          );
        }
        await tx.wallet.upsert({
          where: { userId: devUser.id },
          create: {
            userId: devUser.id,
            developerBalance: devShare,
          },
          update: {
            developerBalance: { increment: devShare },
          },
        });
        await tx.ledgerTransaction.create({
          data: {
            userId: devUser.id,
            type: "WD_ADMIN_FEE_DEVELOPER_SHARE",
            bucket: LedgerBucket.DEVELOPER_FEE,
            amount: devShare,
            referenceId: wd.id,
            description: `Bagian Developer (${100 - companyPct}%) dari biaya admin WD 10%`,
          },
        });
      }
    }

    if (wd.bankFee > 0 && shouldCreditDeveloperBankFee(wd.sourceType)) {
      const devUser = await tx.user.findFirst({
        where: { role: UserRole.DEVELOPER },
        orderBy: { createdAt: "asc" },
        select: { id: true },
      });
      if (devUser) {
        await tx.wallet.upsert({
          where: { userId: devUser.id },
          create: { userId: devUser.id, developerBalance: wd.bankFee },
          update: { developerBalance: { increment: wd.bankFee } },
        });
        await tx.ledgerTransaction.create({
          data: {
            userId: devUser.id,
            type: "WD_BANK_FEE",
            bucket: LedgerBucket.DEVELOPER_BANK_FEE,
            amount: wd.bankFee,
            referenceId: wd.id,
            description: `Biaya bank penarikan dana (${wd.id})`,
          },
        });
      }
    }

    return { status: "APPROVED" as const };
  });
}

/**
 * Menyelesaikan WD otomatis saat webhook gateway menyatakan disbursement berhasil (idempoten).
 */
export async function finalizeGatewayWithdrawalSuccess(
  idOrExternalId: string,
  summary?: Record<string, unknown>
) {
  return prisma.$transaction(async (tx) => {
    const rows = await tx.$queryRaw<
      Array<{
        id: string;
        userId: string;
        sourceType: WithdrawalSource;
        grossAmount: number;
        feeAmount: number;
        bankFee: number;
        status: WithdrawalStatus;
      }>
    >`
      SELECT id, "userId", "sourceType", "grossAmount", "feeAmount", "bankFee", status
      FROM "Withdrawal"
      WHERE id = ${idOrExternalId} OR "externalId" = ${idOrExternalId}
      FOR UPDATE
    `;

    const wd = rows[0];
    if (!wd) throw new Error("Pengajuan WD tidak ditemukan.");
    if (wd.status !== WithdrawalStatus.PENDING) {
      return { alreadyProcessed: true, status: wd.status };
    }

    await tx.withdrawal.update({
      where: { id: wd.id },
      data: {
        status: WithdrawalStatus.APPROVED,
        gatewayStatus: "COMPLETED",
        gatewayCompletedAt: new Date(),
        reviewedAt: new Date(),
        ...(summary ? { gatewaySummaryJson: JSON.stringify(summary) } : {}),
      },
    });

    await tx.wallet.update({
      where: { userId: wd.userId },
      data: { totalWithdrawn: { increment: wd.grossAmount } },
    });

    if (wd.feeAmount > 0) {
      const shareSetting = await tx.systemSetting.findUnique({
        where: { key: "WD_COMPANY_SHARE_PERCENT" },
      });
      const companyPct = Number(shareSetting?.value ?? 80);
      const safeCompanyPct =
        Number.isFinite(companyPct) && companyPct >= 0 && companyPct <= 100
          ? companyPct
          : 80;
      const companyShare = Math.round((wd.feeAmount * safeCompanyPct) / 100);
      const devShare = wd.feeAmount - companyShare;

      const [companyUser, devUser] = await Promise.all([
        tx.user.findFirst({
          where: { role: UserRole.COMPANY_MAIN },
          orderBy: { createdAt: "asc" },
          select: { id: true },
        }),
        tx.user.findFirst({
          where: { role: UserRole.DEVELOPER },
          orderBy: { createdAt: "asc" },
          select: { id: true },
        }),
      ]);

      if (companyShare > 0 && companyUser) {
        await tx.ledgerTransaction.create({
          data: {
            userId: companyUser.id,
            type: "WD_ADMIN_FEE_COMPANY_SHARE",
            bucket: LedgerBucket.COMPANY_POOL,
            amount: companyShare,
            referenceId: wd.id,
            description: `Bagian Perusahaan (${safeCompanyPct}%) dari biaya admin WD 10%`,
          },
        });
      }

      if (devShare > 0 && devUser) {
        await tx.wallet.upsert({
          where: { userId: devUser.id },
          create: { userId: devUser.id, developerBalance: devShare },
          update: { developerBalance: { increment: devShare } },
        });
        await tx.ledgerTransaction.create({
          data: {
            userId: devUser.id,
            type: "WD_ADMIN_FEE_DEVELOPER_SHARE",
            bucket: LedgerBucket.DEVELOPER_FEE,
            amount: devShare,
            referenceId: wd.id,
            description: `Bagian Developer (${100 - safeCompanyPct}%) dari biaya admin WD 10%`,
          },
        });
      }
    }

    if (wd.bankFee > 0 && shouldCreditDeveloperBankFee(wd.sourceType)) {
      const devUser = await tx.user.findFirst({
        where: { role: UserRole.DEVELOPER },
        orderBy: { createdAt: "asc" },
        select: { id: true },
      });
      if (devUser) {
        await tx.wallet.upsert({
          where: { userId: devUser.id },
          create: { userId: devUser.id, developerBalance: wd.bankFee },
          update: { developerBalance: { increment: wd.bankFee } },
        });
        await tx.ledgerTransaction.create({
          data: {
            userId: devUser.id,
            type: "WD_BANK_FEE",
            bucket: LedgerBucket.DEVELOPER_BANK_FEE,
            amount: wd.bankFee,
            referenceId: wd.id,
            description: `Biaya bank penarikan dana (${wd.id})`,
          },
        });
      }
    }

    return { alreadyProcessed: false, status: "APPROVED" as const, withdrawalId: wd.id, userId: wd.userId };
  });
}

/**
 * Mengembalikan saldo hold secara utuh & idempoten bila disbursement gateway gagal.
 */
export async function finalizeGatewayWithdrawalFailure(
  idOrExternalId: string,
  reason: string,
  summary?: Record<string, unknown>
) {
  return prisma.$transaction(async (tx) => {
    const rows = await tx.$queryRaw<
      Array<{
        id: string;
        userId: string;
        sourceType: WithdrawalSource;
        grossAmount: number;
        status: WithdrawalStatus;
      }>
    >`
      SELECT id, "userId", "sourceType", "grossAmount", status
      FROM "Withdrawal"
      WHERE id = ${idOrExternalId} OR "externalId" = ${idOrExternalId}
      FOR UPDATE
    `;

    const wd = rows[0];
    if (!wd) throw new Error("Pengajuan WD tidak ditemukan.");
    if (wd.status !== WithdrawalStatus.PENDING) {
      return { alreadyProcessed: true, status: wd.status };
    }

    const cleanReason =
      reason.trim() || "Pengiriman dana via payment gateway gagal.";

    await tx.withdrawal.update({
      where: { id: wd.id },
      data: {
        status: WithdrawalStatus.REJECTED,
        gatewayStatus: "FAILED",
        gatewayFailureReason: cleanReason,
        rejectReason: cleanReason,
        reviewedAt: new Date(),
        ...(summary ? { gatewaySummaryJson: JSON.stringify(summary) } : {}),
      },
    });

    const bucket =
      wd.sourceType === WithdrawalSource.REFERRAL
        ? LedgerBucket.REFERRAL_BALANCE
        : wd.sourceType === WithdrawalSource.CYCLE
        ? LedgerBucket.CYCLE_WITHDRAWABLE
        : wd.sourceType === WithdrawalSource.CONSULTANT
        ? LedgerBucket.CONSULTANT_BALANCE
        : LedgerBucket.DEVELOPER_BALANCE;

    await tx.wallet.update({
      where: { userId: wd.userId },
      data:
        wd.sourceType === WithdrawalSource.REFERRAL
          ? { referralBalance: { increment: wd.grossAmount } }
          : wd.sourceType === WithdrawalSource.CYCLE
          ? { cycleWithdrawableBalance: { increment: wd.grossAmount } }
          : wd.sourceType === WithdrawalSource.CONSULTANT
          ? { consultantBalance: { increment: wd.grossAmount } }
          : { developerBalance: { increment: wd.grossAmount } },
    });

    await tx.ledgerTransaction.create({
      data: {
        userId: wd.userId,
        type: "WD_REFUND_GATEWAY_FAILED",
        bucket,
        amount: wd.grossAmount,
        referenceId: wd.id,
        description: `Pengembalian saldo WD (gateway gagal): ${cleanReason}`,
      },
    });

    return { alreadyProcessed: false, status: "REJECTED" as const, withdrawalId: wd.id, userId: wd.userId };
  });
}

export async function updateOrLockBankAccount(
  userId: string,
  input: {
    bankName: string;
    accountNumber: string;
    accountHolderName: string;
    lockNow?: boolean;
  }
) {
  return prisma.$transaction(async (tx) => {
    // Kunci baris User & BankAccount agar dua request paralel tidak menimpa rekening terkunci
    await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId} FOR UPDATE`;

    const existingRows = await tx.$queryRaw<
      Array<{ id: string; isLocked: boolean }>
    >`
      SELECT id, "isLocked"
      FROM "BankAccount"
      WHERE "userId" = ${userId}
      FOR UPDATE
    `;

    if (existingRows[0]?.isLocked) {
      throw new Error(
        "Rekening bank sudah terkunci permanen oleh sistem. Hubungi Admin via Pusat Bantuan (kategori Lock Rekening) dengan bukti kepemilikan."
      );
    }

    const normalizedAccountNumber = normalizeBankAccountDigits(
      input.accountNumber
    );
    const normalizedBankName = input.bankName.trim();

    // Cegah nomor rekening yang sama dikunci oleh lebih dari satu akun
    const otherAccounts = await tx.bankAccount.findMany({
      where: {
        userId: { not: userId },
        isLocked: true,
        bankName: { equals: normalizedBankName, mode: "insensitive" },
      },
      select: { accountNumber: true },
    });
    if (
      otherAccounts.some(
        (acc) =>
          normalizeBankAccountDigits(acc.accountNumber) ===
          normalizedAccountNumber
      )
    ) {
      throw new Error(
        "Rekening ini sudah terdaftar di akun lain. Gunakan rekening atas nama Anda sendiri atau hubungi Admin untuk verifikasi rekening keluarga/rekening bersama."
      );
    }

    // Sistem otomatis mengunci rekening setelah dikonfirmasi oleh member.
    // Jika rekening sudah pernah ada sebelumnya (hasil buka kunci admin), pasang masa tunggu WD 24 jam.
    const isReLockAfterUnlock = Boolean(existingRows[0]);
    const cooldownUntil = isReLockAfterUnlock
      ? new Date(Date.now() + BANK_UNLOCK_COOLDOWN_HOURS * 60 * 60 * 1000)
      : null;

    return tx.bankAccount.upsert({
      where: { userId },
      create: {
        userId,
        bankName: normalizedBankName,
        accountNumber: normalizedAccountNumber || input.accountNumber.trim(),
        accountHolderName: input.accountHolderName.trim(),
        isLocked: true,
        lockedAt: new Date(),
      },
      update: {
        bankName: normalizedBankName,
        accountNumber: normalizedAccountNumber || input.accountNumber.trim(),
        accountHolderName: input.accountHolderName.trim(),
        isLocked: true,
        lockedAt: new Date(),
        ...(isReLockAfterUnlock ? { wdCooldownUntil: cooldownUntil } : {}),
      },
    });
  });
}
