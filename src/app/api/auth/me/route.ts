import { NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

/**
 * Endpoint ringan untuk memeriksa status sesi di halaman publik (mis. /help)
 * tanpa memicu error HTTP 401 pada pengunjung yang belum login.
 */
export async function GET() {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ authenticated: false, user: null });
  }

  const user = await prisma.user.findUnique({
    where: { id: session.userId },
    select: {
      username: true,
      fullName: true,
      role: true,
      city: true,
      isSuspended: true,
    },
  });

  if (!user || user.isSuspended) {
    return NextResponse.json({ authenticated: false, user: null });
  }

  return NextResponse.json({
    authenticated: true,
    user: {
      username: user.username,
      fullName: user.fullName,
      role: user.role,
      city: user.city,
    },
  });
}
