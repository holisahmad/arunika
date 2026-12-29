import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "@/lib/auth";
import { normalizeWhatsappId } from "@/lib/auth-helpers";
import { normalizeCityName } from "@/lib/bank-helpers";
import { recordAuditLog } from "@/lib/audit";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { invalidateCache } from "@/lib/cache";

const profilePatchSchema = z.object({
  city: z.string().trim().min(2, "Kota domisili minimal 2 karakter").max(60).optional(),
  waNumber: z.string().trim().min(9, "Nomor WhatsApp minimal 9 digit").max(22).optional(),
  currentPassword: z.string().optional(),
  confirmWaChange: z.boolean().optional(),
  notifLiveToastOptOut: z.boolean().optional(),
  notifStarterOptOut: z.boolean().optional(),
});

export async function PATCH(request: Request) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: "Sesi Anda telah berakhir. Silakan login kembali." }, { status: 401 });
  }

  if (session.impersonatorId) {
    return NextResponse.json(
      {
        error:
          "Perubahan data sensitif profil tidak diizinkan saat mode impersonate admin.",
      },
      { status: 403 }
    );
  }

  const ip = getClientIp(request.headers);
  const rl = checkRateLimit(`profile:${session.userId}:${ip}`, 10, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Terlalu banyak perubahan profil. Tunggu 1 menit." },
      { status: 429 }
    );
  }

  try {
    const body = await request.json();
    const parsed = profilePatchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Data profil tidak valid." },
        { status: 400 }
      );
    }

    // Mode khusus pembaruan preferensi notifikasi tanpa mengubah kota/WA
    if (parsed.data.city === undefined && parsed.data.waNumber === undefined) {
      if (
        parsed.data.notifLiveToastOptOut === undefined &&
        parsed.data.notifStarterOptOut === undefined
      ) {
        return NextResponse.json(
          { error: "Tidak ada data profil atau preferensi yang dikirim." },
          { status: 400 }
        );
      }
      const updatedPref = await prisma.user.update({
        where: { id: session.userId },
        data: {
          ...(parsed.data.notifLiveToastOptOut !== undefined
            ? { notifLiveToastOptOut: parsed.data.notifLiveToastOptOut }
            : {}),
          ...(parsed.data.notifStarterOptOut !== undefined
            ? { notifStarterOptOut: parsed.data.notifStarterOptOut }
            : {}),
        },
        select: {
          notifLiveToastOptOut: true,
          notifStarterOptOut: true,
        },
      });
      return NextResponse.json({
        ok: true,
        ...updatedPref,
        message: "Preferensi notifikasi berhasil disimpan.",
      });
    }

    const cleanCity = normalizeCityName(parsed.data.city ?? "");
    if (cleanCity.length < 2 || cleanCity.length > 60) {
      return NextResponse.json(
        { error: "Kota domisili wajib 2–60 karakter." },
        { status: 400 }
      );
    }

    const waCheck = normalizeWhatsappId(parsed.data.waNumber ?? "");
    if (!waCheck.valid) {
      return NextResponse.json(
        { error: waCheck.error || "Nomor WhatsApp tidak valid." },
        { status: 400 }
      );
    }

    const user = await prisma.user.findUnique({
      where: { id: session.userId },
      select: {
        id: true,
        city: true,
        waNumber: true,
        passwordHash: true,
      },
    });
    if (!user) {
      return NextResponse.json({ error: "Sesi Anda telah berakhir. Silakan login kembali." }, { status: 401 });
    }

    const waChanged = waCheck.normalized !== user.waNumber;
    const cityChanged = cleanCity !== user.city;

    if (!waChanged && !cityChanged) {
      return NextResponse.json({
        ok: true,
        message: "Tidak ada perubahan pada kota atau nomor WhatsApp.",
      });
    }

    // Perlindungan anti-takeover ketika nomor WhatsApp diubah
    if (waChanged) {
      if (user.passwordHash) {
        if (!parsed.data.currentPassword) {
          return NextResponse.json(
            {
              error:
                "Masukkan password saat ini untuk mengonfirmasi perubahan nomor WhatsApp.",
            },
            { status: 400 }
          );
        }
        const match = await bcrypt.compare(
          parsed.data.currentPassword,
          user.passwordHash
        );
        if (!match) {
          return NextResponse.json(
            { error: "Password saat ini tidak sesuai." },
            { status: 400 }
          );
        }
      } else if (!parsed.data.confirmWaChange) {
        return NextResponse.json(
          {
            error:
              "Centang konfirmasi perubahan nomor WhatsApp untuk akun Google.",
          },
          { status: 400 }
        );
      }

      const existingWa = await prisma.user.findFirst({
        where: {
          waNumber: waCheck.normalized,
          id: { not: user.id },
        },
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
    }

    await prisma.user.update({
      where: { id: user.id },
      data: {
        city: cleanCity,
        waNumber: waCheck.normalized,
      },
    });

    if (cityChanged) {
      invalidateCache("landing:public:summary");
    }

    await recordAuditLog({
      actorId: session.userId,
      action: "UPDATE_PROFILE",
      targetUserId: user.id,
      metadata: {
        cityChanged,
        waChanged,
        city: cleanCity,
      },
    });

    return NextResponse.json({
      ok: true,
      city: cleanCity,
      waNumber: waCheck.normalized,
      message: "Data kota dan/atau WhatsApp berhasil diperbarui.",
    });
  } catch (err) {
    console.error("Profile update error:", err);
    return NextResponse.json(
      { error: "Gagal memperbarui data profil." },
      { status: 500 }
    );
  }
}
