import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  SESSION_COOKIE_NAME,
  getServerSession,
  signSessionToken,
} from "@/lib/auth";
import { recordAuditLog } from "@/lib/audit";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

const schema = z.object({
  oldPassword: z.string().min(1).max(100).optional(),
  newPassword: z
    .string()
    .min(8, "Password baru minimal 8 karakter")
    .max(100, "Password baru maksimal 100 karakter"),
});

export async function POST(request: Request) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: "Sesi Anda telah berakhir. Silakan login kembali." }, { status: 401 });
  }

  if (session.impersonatorId) {
    return NextResponse.json(
      {
        error:
          "Aksi sensitif ubah atau buat password tidak diizinkan saat Mode Bantuan Admin aktif.",
      },
      { status: 403 }
    );
  }

  const ip = getClientIp(request.headers);
  const rl = checkRateLimit(`change-pw:${session.userId}:${ip}`, 8, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Terlalu banyak percobaan ubah password. Tunggu 1 menit." },
      { status: 429 }
    );
  }

  try {
    const body = await request.json();
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Input tidak valid." },
        { status: 400 }
      );
    }

    const user = await prisma.user.findUnique({
      where: { id: session.userId },
      select: {
        id: true,
        username: true,
        role: true,
        passwordHash: true,
        mustChangePassword: true,
      },
    });
    if (!user) {
      return NextResponse.json({ error: "Sesi Anda telah berakhir. Silakan login kembali." }, { status: 401 });
    }

    const isInitialSet = !user.passwordHash;
    if (user.passwordHash) {
      if (!parsed.data.oldPassword) {
        return NextResponse.json(
          { error: "Password saat ini wajib diisi." },
          { status: 400 }
        );
      }
      const match = await bcrypt.compare(
        parsed.data.oldPassword,
        user.passwordHash
      );
      if (!match) {
        return NextResponse.json(
          { error: "Password saat ini tidak sesuai." },
          { status: 400 }
        );
      }
      const sameAsOld = await bcrypt.compare(
        parsed.data.newPassword,
        user.passwordHash
      );
      if (sameAsOld) {
        return NextResponse.json(
          { error: "Password baru tidak boleh sama dengan password saat ini." },
          { status: 400 }
        );
      }
    }

    const newHash = await bcrypt.hash(parsed.data.newPassword, 12);
    const updated = await prisma.user.update({
      where: { id: user.id },
      data: {
        passwordHash: newHash,
        mustChangePassword: false,
        tempPasswordExpiresAt: null,
        sessionVersion: { increment: 1 },
      },
      select: { id: true, username: true, role: true, sessionVersion: true },
    });

    await recordAuditLog({
      actorId: session.userId,
      action: user.mustChangePassword
        ? "COMPLETE_TEMP_PASSWORD_RESET"
        : isInitialSet
        ? "SET_INITIAL_PASSWORD"
        : "CHANGE_PASSWORD",
      targetUserId: user.id,
    });

    // Terbitkan token baru dengan sessionVersion terbaru agar sesi saat ini tetap aktif
    // sementara sesi di perangkat lain otomatis kedaluwarsa.
    const newToken = await signSessionToken({
      userId: updated.id,
      role: updated.role,
      username: updated.username,
      sessionVersion: updated.sessionVersion,
      mustChangePassword: false,
    });

    const res = NextResponse.json({
      ok: true,
      message: isInitialSet
        ? "Password pertama berhasil dibuat. Sesi lain dinonaktifkan."
        : "Password berhasil diperbarui. Sesi perangkat lain telah dinonaktifkan.",
    });
    res.cookies.set(SESSION_COOKIE_NAME, newToken, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });
    return res;
  } catch (err) {
    console.error("Change password error:", err);
    return NextResponse.json(
      { error: "Gagal memperbarui password." },
      { status: 500 }
    );
  }
}
