import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  SESSION_COOKIE_NAME,
  getServerSession,
  signSessionToken,
} from "@/lib/auth";
import {
  AUTH_NO_STORE_HEADERS,
  buildManualLoginId,
  isSameOriginRequest,
  validateManualUsername,
} from "@/lib/auth-helpers";
import { recordAuditLog } from "@/lib/audit";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { getOrCreateRequestId, logStructured } from "@/lib/logger";

const createManualSchema = z
  .object({
    username: z.string().trim().min(1, "Username wajib diisi."),
    password: z
      .string()
      .min(8, "Password minimal 8 karakter")
      .max(100, "Password maksimal 100 karakter"),
    confirmPassword: z.string().min(1, "Konfirmasi password wajib diisi."),
  })
  .refine((d) => d.password === d.confirmPassword, {
    message: "Konfirmasi password tidak sama.",
    path: ["confirmPassword"],
  });

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json(
      { error: "Permintaan lintas origin ditolak." },
      { status: 403, headers: AUTH_NO_STORE_HEADERS }
    );
  }
  const requestId = getOrCreateRequestId(request);
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json(
      { error: "Sesi Anda telah berakhir. Silakan login kembali." },
      { status: 401 }
    );
  }

  if (session.impersonatorId) {
    return NextResponse.json(
      {
        error:
          "Pembuatan akun manual tidak diizinkan saat Mode Bantuan Admin aktif.",
      },
      { status: 403 }
    );
  }

  const ip = getClientIp(request.headers);
  const rl = checkRateLimit(`manual-acct:${session.userId}:${ip}`, 8, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Terlalu banyak percobaan. Tunggu 1 menit." },
      { status: 429 }
    );
  }

  try {
    const body = await request.json();
    const parsed = createManualSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Data tidak valid." },
        { status: 400 }
      );
    }

    const usernameCheck = validateManualUsername(parsed.data.username);
    if (!usernameCheck.valid) {
      return NextResponse.json(
        { error: usernameCheck.error || "Username tidak valid." },
        { status: 400 }
      );
    }

    const newUsername = usernameCheck.normalized;
    const newManualLoginId = buildManualLoginId(newUsername);

    const user = await prisma.user.findUnique({
      where: { id: session.userId },
      select: {
        id: true,
        username: true,
        manualLoginId: true,
        passwordHash: true,
        role: true,
        accountType: true,
        isSuspended: true,
        referralCode: true,
        sessionVersion: true,
        mustChangePassword: true,
      },
    });
    if (!user || user.isSuspended) {
      return NextResponse.json(
        { error: "Sesi Anda telah berakhir. Silakan login kembali." },
        { status: 401 }
      );
    }
    if (user.accountType === "PROMO") {
      return NextResponse.json(
        { error: "Akun promosi perusahaan tidak dapat membuat akun manual." },
        { status: 403 }
      );
    }
    if (user.role !== "MEMBER") {
      return NextResponse.json(
        {
          error:
            "Akun manajemen sudah memiliki identitas manual dan tidak dapat membuat ulang atau mengganti username.",
        },
        { status: 403 }
      );
    }
    if (user.manualLoginId || user.passwordHash) {
      return NextResponse.json(
        {
          error:
            "Akun manual sudah dibuat sebelumnya. Username terkunci dan tidak dapat diubah.",
        },
        { status: 409 }
      );
    }

    const conflict = await prisma.user.findFirst({
      where: {
        id: { not: user.id },
        OR: [{ username: newUsername }, { manualLoginId: newManualLoginId }],
      },
      select: { id: true },
    });
    if (conflict) {
      return NextResponse.json(
        { error: "Username sudah digunakan. Silakan pilih username lain." },
        { status: 409 }
      );
    }

    const passwordHash = await bcrypt.hash(parsed.data.password, 12);
    const now = new Date();
    const oldUsername = user.username;

    let updated: {
      id: string;
      username: string;
      manualLoginId: string | null;
      manualLoginCreatedAt: Date | null;
      role: import("@prisma/client").UserRole;
      sessionVersion: number;
      referralCode: string;
    };
    try {
      updated = await prisma.$transaction(async (tx) => {
        // Double-check atomik dalam transaksi agar tidak race
        const fresh = await tx.user.findUnique({
          where: { id: user.id },
          select: { manualLoginId: true, passwordHash: true },
        });
        if (!fresh || fresh.manualLoginId || fresh.passwordHash) {
          throw new Error("ALREADY_CREATED");
        }
        return tx.user.update({
          where: { id: user.id },
          data: {
            username: newUsername,
            manualLoginId: newManualLoginId,
            passwordHash,
            manualLoginCreatedAt: now,
            mustChangePassword: false,
            tempPasswordExpiresAt: null,
          },
          select: {
            id: true,
            username: true,
            manualLoginId: true,
            manualLoginCreatedAt: true,
            role: true,
            sessionVersion: true,
            referralCode: true,
          },
        });
      });
    } catch (e) {
      if (e instanceof Error && e.message === "ALREADY_CREATED") {
        return NextResponse.json(
          { error: "Akun manual sudah dibuat sebelumnya." },
          { status: 409 }
        );
      }
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === "P2002"
      ) {
        return NextResponse.json(
          { error: "Username sudah digunakan. Silakan pilih username lain." },
          { status: 409 }
        );
      }
      throw e;
    }

    await recordAuditLog({
      actorId: session.userId,
      action: "CREATE_MANUAL_ACCOUNT",
      targetUserId: user.id,
      ipAddress: ip,
      metadata: {
        oldUsername,
        newUsername: updated.username,
        manualLoginId: updated.manualLoginId,
        referralCodeKept: updated.referralCode,
        role: updated.role,
      },
    });

    const newToken = await signSessionToken({
      userId: updated.id,
      role: updated.role,
      username: updated.username,
      sessionVersion: updated.sessionVersion,
      mustChangePassword: false,
    });

    const res = NextResponse.json(
      {
        ok: true,
        username: updated.username,
        manualLoginId: updated.manualLoginId,
        manualLoginCreatedAt: updated.manualLoginCreatedAt?.toISOString() || null,
        referralCode: updated.referralCode,
        message: `Akun manual ${updated.manualLoginId} berhasil dibuat dan terkunci.`,
      },
      { headers: AUTH_NO_STORE_HEADERS }
    );
    res.cookies.set(SESSION_COOKIE_NAME, newToken, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });
    return res;
  } catch (err) {
    logStructured({
      level: "error",
      event: "AUTH_MANUAL_ACCOUNT_ERROR",
      requestId,
      route: "/api/auth/manual-account",
      msg: "Gagal membuat akun manual.",
      meta: err,
    });
    return NextResponse.json(
      { error: "Gagal membuat akun manual." },
      { status: 500, headers: { ...AUTH_NO_STORE_HEADERS, "x-request-id": requestId } }
    );
  }
}
