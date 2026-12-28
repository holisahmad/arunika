import { NextResponse } from "next/server";
import { UserRole } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  SESSION_COOKIE_NAME,
  requireRole,
  signSessionToken,
} from "@/lib/auth";
import { recordAuditLog } from "@/lib/audit";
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
    reason: z.string().min(5, "Alasan impersonate wajib diisi (min. 5 karakter)."),
  }),
  z.object({
    action: z.literal("IMPERSONATE_STOP"),
  }),
  z.object({
    action: z.literal("UNLOCK_USER_BANK"),
    targetUserId: z.string(),
    reason: z.string().min(5, "Catatan verifikasi bukti wajib diisi."),
  }),
]);

export async function POST(request: Request) {
  const auth = await requireRole([UserRole.ADMIN_MEMBER, UserRole.DEVELOPER]);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const body = await request.json();
    const parsed = controlSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Perintah kontrol tidak valid." }, { status: 400 });
    }

    const data = parsed.data;
    const isDev = auth.session.role === UserRole.DEVELOPER;
    const ipAddress =
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      request.headers.get("x-real-ip") ||
      undefined;

    if (data.action !== "IMPERSONATE_STOP" && auth.session.impersonatorId) {
      return NextResponse.json(
        { error: "Aksi kontrol korporat tidak diizinkan saat mode impersonate." },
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
        path: "/",
        maxAge: 60 * 60 * 4,
      });
      return res;
    }

    if (data.action === "UNLOCK_USER_BANK") {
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
      await prisma.bankAccount.update({
        where: { userId: data.targetUserId },
        data: { isLocked: false, lockedAt: null },
      });
      await recordAuditLog({
        actorId: auth.session.userId,
        action: "UNLOCK_USER_BANK",
        targetUserId: data.targetUserId,
        metadata: {
          bankName: existingBank.bankName,
          reason: data.reason.trim(),
        },
      });
      return NextResponse.json({ ok: true });
    }

    if (data.action === "IMPERSONATE_STOP" && auth.session.impersonatorId) {
      const admin = await prisma.user.findUniqueOrThrow({
        where: { id: auth.session.impersonatorId },
        select: { id: true, username: true, role: true, sessionVersion: true },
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
        path: "/",
        maxAge: 60 * 60 * 24 * 7,
      });
      return res;
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Admin control error:", err);
    return NextResponse.json({ error: "Gagal menjalankan perintah." }, { status: 500 });
  }
}
