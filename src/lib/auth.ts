import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { UserRole } from "@prisma/client";
import { prisma } from "./prisma";

export const SESSION_COOKIE_NAME = "arunika_session";
export const REFERRAL_COOKIE_NAME = "arunika_ref";

export interface SessionPayload {
  userId: string;
  role: UserRole;
  username: string;
  sessionVersion?: number;
  impersonatorId?: string;
  mustChangePassword?: boolean;
}

const DEV_FALLBACK_JWT_SECRET =
  "arunika-dev-secret-change-in-production-64-chars-minimum-0123456789abcdef";

export function resolveJwtSecret(options?: {
  secret?: string;
  nodeEnv?: string;
}): string {
  const envSecret = options ? options.secret : process.env.JWT_SECRET;
  const nodeEnv = options ? options.nodeEnv : process.env.NODE_ENV;
  const trimmed = (envSecret || "").trim();
  if (trimmed.length >= 32) {
    return trimmed;
  }
  if (nodeEnv === "production") {
    throw new Error(
      "JWT_SECRET wajib dikonfigurasi (minimal 32 karakter) pada environment production."
    );
  }
  return DEV_FALLBACK_JWT_SECRET;
}

function getJwtSecret(): Uint8Array {
  return new TextEncoder().encode(resolveJwtSecret());
}

export async function signSessionToken(payload: SessionPayload): Promise<string> {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(getJwtSecret());
}

export async function verifySessionToken(
  token: string
): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getJwtSecret());
    if (!payload.userId || !payload.role || !payload.username) {
      return null;
    }
    return {
      userId: String(payload.userId),
      role: payload.role as UserRole,
      username: String(payload.username),
      sessionVersion:
        typeof payload.sessionVersion === "number"
          ? payload.sessionVersion
          : undefined,
      impersonatorId: payload.impersonatorId
        ? String(payload.impersonatorId)
        : undefined,
    };
  } catch {
    return null;
  }
}

/**
 * Mengambil sesi aktif dari cookie dan memverifikasi ke DB (query ringan terindeks):
 * - User harus masih ada dan tidak di-suspend.
 * - Role & username disinkronkan dari DB agar perubahan role langsung berlaku.
 * - Jika sedang impersonasi, impersonator juga harus valid, aktif, dan ber-role ADMIN_MEMBER/DEVELOPER.
 */
export async function getServerSession(): Promise<SessionPayload | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;

  const verified = await verifySessionToken(token);
  if (!verified) return null;

  try {
    const user = await prisma.user.findUnique({
      where: { id: verified.userId },
      select: {
        id: true,
        role: true,
        username: true,
        isSuspended: true,
        sessionVersion: true,
        mustChangePassword: true,
      },
    });

    if (!user || user.isSuspended) {
      return null;
    }

    if (
      verified.sessionVersion !== undefined &&
      verified.sessionVersion !== user.sessionVersion
    ) {
      return null;
    }

    if (verified.impersonatorId) {
      const impersonator = await prisma.user.findUnique({
        where: { id: verified.impersonatorId },
        select: { id: true, role: true, isSuspended: true },
      });
      if (
        !impersonator ||
        impersonator.isSuspended ||
        (impersonator.role !== UserRole.ADMIN_MEMBER &&
          impersonator.role !== UserRole.DEVELOPER)
      ) {
        return null;
      }
    }

    return {
      userId: user.id,
      role: user.role,
      username: user.username,
      sessionVersion: user.sessionVersion,
      impersonatorId: verified.impersonatorId,
      mustChangePassword: user.mustChangePassword,
    };
  } catch {
    return null;
  }
}

export async function requireRole(
  allowedRoles: UserRole[]
): Promise<{ session: SessionPayload } | { error: string; status: number }> {
  const session = await getServerSession();
  if (!session) {
    return {
      error: "Sesi login tidak ditemukan atau telah berakhir. Silakan masuk kembali.",
      status: 401,
    };
  }
  if (!allowedRoles.includes(session.role)) {
    return {
      error: "Anda tidak memiliki izin untuk mengakses modul ini.",
      status: 403,
    };
  }
  return { session };
}

export async function isModuleFrozen(
  moduleKey: "FREEZE_ALL" | "FREEZE_REGISTER" | "FREEZE_DEPOSIT" | "FREEZE_WD"
): Promise<boolean> {
  const rows = await prisma.systemSetting.findMany({
    where: { key: { in: ["FREEZE_ALL", moduleKey] } },
  });
  return rows.some((r) => r.value === "true");
}
