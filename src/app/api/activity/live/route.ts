import { NextResponse } from "next/server";
import { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "@/lib/auth";
import { getFromCache, setIntoCache } from "@/lib/cache";

function maskMemberName(fullName: string, username: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    const first = parts[0];
    const maskedFirst =
      first.length <= 2 ? `${first[0] ?? "M"}*` : `${first.slice(0, 2)}**`;
    const lastInitial = parts[1][0]?.toUpperCase() || "";
    return `${maskedFirst} ${lastInitial}.`;
  }
  const clean = (parts[0] || username).trim();
  if (clean.length <= 2) return `${clean[0] ?? "M"}***`;
  return `${clean.slice(0, 2)}***`;
}

export async function GET() {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: "Sesi Anda telah berakhir. Silakan login kembali." }, { status: 401 });
  }

  const pref = await prisma.user.findUnique({
    where: { id: session.userId },
    select: { notifLiveToastOptOut: true },
  });
  if (pref?.notifLiveToastOptOut) {
    return NextResponse.json({ events: [], optedOut: true });
  }

  const cached = getFromCache<{ events: unknown[] }>("live_activity_stages");
  if (cached) {
    return NextResponse.json(cached);
  }

  const thirtyDaysAgo = new Date(Date.now() - 30 * 86_400_000);

  const recentSlots = await prisma.matrixSlot.findMany({
    where: {
      stage: { in: [1, 2, 3] },
      qualifiedAt: { gte: thirtyDaysAgo },
      cycle: {
        user: {
          role: UserRole.MEMBER,
          accountType: "ORGANIC",
          isSuspended: false,
        },
      },
    },
    orderBy: [{ qualifiedAt: "desc" }, { queueSeq: "desc" }],
    take: 3,
    select: {
      id: true,
      stage: true,
      qualifiedAt: true,
      cycle: {
        select: {
          user: {
            select: {
              fullName: true,
              username: true,
              city: true,
            },
          },
        },
      },
    },
  });

  const events = recentSlots.map((slot) => ({
    id: `slot_${slot.id}`,
    type: "STAGE_ENTRY" as const,
    stage: slot.stage,
    label: maskMemberName(slot.cycle.user.fullName, slot.cycle.user.username),
    city: slot.cycle.user.city,
    text: `masuk siklus Tahap ${slot.stage}`,
    at: slot.qualifiedAt.toISOString(),
  }));

  const payload = { events };
  setIntoCache("live_activity_stages", payload, 30_000);
  return NextResponse.json(payload);
}
