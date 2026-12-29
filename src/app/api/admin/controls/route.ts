import { NextResponse } from "next/server";
import { UserRole } from "@prisma/client";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  SESSION_COOKIE_NAME,
  getServerSession,
  requireRole,
  signSessionToken,
} from "@/lib/auth";
import { recordAuditLog } from "@/lib/audit";
import {
  getOrCreateRequestId,
  logStructured,
  sendOpsAlert,
} from "@/lib/logger";
import { checkRateLimit } from "@/lib/rate-limit";
import {
  BANK_UNLOCK_COOLDOWN_HOURS,
  RESET_PASSWORD_SOURCES,
  TEMP_PASSWORD_TTL_HOURS,
  buildResetPasswordWaUrl,
} from "@/lib/admin-assistance";
import { generateReadableTempPassword } from "@/lib/admin-assistance-server";
import {
  canImpersonateTarget,
  canTargetMemberControl,
  computeComplementaryWdShare,
  validateSettingUpdate,
} from "@/lib/corporate-helpers";
import {
  isGlobalFreezeKey,
  requiresConfirmWordForControl,
  validateCriticalConfirmWord,
  validateCriticalReason,
} from "@/lib/critical-controls";
import {
  ANONYMIZE_CONFIRM_WORD,
  buildAnonymizedUserData,
  checkAnonymizeEligibility,
  isUserAnonymized,
} from "@/lib/privacy-helpers";

const controlSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("TOGGLE_SETTING"),
    key: z.enum([
      "FREEZE_ALL",
      "FREEZE_REGISTER",
      "FREEZE_DEPOSIT",
      "FREEZE_WD",
      "APP_NAME",
      "WD_FEE_PERCENT",
      "WD_COMPANY_SHARE_PERCENT",
      "WD_DEVELOPER_SHARE_PERCENT",
      "DEPOSIT_BANK_FEE",
      "WD_BANK_FEE",
      "GATEWAY_QRIS_ENABLED",
      "GATEWAY_VA_ENABLED",
      "GATEWAY_DISBURSEMENT_ENABLED",
      "GATEWAY_VA_BANKS",
    ]),
    value: z.string().min(1).max(100),
    reason: z.string().optional(),
    confirmWord: z.string().optional(),
  }),
  z.object({
    action: z.literal("FREEZE_USER_WD"),
    targetUserId: z.string(),
    frozen: z.boolean(),
    reason: z.string().optional(),
  }),
  z.object({
    action: z.literal("SUSPEND_USER"),
    targetUserId: z.string(),
    suspended: z.boolean(),
    reason: z.string().optional(),
  }),
  z.object({
    action: z.literal("SUSPEND_ALL_MEMBERS"),
    suspended: z.boolean(),
    reason: z.string().optional(),
    confirmWord: z.string().optional(),
  }),
  z.object({
    action: z.literal("IMPERSONATE_START"),
    targetUserId: z.string(),
    reason: z.string().min(5, "Alasan Mode Bantuan wajib diisi (min. 5 karakter)."),
  }),
  z.object({
    action: z.literal("IMPERSONATE_STOP"),
  }),
  z.object({
    action: z.literal("UNLOCK_USER_BANK"),
    targetUserId: z.string(),
    reason: z.string().min(5, "Catatan verifikasi bukti wajib diisi."),
    checklistVerified: z.boolean().optional(),
  }),
  z.object({
    action: z.literal("CLEAR_BANK_COOLDOWN"),
    targetUserId: z.string(),
    reason: z.string().min(5, "Alasan darurat pembatalan masa tunggu wajib diisi."),
  }),
  z.object({
    action: z.literal("ADMIN_RESET_TEMP_PASSWORD"),
    targetUserId: z.string(),
    source: z.enum(RESET_PASSWORD_SOURCES),
    checklistVerified: z.boolean(),
    reason: z.string().min(5, "Alasan reset password wajib diisi (min. 5 karakter)."),
  }),
  z.object({
    action: z.literal("ADMIN_ANONYMIZE_USER"),
    targetUserId: z.string(),
    confirmWord: z.string().trim(),
    reason: z.string().min(5, "Alasan anonimisasi akun wajib diisi (min. 5 karakter)."),
  }),
]);

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = controlSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message || "Perintah kontrol tidak valid.",
        },
        { status: 400 }
      );
    }

    const data = parsed.data;

    // IMPERSONATE_STOP boleh dipanggil saat sesi sedang dalam Mode Bantuan pada akun Member
    if (data.action === "IMPERSONATE_STOP") {
      const activeSession = await getServerSession();
      if (!activeSession || !activeSession.impersonatorId) {
        return NextResponse.json(
          { error: "Tidak ada sesi Mode Bantuan yang aktif." },
          { status: 400 }
        );
      }
      const admin = await prisma.user.findUniqueOrThrow({
        where: { id: activeSession.impersonatorId },
        select: { id: true, username: true, role: true, sessionVersion: true },
      });
      await recordAuditLog({
        actorId: admin.id,
        action: "IMPERSONATE_STOP",
        targetUserId: activeSession.userId,
      });
      const token = await signSessionToken({
        userId: admin.id,
        role: admin.role,
        username: admin.username,
        sessionVersion: admin.sessionVersion,
      });
      const res = NextResponse.json({ ok: true });
      res.cookies.set(SESSION_COOKIE_NAME, token, {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: 60 * 60 * 24 * 7,
      });
      return res;
    }

    const auth = await requireRole([UserRole.ADMIN_MEMBER, UserRole.DEVELOPER]);
    if ("error" in auth) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const isDev = auth.session.role === UserRole.DEVELOPER;
    const ipAddress =
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      request.headers.get("x-real-ip") ||
      undefined;

    if (auth.session.impersonatorId) {
      return NextResponse.json(
        { error: "Aksi kontrol korporat tidak diizinkan saat Mode Bantuan aktif." },
        { status: 403 }
      );
    }

    if (data.action === "TOGGLE_SETTING") {
      const devOnlyKeys = [
        "APP_NAME",
        "WD_FEE_PERCENT",
        "WD_COMPANY_SHARE_PERCENT",
        "WD_DEVELOPER_SHARE_PERCENT",
      ];
      if (devOnlyKeys.includes(data.key) && !isDev) {
        return NextResponse.json(
          { error: "Hanya Developer yang dapat mengubah pengaturan ini." },
          { status: 403 }
        );
      }
      const valCheck = validateSettingUpdate(data.key, data.value);
      if (!valCheck.ok) {
        return NextResponse.json({ error: valCheck.error }, { status: 400 });
      }

      let criticalReason: string | undefined;
      if (isGlobalFreezeKey(data.key)) {
        const reasonCheck = validateCriticalReason(data.reason);
        if (!reasonCheck.ok) {
          return NextResponse.json({ error: reasonCheck.error }, { status: 400 });
        }
        criticalReason = reasonCheck.reason;

        if (
          requiresConfirmWordForControl("TOGGLE_SETTING", {
            key: data.key,
            value: valCheck.normalized,
          })
        ) {
          const wordCheck = validateCriticalConfirmWord(data.confirmWord);
          if (!wordCheck.ok) {
            return NextResponse.json({ error: wordCheck.error }, { status: 400 });
          }
        }
      }

      const prev = await prisma.systemSetting.findUnique({
        where: { key: data.key },
        select: { value: true },
      });

      if (
        data.key === "WD_COMPANY_SHARE_PERCENT" ||
        data.key === "WD_DEVELOPER_SHARE_PERCENT"
      ) {
        const pair = computeComplementaryWdShare(
          data.key,
          Number(valCheck.normalized)
        );
        await prisma.$transaction([
          prisma.systemSetting.upsert({
            where: { key: "WD_COMPANY_SHARE_PERCENT" },
            update: { value: String(pair.companyPct) },
            create: {
              key: "WD_COMPANY_SHARE_PERCENT",
              value: String(pair.companyPct),
            },
          }),
          prisma.systemSetting.upsert({
            where: { key: "WD_DEVELOPER_SHARE_PERCENT" },
            update: { value: String(pair.developerPct) },
            create: {
              key: "WD_DEVELOPER_SHARE_PERCENT",
              value: String(pair.developerPct),
            },
          }),
        ]);
      } else {
        await prisma.systemSetting.upsert({
          where: { key: data.key },
          update: { value: valCheck.normalized },
          create: { key: data.key, value: valCheck.normalized },
        });
      }

      await recordAuditLog({
        actorId: auth.session.userId,
        action: `SETTING_${data.key}`,
        ipAddress,
        metadata: {
          oldValue: prev?.value ?? (isGlobalFreezeKey(data.key) ? "false" : null),
          newValue: valCheck.normalized,
          ...(criticalReason ? { reason: criticalReason } : {}),
        },
      });
      return NextResponse.json({ ok: true });
    }

    if (data.action === "FREEZE_USER_WD") {
      const reasonCheck = validateCriticalReason(data.reason);
      if (!reasonCheck.ok) {
        return NextResponse.json({ error: reasonCheck.error }, { status: 400 });
      }
      const target = await prisma.user.findUnique({
        where: { id: data.targetUserId },
        select: { id: true, role: true, isWdFrozen: true },
      });
      if (!target) {
        return NextResponse.json({ error: "User tidak ditemukan." }, { status: 404 });
      }
      const guard = canTargetMemberControl(
        target.role,
        target.id,
        auth.session.userId
      );
      if (!guard.ok) {
        return NextResponse.json({ error: guard.error }, { status: 403 });
      }

      await prisma.user.update({
        where: { id: target.id },
        data: { isWdFrozen: data.frozen },
      });
      await recordAuditLog({
        actorId: auth.session.userId,
        action: data.frozen ? "FREEZE_USER_WD" : "UNFREEZE_USER_WD",
        targetUserId: target.id,
        ipAddress,
        metadata: {
          oldValue: target.isWdFrozen,
          newValue: data.frozen,
          reason: reasonCheck.reason,
        },
      });
      return NextResponse.json({ ok: true });
    }

    if (data.action === "SUSPEND_USER") {
      if (!isDev) {
        return NextResponse.json(
          { error: "Hanya Developer yang dapat menangguhkan akun member." },
          { status: 403 }
        );
      }
      const reasonCheck = validateCriticalReason(data.reason);
      if (!reasonCheck.ok) {
        return NextResponse.json({ error: reasonCheck.error }, { status: 400 });
      }
      const target = await prisma.user.findUnique({
        where: { id: data.targetUserId },
        select: { id: true, role: true, isSuspended: true },
      });
      if (!target) {
        return NextResponse.json({ error: "User tidak ditemukan." }, { status: 404 });
      }
      const guard = canTargetMemberControl(
        target.role,
        target.id,
        auth.session.userId
      );
      if (!guard.ok) {
        return NextResponse.json({ error: guard.error }, { status: 403 });
      }

      await prisma.user.update({
        where: { id: target.id },
        data: { isSuspended: data.suspended },
      });
      await recordAuditLog({
        actorId: auth.session.userId,
        action: data.suspended ? "SUSPEND_USER" : "UNSUSPEND_USER",
        targetUserId: target.id,
        ipAddress,
        metadata: {
          oldValue: target.isSuspended,
          newValue: data.suspended,
          reason: reasonCheck.reason,
        },
      });
      return NextResponse.json({ ok: true });
    }

    if (data.action === "SUSPEND_ALL_MEMBERS") {
      if (!isDev) {
        return NextResponse.json(
          { error: "Hanya Developer yang dapat menangguhkan semua member." },
          { status: 403 }
        );
      }
      const reasonCheck = validateCriticalReason(data.reason);
      if (!reasonCheck.ok) {
        return NextResponse.json({ error: reasonCheck.error }, { status: 400 });
      }
      if (
        requiresConfirmWordForControl("SUSPEND_ALL_MEMBERS", {
          suspended: data.suspended,
        })
      ) {
        const wordCheck = validateCriticalConfirmWord(data.confirmWord);
        if (!wordCheck.ok) {
          return NextResponse.json({ error: wordCheck.error }, { status: 400 });
        }
      }
      const updated = await prisma.user.updateMany({
        where: { role: UserRole.MEMBER },
        data: { isSuspended: data.suspended },
      });
      await recordAuditLog({
        actorId: auth.session.userId,
        action: data.suspended ? "SUSPEND_ALL_MEMBERS" : "UNSUSPEND_ALL_MEMBERS",
        ipAddress,
        metadata: {
          oldValue: !data.suspended,
          newValue: data.suspended,
          affectedCount: updated.count,
          reason: reasonCheck.reason,
        },
      });
      return NextResponse.json({ ok: true });
    }

    if (data.action === "IMPERSONATE_START") {
      const target = await prisma.user.findUnique({
        where: { id: data.targetUserId },
        select: {
          id: true,
          username: true,
          role: true,
          isSuspended: true,
          sessionVersion: true,
        },
      });
      if (!target) {
        return NextResponse.json({ error: "Member tidak ditemukan." }, { status: 404 });
      }
      const guard = canImpersonateTarget(
        target.role,
        target.id,
        auth.session.userId,
        target.isSuspended
      );
      if (!guard.ok) {
        return NextResponse.json({ error: guard.error }, { status: 403 });
      }
      const token = await signSessionToken({
        userId: target.id,
        role: target.role,
        username: target.username,
        sessionVersion: target.sessionVersion,
        impersonatorId: auth.session.userId,
      });
      await recordAuditLog({
        actorId: auth.session.userId,
        action: "IMPERSONATE_START",
        targetUserId: target.id,
        metadata: { reason: data.reason.trim() },
      });
      const res = NextResponse.json({ ok: true, impersonating: target.username });
      res.cookies.set(SESSION_COOKIE_NAME, token, {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: 60 * 60 * 4,
      });
      return res;
    }

    if (data.action === "UNLOCK_USER_BANK") {
      const reasonCheck = validateCriticalReason(data.reason);
      if (!reasonCheck.ok) {
        return NextResponse.json({ error: reasonCheck.error }, { status: 400 });
      }
      const existingBank = await prisma.bankAccount.findUnique({
        where: { userId: data.targetUserId },
        select: { id: true, isLocked: true, bankName: true },
      });
      if (!existingBank || !existingBank.isLocked) {
        return NextResponse.json(
          { error: "Rekening member belum terkunci atau tidak ditemukan." },
          { status: 400 }
        );
      }
      const wdCooldownUntil = new Date(
        Date.now() + BANK_UNLOCK_COOLDOWN_HOURS * 60 * 60 * 1000
      );
      await prisma.bankAccount.update({
        where: { userId: data.targetUserId },
        data: { isLocked: false, lockedAt: null, wdCooldownUntil },
      });
      await recordAuditLog({
        actorId: auth.session.userId,
        action: "UNLOCK_USER_BANK",
        targetUserId: data.targetUserId,
        ipAddress,
        metadata: {
          bankName: existingBank.bankName,
          checklistVerified: Boolean(data.checklistVerified),
          wdCooldownUntil: wdCooldownUntil.toISOString(),
          reason: reasonCheck.reason,
        },
      });
      return NextResponse.json({
        ok: true,
        wdCooldownUntil: wdCooldownUntil.toISOString(),
      });
    }

    if (data.action === "CLEAR_BANK_COOLDOWN") {
      if (!isDev) {
        return NextResponse.json(
          {
            error:
              "Hanya Pengembang Sistem yang dapat membatalkan masa tunggu WD 24 jam.",
          },
          { status: 403 }
        );
      }
      const reasonCheck = validateCriticalReason(data.reason);
      if (!reasonCheck.ok) {
        return NextResponse.json({ error: reasonCheck.error }, { status: 400 });
      }
      const existingBank = await prisma.bankAccount.findUnique({
        where: { userId: data.targetUserId },
        select: { id: true, wdCooldownUntil: true },
      });
      if (!existingBank || !existingBank.wdCooldownUntil) {
        return NextResponse.json(
          { error: "Tidak ada masa tunggu WD aktif pada rekening member ini." },
          { status: 400 }
        );
      }
      await prisma.bankAccount.update({
        where: { userId: data.targetUserId },
        data: { wdCooldownUntil: null },
      });
      await recordAuditLog({
        actorId: auth.session.userId,
        action: "CLEAR_BANK_COOLDOWN",
        targetUserId: data.targetUserId,
        ipAddress,
        metadata: {
          previousCooldownUntil: existingBank.wdCooldownUntil.toISOString(),
          reason: reasonCheck.reason,
        },
      });
      return NextResponse.json({ ok: true });
    }

    if (data.action === "ADMIN_RESET_TEMP_PASSWORD") {
      if (!data.checklistVerified) {
        return NextResponse.json(
          { error: "Centang seluruh checklist verifikasi identitas terlebih dahulu." },
          { status: 400 }
        );
      }
      const reasonCheck = validateCriticalReason(data.reason);
      if (!reasonCheck.ok) {
        return NextResponse.json({ error: reasonCheck.error }, { status: 400 });
      }

      const adminRl = checkRateLimit(
        `reset-pw-admin:${auth.session.userId}`,
        10,
        60_000
      );
      if (!adminRl.allowed) {
        return NextResponse.json(
          { error: "Terlalu banyak permintaan reset password. Tunggu 1 menit." },
          { status: 429 }
        );
      }

      const targetRl = checkRateLimit(
        `reset-pw-target:${data.targetUserId}`,
        3,
        15 * 60_000
      );
      if (!targetRl.allowed) {
        await recordAuditLog({
          actorId: auth.session.userId,
          action: "ADMIN_RESET_TEMP_PASSWORD_RATE_LIMITED",
          targetUserId: data.targetUserId,
          ipAddress,
          metadata: { source: data.source, reason: reasonCheck.reason },
        });
        return NextResponse.json(
          {
            error:
              "Batas reset password untuk member ini tercapai (maks. 3 kali per 15 menit). Coba lagi nanti.",
          },
          { status: 429 }
        );
      }

      const target = await prisma.user.findUnique({
        where: { id: data.targetUserId },
        select: {
          id: true,
          username: true,
          fullName: true,
          waNumber: true,
          role: true,
          isSuspended: true,
        },
      });
      if (!target) {
        return NextResponse.json(
          { error: "Member tidak ditemukan." },
          { status: 404 }
        );
      }

      const guard = canTargetMemberControl(
        target.role,
        target.id,
        auth.session.userId
      );
      if (!guard.ok) {
        return NextResponse.json({ error: guard.error }, { status: 403 });
      }

      const tempPassword = generateReadableTempPassword();
      const passwordHash = await bcrypt.hash(tempPassword, 12);
      const expiresAt = new Date(
        Date.now() + TEMP_PASSWORD_TTL_HOURS * 60 * 60 * 1000
      );

      await prisma.user.update({
        where: { id: target.id },
        data: {
          passwordHash,
          mustChangePassword: true,
          tempPasswordExpiresAt: expiresAt,
          sessionVersion: { increment: 1 },
        },
      });

      // Audit log wajib tanpa mencatat password sementara
      await recordAuditLog({
        actorId: auth.session.userId,
        action: "ADMIN_RESET_TEMP_PASSWORD",
        targetUserId: target.id,
        ipAddress,
        metadata: {
          source: data.source,
          checklistVerified: true,
          reason: reasonCheck.reason,
          expiresAt: expiresAt.toISOString(),
          targetSuspended: target.isSuspended,
        },
      });

      const waUrl = buildResetPasswordWaUrl(target.waNumber, {
        username: target.username,
        tempPassword,
        expiresAt,
      });

      return NextResponse.json({
        ok: true,
        username: target.username,
        fullName: target.fullName,
        tempPassword,
        expiresAt: expiresAt.toISOString(),
        waUrl,
        isSuspended: target.isSuspended,
      });
    }

    if (data.action === "ADMIN_ANONYMIZE_USER") {
      if (data.confirmWord.toUpperCase() !== ANONYMIZE_CONFIRM_WORD) {
        return NextResponse.json(
          { error: `Ketik kata konfirmasi ${ANONYMIZE_CONFIRM_WORD} dengan benar.` },
          { status: 400 }
        );
      }

      const reasonCheck = validateCriticalReason(data.reason);
      if (!reasonCheck.ok) {
        return NextResponse.json({ error: reasonCheck.error }, { status: 400 });
      }

      const result = await prisma.$transaction(async (tx) => {
        const lockedRows = await tx.$queryRaw<Array<{ id: string }>>`
          SELECT id FROM "User" WHERE id = ${data.targetUserId} FOR UPDATE
        `;
        if (lockedRows.length === 0) {
          return { ok: false as const, status: 404, error: "Akun member tidak ditemukan." };
        }

        const [target, pendingDepositCount, pendingWithdrawalCount] =
          await Promise.all([
            tx.user.findUnique({
              where: { id: data.targetUserId },
              select: {
                id: true,
                username: true,
                email: true,
                role: true,
                wallet: {
                  select: {
                    referralBalance: true,
                    cycleWithdrawableBalance: true,
                    lockedStageBalance: true,
                    consultantBalance: true,
                    developerBalance: true,
                  },
                },
              },
            }),
            tx.deposit.count({
              where: { userId: data.targetUserId, status: "PENDING" },
            }),
            tx.withdrawal.count({
              where: { userId: data.targetUserId, status: "PENDING" },
            }),
          ]);

        if (!target) {
          return { ok: false as const, status: 404, error: "Akun member tidak ditemukan." };
        }

        const guard = canTargetMemberControl(
          target.role,
          target.id,
          auth.session.userId
        );
        if (!guard.ok) {
          return { ok: false as const, status: 403, error: guard.error };
        }

        const eligibility = checkAnonymizeEligibility({
          role: target.role,
          isAnonymized: isUserAnonymized(target.email, target.username),
          wallet: target.wallet,
          pendingDepositCount,
          pendingWithdrawalCount,
        });
        if (!eligibility.ok) {
          return { ok: false as const, status: 400, error: eligibility.error };
        }

        const anonData = buildAnonymizedUserData();
        await tx.bankAccount.deleteMany({ where: { userId: target.id } });
        await tx.user.update({
          where: { id: target.id },
          data: {
            ...anonData,
            sessionVersion: { increment: 1 },
          },
        });

        await tx.supportTicket.updateMany({
          where: {
            userId: target.id,
            status: { in: ["OPEN", "IN_PROGRESS", "PENDING_MEMBER", "PENDING_INTERNAL"] },
          },
          data: {
            status: "RESOLVED",
            resolutionNote: "Akun telah dianonimisasi sesuai kebijakan privasi.",
            resolvedById: auth.session.userId,
            resolvedAt: new Date(),
          },
        });

        return {
          ok: true as const,
          anonymizedUsername: anonData.username,
          previousUsername: target.username,
        };
      });

      if (!result.ok) {
        return NextResponse.json({ error: result.error }, { status: result.status });
      }

      await recordAuditLog({
        actorId: auth.session.userId,
        action: "ADMIN_ANONYMIZE_USER",
        targetUserId: data.targetUserId,
        ipAddress,
        metadata: {
          reason: reasonCheck.reason,
          anonymizedUsername: result.anonymizedUsername,
        },
      });

      return NextResponse.json({
        ok: true,
        anonymizedUsername: result.anonymizedUsername,
      });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    const requestId = getOrCreateRequestId(request);
    logStructured({
      level: "error",
      event: "ADMIN_CONTROL_ERROR",
      requestId,
      route: "/api/admin/controls",
      msg: "Gagal menjalankan perintah kontrol admin.",
      meta: err,
    });
    sendOpsAlert({
      event: "ADMIN_CONTROL_ERROR",
      requestId,
      route: "/api/admin/controls",
      msg: "Error 500 pada endpoint kontrol admin.",
    });
    return NextResponse.json(
      { error: "Gagal menjalankan perintah." },
      { status: 500, headers: { "x-request-id": requestId } }
    );
  }
}
