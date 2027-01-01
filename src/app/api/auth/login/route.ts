import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { SESSION_COOKIE_NAME, signSessionToken } from "@/lib/auth";
import { AUTH_NO_STORE_HEADERS, isSameOriginRequest } from "@/lib/auth-helpers";
import {
  checkBruteForceLockout,
  checkRateLimit,
  clearFailedLogin,
  getClientIp,
  recordFailedLogin,
} from "@/lib/rate-limit";
import { isTempPasswordExpired } from "@/lib/admin-assistance";
import {
  getOrCreateRequestId,
  logStructured,
  sendOpsAlert,
} from "@/lib/logger";

const loginSchema = z.object({
  identifier: z.string().trim().min(2),
  password: z.string().min(6),
});

// Dummy bcrypt hash untuk menyamakan waktu komputasi saat user tidak ditemukan
const DUMMY_BCRYPT_HASH =
  "$2b$12$C6UzMDM.H6dfI/f/IKxGhu675n6b8w7pP0n2c8l8fG6t5x9m3wY2q";

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json(
      { error: "Permintaan lintas origin ditolak." },
      { status: 403, headers: AUTH_NO_STORE_HEADERS }
    );
  }
  const ip = getClientIp(request.headers);
  const rl = checkRateLimit(`login:${ip}`, 10, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Terlalu banyak percobaan login. Silakan tunggu 1 menit." },
      { status: 429 }
    );
  }

  const requestId = getOrCreateRequestId(request);
  try {
    const body = await request.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Identitas login (username / @myfifoglobal.com) dan password wajib diisi." },
        { status: 400 }
      );
    }

    const idLower = parsed.data.identifier.trim().toLowerCase();
    const lock = checkBruteForceLockout(idLower);
    if (lock.isLocked) {
      return NextResponse.json(
        {
          error: `Terlalu banyak percobaan gagal. Coba lagi dalam ${Math.ceil(
            lock.remainingSeconds / 60
          )} menit.`,
        },
        { status: 429 }
      );
    }

    const user = await prisma.user.findFirst({
      where: {
        OR: [
          { username: idLower },
          { manualLoginId: idLower },
          { email: idLower },
        ],
      },
      select: {
        id: true,
        username: true,
        manualLoginId: true,
        role: true,
        accountType: true,
        passwordHash: true,
        isSuspended: true,
        sessionVersion: true,
        mustChangePassword: true,
        tempPasswordExpiresAt: true,
      },
    });

    if (!user || !user.passwordHash) {
      await bcrypt.compare(parsed.data.password, DUMMY_BCRYPT_HASH);
      recordFailedLogin(idLower);
      return NextResponse.json(
        { error: "Kredensial tidak valid." },
        { status: 401, headers: AUTH_NO_STORE_HEADERS }
      );
    }

    // Verifikasi password sebelum mengungkapkan status suspend atau promo
    const valid = await bcrypt.compare(parsed.data.password, user.passwordHash);
    if (!valid) {
      recordFailedLogin(idLower);
      return NextResponse.json(
        { error: "Kredensial tidak valid." },
        { status: 401, headers: AUTH_NO_STORE_HEADERS }
      );
    }

    if (user.accountType === "PROMO") {
      return NextResponse.json(
        { error: "Akun promosi perusahaan tidak dapat login secara langsung." },
        { status: 403, headers: AUTH_NO_STORE_HEADERS }
      );
    }

    if (user.isSuspended) {
      return NextResponse.json(
        { error: "Akun Anda sedang ditangguhkan sementara oleh Admin. Hubungi Pusat Bantuan untuk informasi lebih lanjut." },
        { status: 403 }
      );
    }

    if (
      isTempPasswordExpired(
        user.mustChangePassword,
        user.tempPasswordExpiresAt
      )
    ) {
      return NextResponse.json(
        {
          error:
            "Password sementara Anda telah kedaluwarsa (melebihi 24 jam). Silakan hubungi Admin atau Leader untuk membuat password sementara baru.",
        },
        { status: 403 }
      );
    }

    clearFailedLogin(idLower);

    const token = await signSessionToken({
      userId: user.id,
      role: user.role,
      username: user.username,
      sessionVersion: user.sessionVersion,
      mustChangePassword: user.mustChangePassword,
    });

    const res = NextResponse.json(
      {
        ok: true,
        mustChangePassword: user.mustChangePassword,
        user: {
          id: user.id,
          username: user.username,
          manualLoginId: user.manualLoginId,
          role: user.role,
        },
      },
      { headers: AUTH_NO_STORE_HEADERS }
    );
    res.cookies.set(SESSION_COOKIE_NAME, token, {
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
      event: "AUTH_LOGIN_ERROR",
      requestId,
      route: "/api/auth/login",
      msg: "Gagal memproses login.",
      meta: err,
    });
    sendOpsAlert({
      event: "AUTH_LOGIN_ERROR",
      requestId,
      route: "/api/auth/login",
      msg: "Error 500 pada endpoint login.",
    });
    return NextResponse.json(
      { error: "Gagal login." },
      { status: 500, headers: { "x-request-id": requestId } }
    );
  }
}
