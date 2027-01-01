import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import bcrypt from "bcryptjs";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  REFERRAL_COOKIE_NAME,
  SESSION_COOKIE_NAME,
  isModuleFrozen,
  signSessionToken,
} from "@/lib/auth";
import { hashPreviewToken, isPreviewLinkActive } from "@/lib/ebook-preview";
import {
  CURRENT_TERMS_VERSION,
  buildManualLoginId,
  normalizeWhatsappId,
  validateManualUsername,
} from "@/lib/auth-helpers";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

const registerSchema = z.object({
  username: z
    .string()
    .trim()
    .toLowerCase()
    .min(3, "Username minimal 3 karakter")
    .max(24, "Username maksimal 24 karakter")
    .regex(
      /^[a-z0-9_]+$/,
      "Username hanya boleh huruf kecil, angka, dan garis bawah"
    ),
  email: z.string().trim().toLowerCase().email("Format email tidak valid"),
  password: z.string().min(8, "Password minimal 8 karakter"),
  fullName: z.string().trim().min(2, "Nama lengkap minimal 2 karakter").max(80),
  waNumber: z.string().trim().min(9, "Nomor WhatsApp minimal 9 digit").max(22),
  city: z.string().trim().min(2, "Kota domisili wajib diisi").max(60),
  referralCode: z.string().trim().optional(),
  agreed: z
    .boolean({
      error: (issue) =>
        issue.input === undefined
          ? "Anda wajib menyetujui Ketentuan Penggunaan & Privasi."
          : "Persetujuan Ketentuan Penggunaan & Privasi tidak valid.",
    })
    .refine((v) => v === true, {
      message: "Anda wajib menyetujui Ketentuan Penggunaan & Privasi.",
    }),
  previewToken: z.string().trim().max(128).optional(),
  website: z.string().optional(), // honeypot anti-bot
});

function generateReferralCode(username: string): string {
  const suffix = crypto.randomBytes(2).toString("hex").toUpperCase();
  const prefix = username
    .replace(/[^a-z0-9]/gi, "")
    .toUpperCase()
    .slice(0, 8)
    .padEnd(3, "X");
  return `${prefix}-${suffix}`;
}

export async function POST(request: Request) {
  const ip = getClientIp(request.headers);
  const rl = checkRateLimit(`register:${ip}`, 10, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Terlalu banyak percobaan pendaftaran. Coba lagi 1 menit." },
      { status: 429 }
    );
  }

  if (await isModuleFrozen("FREEZE_REGISTER")) {
    return NextResponse.json(
      {
        error:
          "Pendaftaran member baru sedang ditutup sementara untuk pemeliharaan.",
      },
      { status: 503 }
    );
  }

  try {
    const body = await request.json();
    const parsed = registerSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Data tidak valid." },
        { status: 400 }
      );
    }

    if (parsed.data.website) {
      return NextResponse.json({ error: "Permintaan ditolak." }, { status: 400 });
    }

    const waCheck = normalizeWhatsappId(parsed.data.waNumber);
    if (!waCheck.valid) {
      return NextResponse.json(
        { error: waCheck.error || "Nomor WhatsApp tidak valid." },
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

    const username = usernameCheck.normalized;
    const manualLoginId = buildManualLoginId(username);
    const email = parsed.data.email;

    const [existing, existingWa] = await Promise.all([
      prisma.user.findFirst({
        where: { OR: [{ username }, { manualLoginId }, { email }] },
        select: { id: true, username: true, manualLoginId: true, email: true },
      }),
      prisma.user.findFirst({
        where: { waNumber: waCheck.normalized },
        select: { id: true },
      }),
    ]);
    if (existing) {
      return NextResponse.json(
        {
          error:
            existing.username === username ||
            existing.manualLoginId === manualLoginId
              ? "Username sudah digunakan."
              : "Email kontak sudah terdaftar.",
        },
        { status: 409 }
      );
    }
    if (existingWa) {
      return NextResponse.json(
        {
          error:
            "Nomor WhatsApp sudah terdaftar di akun lain. Hubungi Admin bila Anda merasa ini nomor Anda sendiri.",
        },
        { status: 409 }
      );
    }

    const cookieStore = await cookies();
    const cookieRef = cookieStore.get(REFERRAL_COOKIE_NAME)?.value;
    const explicitRef = (parsed.data.referralCode || "").trim();
    const refInput = explicitRef || (cookieRef || "").trim();
    const rawPreviewToken = (
      parsed.data.previewToken ||
      cookieStore.get("arunika_pl")?.value ||
      ""
    ).trim();

    let referredById: string | null = null;
    if (refInput) {
      const referrer = await prisma.user.findFirst({
        where: {
          OR: [
            { referralCode: refInput.toUpperCase() },
            { username: refInput.toLowerCase() },
          ],
        },
        select: { id: true, isSuspended: true },
      });
      if (!referrer || referrer.isSuspended) {
        return NextResponse.json(
          {
            error:
              "Kode referral atau username pengajak tidak ditemukan atau akun pengajak tidak aktif.",
          },
          { status: 400 }
        );
      }
      referredById = referrer.id;
    }

    const now = new Date();
    let validPreviewLinkId: string | null = null;
    if (
      referredById &&
      rawPreviewToken.length >= 16 &&
      rawPreviewToken.length <= 128
    ) {
      const previewLink = await prisma.ebookPreviewLink.findUnique({
        where: { tokenHash: hashPreviewToken(rawPreviewToken) },
        select: {
          id: true,
          userId: true,
          expiresAt: true,
          revokedAt: true,
          ebook: { select: { isActive: true, isShareable: true } },
        },
      });
      if (
        previewLink &&
        previewLink.userId === referredById &&
        previewLink.ebook.isActive &&
        previewLink.ebook.isShareable &&
        isPreviewLinkActive(previewLink, now)
      ) {
        validPreviewLinkId = previewLink.id;
      }
    }

    const sourceChannel = validPreviewLinkId
      ? "EBOOK_PREVIEW"
      : referredById
      ? "LANDING_REFERRAL"
      : "DIRECT";

    const passwordHash = await bcrypt.hash(parsed.data.password, 12);

    let user: {
      id: string;
      username: string;
      role: import("@prisma/client").UserRole;
      sessionVersion: number;
    } | null = null;
    for (let attempt = 0; attempt < 5; attempt++) {
      const myRefCode = generateReferralCode(username);
      try {
        user = await prisma.user.create({
          data: {
            username,
            manualLoginId,
            manualLoginCreatedAt: now,
            email,
            contactEmail: email,
            passwordHash,
            fullName: parsed.data.fullName,
            waNumber: waCheck.normalized,
            city: parsed.data.city,
            referralCode: myRefCode,
            referredById,
            sourceChannel,
            previewLinkId: validPreviewLinkId,
            termsVersion: CURRENT_TERMS_VERSION,
            termsAcceptedAt: now,
            wallet: { create: {} },
            cycles: { create: { cycleNumber: 1 } },
          },
          select: { id: true, username: true, role: true, sessionVersion: true },
        });
        break;
      } catch (e) {
        if (
          e instanceof Prisma.PrismaClientKnownRequestError &&
          e.code === "P2002"
        ) {
          const target = Array.isArray(e.meta?.target)
            ? e.meta.target.join(",")
            : String(e.meta?.target || "");
          if (target.includes("referralCode") && attempt < 4) {
            continue;
          }
          return NextResponse.json(
            { error: "Username atau email sudah terdaftar." },
            { status: 409 }
          );
        }
        throw e;
      }
    }

    if (!user) {
      return NextResponse.json(
        { error: "Gagal menghasilkan kode referral unik. Silakan coba lagi." },
        { status: 500 }
      );
    }

    if (validPreviewLinkId) {
      await prisma.ebookPreviewLink.update({
        where: { id: validPreviewLinkId },
        data: { registrationsCount: { increment: 1 } },
      });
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
    console.error("Register error:", err);
    return NextResponse.json(
      { error: "Gagal memproses pendaftaran." },
      { status: 500 }
    );
  }
}
