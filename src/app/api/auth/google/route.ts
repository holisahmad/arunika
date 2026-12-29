import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  REFERRAL_COOKIE_NAME,
  SESSION_COOKIE_NAME,
  isModuleFrozen,
  signSessionToken,
} from "@/lib/auth";
import {
  CURRENT_TERMS_VERSION,
  GoogleTokenInfoClaims,
  normalizeWhatsappId,
  validateGoogleTokenClaims,
} from "@/lib/auth-helpers";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

const googleSchema = z.object({
  idToken: z.string().min(10),
  waNumber: z.string().trim().optional(),
  city: z.string().trim().optional(),
  referralCode: z.string().trim().optional(),
  agreed: z.boolean().optional(),
});

function buildGoogleUsernameCandidate(email: string, attempt: number): string {
  const baseSlug =
    email
      .split("@")[0]
      .toLowerCase()
      .replace(/[^a-z0-9_]/g, "")
      .slice(0, 14) || "member";
  const suffix = crypto.randomBytes(2).toString("hex");
  return attempt === 0 ? `${baseSlug}_${suffix}` : `${baseSlug}_${suffix}${attempt}`;
}

function buildGoogleRefCode(baseSlug: string): string {
  const clean = baseSlug.replace(/[^a-z0-9]/gi, "").toUpperCase().slice(0, 8).padEnd(3, "X");
  const suffix = crypto.randomBytes(2).toString("hex").toUpperCase();
  return `${clean}-${suffix}`;
}

export async function POST(request: Request) {
  const ip = getClientIp(request.headers);
  const rl = checkRateLimit(`google:${ip}`, 10, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Terlalu banyak permintaan." }, { status: 429 });
  }

  try {
    const body = await request.json();
    const parsed = googleSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Token Google tidak valid." }, { status: 400 });
    }

    const expectedClientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;
    if (!expectedClientId) {
      return NextResponse.json(
        { error: "Login Google belum dikonfigurasi di server." },
        { status: 503 }
      );
    }

    const verifyRes = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(parsed.data.idToken)}`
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

    const { email, sub, name } = claimsCheck;

    // 1. Cari by googleId terlebih dahulu
    let user = await prisma.user.findUnique({
      where: { googleId: sub },
      select: {
        id: true,
        username: true,
        role: true,
        accountType: true,
        isSuspended: true,
        googleId: true,
        sessionVersion: true,
      },
    });

    // 2. Jika belum tertaut googleId, cek by email yang sudah verified
    if (!user) {
      const byEmail = await prisma.user.findUnique({
        where: { email },
        select: {
          id: true,
          username: true,
          role: true,
          accountType: true,
          isSuspended: true,
          googleId: true,
          sessionVersion: true,
        },
      });

      if (byEmail) {
        if (byEmail.accountType === "PROMO") {
          return NextResponse.json(
            { error: "Akun promosi perusahaan tidak dapat login." },
            { status: 403 }
          );
        }
        if (byEmail.googleId && byEmail.googleId !== sub) {
          return NextResponse.json(
            { error: "Email ini sudah terhubung dengan akun Google lain." },
            { status: 409 }
          );
        }
        user = await prisma.user.update({
          where: { id: byEmail.id },
          data: { googleId: sub },
          select: {
            id: true,
            username: true,
            role: true,
            accountType: true,
            isSuspended: true,
            googleId: true,
            sessionVersion: true,
          },
        });
      }
    }

    if (user?.accountType === "PROMO") {
      return NextResponse.json(
        { error: "Akun promosi perusahaan tidak dapat login." },
        { status: 403 }
      );
    }

    // 3. Jika user Google baru, wajib lengkapi WA aktif + kota + persetujuan ketentuan
    if (!user) {
      if (await isModuleFrozen("FREEZE_REGISTER")) {
        return NextResponse.json(
          { error: "Pendaftaran member baru sedang ditutup sementara." },
          { status: 503 }
        );
      }

      const hasProfileInput =
        Boolean(parsed.data.waNumber) &&
        Boolean(parsed.data.city) &&
        parsed.data.agreed === true;

      if (!hasProfileInput) {
        return NextResponse.json({
          requiresProfileCompletion: true,
          profile: {
            email,
            fullName: name || email.split("@")[0],
          },
        });
      }

      const waCheck = normalizeWhatsappId(parsed.data.waNumber || "");
      if (!waCheck.valid) {
        return NextResponse.json(
          { error: waCheck.error || "Nomor WhatsApp tidak valid." },
          { status: 400 }
        );
      }

      const existingWa = await prisma.user.findFirst({
        where: { waNumber: waCheck.normalized },
        select: { id: true },
      });
      if (existingWa) {
        return NextResponse.json(
          {
            error:
              "Nomor WhatsApp sudah terdaftar di akun lain. Hubungi Admin bila Anda merasa ini nomor Anda sendiri.",
          },
          { status: 409 }
        );
      }

      const city = (parsed.data.city || "").trim();
      if (city.length < 2 || city.length > 60) {
        return NextResponse.json(
          { error: "Kota domisili wajib diisi (2–60 karakter)." },
          { status: 400 }
        );
      }

      const cookieStore = await cookies();
      const cookieRef = cookieStore.get(REFERRAL_COOKIE_NAME)?.value;
      const refInput = (parsed.data.referralCode || cookieRef || "").trim();

      let referredById: string | null = null;
      if (refInput) {
        const refUser = await prisma.user.findFirst({
          where: {
            OR: [
              { referralCode: refInput.toUpperCase() },
              { username: refInput.toLowerCase() },
            ],
          },
          select: { id: true, isSuspended: true },
        });
        if (!refUser || refUser.isSuspended) {
          return NextResponse.json(
            {
              error:
                "Kode referral atau username pengajak tidak ditemukan atau akun pengajak tidak aktif.",
            },
            { status: 400 }
          );
        }
        referredById = refUser.id;
      }

      const now = new Date();
      for (let attempt = 0; attempt < 6; attempt++) {
        const username = buildGoogleUsernameCandidate(email, attempt);
        const myRefCode = buildGoogleRefCode(username);
        try {
          user = await prisma.user.create({
            data: {
              username,
              email,
              googleId: sub,
              fullName: name || username,
              waNumber: waCheck.normalized,
              city,
              referralCode: myRefCode,
              referredById,
              termsVersion: CURRENT_TERMS_VERSION,
              termsAcceptedAt: now,
              wallet: { create: {} },
              cycles: { create: { cycleNumber: 1 } },
            },
            select: {
              id: true,
              username: true,
              role: true,
              accountType: true,
              isSuspended: true,
              googleId: true,
              sessionVersion: true,
            },
          });
          break;
        } catch (e) {
          if (
            e instanceof Prisma.PrismaClientKnownRequestError &&
            e.code === "P2002" &&
            attempt < 5
          ) {
            continue;
          }
          throw e;
        }
      }

      if (!user) {
        return NextResponse.json(
          { error: "Gagal membuat akun Google baru. Silakan coba lagi." },
          { status: 500 }
        );
      }
    }

    if (user.isSuspended) {
      return NextResponse.json(
        { error: "Akun Anda sedang ditangguhkan sementara oleh Admin. Hubungi Pusat Bantuan untuk informasi lebih lanjut." },
        { status: 403 }
      );
    }

    const token = await signSessionToken({
      userId: user.id,
      role: user.role,
      username: user.username,
      sessionVersion: user.sessionVersion,
    });

    const res = NextResponse.json({
      ok: true,
      user: { id: user.id, username: user.username, role: user.role },
    });
    res.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });
    return res;
  } catch (err) {
    console.error("Google OAuth error:", err);
    return NextResponse.json(
      { error: "Gagal memproses login Google." },
      { status: 500 }
    );
  }
}
