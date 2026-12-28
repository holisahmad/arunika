import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

export async function GET(request: Request) {
  const ip = getClientIp(request.headers);
  const rl = checkRateLimit(`check-username:${ip}`, 30, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Terlalu banyak permintaan pengecekan." },
      { status: 429 }
    );
  }

  const { searchParams } = new URL(request.url);
  const username = (searchParams.get("username") || "").trim().toLowerCase();

  if (!/^[a-z0-9_]{3,24}$/.test(username)) {
    return NextResponse.json({
      valid: false,
      available: false,
      message: "3–24 karakter: huruf kecil, angka, atau garis bawah.",
    });
  }

  const existing = await prisma.user.findUnique({
    where: { username },
    select: { id: true },
  });

  return NextResponse.json({
    valid: true,
    available: !existing,
    message: existing ? "Username sudah digunakan." : "Username tersedia.",
  });
}
