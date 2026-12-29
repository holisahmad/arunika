import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "@/lib/auth";

export async function POST(request: Request) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json(
      { error: "Sesi Anda telah berakhir. Silakan login kembali." },
      { status: 401 }
    );
  }

  let seenAt = new Date();
  try {
    const body = (await request.json().catch(() => null)) as {
      seenAt?: string;
    } | null;
    if (body?.seenAt) {
      const parsed = new Date(body.seenAt);
      if (Number.isFinite(parsed.getTime()) && parsed.getTime() <= Date.now() + 60_000) {
        seenAt = parsed;
      }
    }
  } catch {
    // Gunakan timestamp server saat ini bila body kosong
  }

  // Idempoten: hanya maju jika seenAt lebih baru dari nilai yang sudah tersimpan
  const current = await prisma.user.findUnique({
    where: { id: session.userId },
    select: { lastNotifSeenAt: true },
  });
  if (!current) {
    return NextResponse.json({ error: "Akun tidak ditemukan." }, { status: 404 });
  }

  const nextSeenAt =
    current.lastNotifSeenAt && current.lastNotifSeenAt > seenAt
      ? current.lastNotifSeenAt
      : seenAt;

  await prisma.user.update({
    where: { id: session.userId },
    data: { lastNotifSeenAt: nextSeenAt },
  });

  return NextResponse.json({
    ok: true,
    lastNotifSeenAt: nextSeenAt.toISOString(),
  });
}
