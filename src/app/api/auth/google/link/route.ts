import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "@/lib/auth";
import {
  AUTH_NO_STORE_HEADERS,
  GoogleTokenInfoClaims,
  isSameOriginRequest,
  validateGoogleTokenClaims,
} from "@/lib/auth-helpers";
import { recordAuditLog } from "@/lib/audit";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { getOrCreateRequestId, logStructured } from "@/lib/logger";

const linkSchema = z.object({
  idToken: z.string().min(10, "Token Google tidak valid."),
  currentPassword: z
    .string()
    .min(1, "Password saat ini wajib diisi untuk menghubungkan Google."),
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
          "Penghubungan akun Google tidak diizinkan saat Mode Bantuan Admin aktif.",
      },
      { status: 403 }
    );
  }

  const ip = getClientIp(request.headers);
  const rl = checkRateLimit(`google-link:${session.userId}:${ip}`, 8, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Terlalu banyak percobaan penghubungan Google. Tunggu 1 menit." },
      { status: 429 }
    );
  }

  try {
    const body = await request.json();
    const parsed = linkSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Data tidak valid." },
        { status: 400 }
      );
    }

    const expectedClientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;
    if (!expectedClientId) {
      return NextResponse.json(
        { error: "Login Google belum dikonfigurasi di server." },
        { status: 503 }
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
        googleLinkedAt: true,
        contactEmail: true,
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
        { error: "Akun promosi perusahaan tidak dapat dihubungkan ke Google." },
        { status: 403 }
      );
    }
    if (!user.passwordHash) {
      return NextResponse.json(
        {
          error:
            "Buat password manual terlebih dahulu sebelum menghubungkan atau mengganti akun Google.",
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

    const verifyRes = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(parsed.data.idToken)}`,
      { signal: AbortSignal.timeout(5000) }
    );
    if (!verifyRes.ok) {
      return NextResponse.json(
        { error: "Verifikasi token Google gagal." },
        { status: 401 }
      );
    }

    const gData = (await verifyRes.json()) as GoogleTokenInfoClaims;
    const claimsCheck = validateGoogleTokenClaims(gData, expectedClientId);
    if (!claimsCheck.ok) {
      return NextResponse.json({ error: claimsCheck.error }, { status: 401 });
    }

    const { email, sub } = claimsCheck;

    const existingOwner = await prisma.user.findFirst({
      where: {
        id: { not: user.id },
        OR: [{ googleId: sub }, { googleEmail: email }],
      },
      select: { id: true },
    });
    if (existingOwner) {
      return NextResponse.json(
        { error: "Akun Google ini sudah terhubung ke akun lain." },
        { status: 409 }
      );
    }

    if (user.googleId && user.googleId !== sub) {
      return NextResponse.json(
        {
          error:
            "Akun Anda sudah terhubung ke akun Google lain. Hubungi Admin bila ingin menggantinya.",
        },
        { status: 409 }
      );
    }

    const linkedAt = user.googleLinkedAt ?? new Date();
    try {
      await prisma.user.update({
        where: { id: user.id },
        data: {
          googleId: sub,
          googleEmail: email,
          googleLinkedAt: linkedAt,
          ...(user.contactEmail ? {} : { contactEmail: email }),
        },
      });
    } catch (e) {
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === "P2002"
      ) {
        return NextResponse.json(
          { error: "Akun Google ini sudah terhubung ke akun lain." },
          { status: 409 }
        );
      }
      throw e;
    }

    await recordAuditLog({
      actorId: session.userId,
      action:
        user.role !== "MEMBER"
          ? "GOOGLE_LINK_MANAGEMENT"
          : "GOOGLE_LINK_MEMBER",
      targetUserId: user.id,
      ipAddress: ip,
      metadata: {
        username: user.username,
        manualLoginId: user.manualLoginId,
        role: user.role,
        googleEmail: email,
        linkedAt: linkedAt.toISOString(),
      },
    });

    return NextResponse.json(
      {
        ok: true,
        googleEmail: email,
        googleLinkedAt: linkedAt.toISOString(),
        message: `Akun Google ${email} berhasil dihubungkan ke akun ini.`,
      },
      { headers: AUTH_NO_STORE_HEADERS }
    );
  } catch (err) {
    logStructured({
      level: "error",
      event: "AUTH_GOOGLE_LINK_ERROR",
      requestId,
      route: "/api/auth/google/link",
      msg: "Gagal menghubungkan akun Google.",
      meta: err,
    });
    return NextResponse.json(
      { error: "Gagal menghubungkan akun Google." },
      { status: 500, headers: { ...AUTH_NO_STORE_HEADERS, "x-request-id": requestId } }
    );
  }
}
