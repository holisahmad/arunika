import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { SESSION_COOKIE_NAME, getServerSession } from "@/lib/auth";
import { AUTH_NO_STORE_HEADERS, isSameOriginRequest } from "@/lib/auth-helpers";
import { recordAuditLog } from "@/lib/audit";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { getOrCreateRequestId, logStructured } from "@/lib/logger";

const unlinkSchema = z.object({
  currentPassword: z
    .string()
    .min(1, "Password saat ini wajib diisi untuk memutuskan Google."),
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
          "Pemutusan akun Google tidak diizinkan saat Mode Bantuan Admin aktif.",
      },
      { status: 403 }
    );
  }

  const ip = getClientIp(request.headers);
  const rl = checkRateLimit(`google-unlink:${session.userId}:${ip}`, 8, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Terlalu banyak percobaan. Tunggu 1 menit." },
      { status: 429 }
    );
  }

  try {
    const body = await request.json();
    const parsed = unlinkSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Data tidak valid." },
        { status: 400 }
      );
    }

    const user = await prisma.user.findUnique({
      where: { id: session.userId },
      select: {
        id: true,
        username: true,
        manualLoginId: true,
        role: true,
        accountType: true,
        isSuspended: true,
        passwordHash: true,
        googleId: true,
        googleEmail: true,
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
        { error: "Akun promosi perusahaan tidak dapat mengubah tautan Google." },
        { status: 403 }
      );
    }
    if (!user.googleId) {
      return NextResponse.json(
        { error: "Akun Anda saat ini tidak terhubung dengan Google." },
        { status: 400 }
      );
    }
    if (!user.manualLoginId || !user.passwordHash) {
      return NextResponse.json(
        {
          error:
            "Anda belum memiliki akun manual. Buat username @myfifoglobal.com dan password terlebih dahulu sebelum memutuskan Google.",
        },
        { status: 400 }
      );
    }

    const passwordOk = await bcrypt.compare(
      parsed.data.currentPassword,
      user.passwordHash
    );
    if (!passwordOk) {
      return NextResponse.json(
        { error: "Password saat ini tidak sesuai." },
        { status: 403 }
      );
    }

    const unlinkedGoogleEmail = user.googleEmail || null;

    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: user.id },
        data: {
          googleId: null,
          googleEmail: null,
          googleLinkedAt: null,
          sessionVersion: { increment: 1 },
        },
      });
    });

    await recordAuditLog({
      actorId: session.userId,
      action:
        user.role !== "MEMBER"
          ? "GOOGLE_UNLINK_MANAGEMENT"
          : "GOOGLE_UNLINK_MEMBER",
      targetUserId: user.id,
      ipAddress: ip,
      metadata: {
        username: user.username,
        manualLoginId: user.manualLoginId,
        role: user.role,
        unlinkedGoogleEmail,
      },
    });

    const res = NextResponse.json(
      {
        ok: true,
        requireRelogin: true,
        message:
          "Tautan Google berhasil diputuskan dan sesi diakhiri. Silakan masuk kembali menggunakan akun manual Anda.",
      },
      { headers: AUTH_NO_STORE_HEADERS }
    );
    res.cookies.set(SESSION_COOKIE_NAME, "", {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 0,
    });
    return res;
  } catch (err) {
    logStructured({
      level: "error",
      event: "AUTH_GOOGLE_UNLINK_ERROR",
      requestId,
      route: "/api/auth/google/unlink",
      msg: "Gagal memutuskan akun Google.",
      meta: err,
    });
    return NextResponse.json(
      { error: "Gagal memutuskan akun Google." },
      { status: 500, headers: { ...AUTH_NO_STORE_HEADERS, "x-request-id": requestId } }
    );
  }
}
