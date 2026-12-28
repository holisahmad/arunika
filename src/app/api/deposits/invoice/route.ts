import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "@/lib/auth";
import {
  getOrReserveDepositInvoice,
  isDepositEligible,
} from "@/lib/deposit-invoice";

export async function GET() {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: "Sesi Anda telah berakhir. Silakan login kembali." }, { status: 401 });
  }

  const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000);

  const [user, latestCycle, pendingOwn, activePendingRows] = await Promise.all([
    prisma.user.findUnique({
      where: { id: session.userId },
      select: { role: true, isSuspended: true },
    }),
    prisma.matrixCycle.findFirst({
      where: { userId: session.userId },
      orderBy: { cycleNumber: "desc" },
      select: { cycleNumber: true, status: true },
    }),
    prisma.deposit.findFirst({
      where: { userId: session.userId, status: "PENDING" },
      select: { id: true },
    }),
    prisma.deposit.findMany({
      where: {
        status: "PENDING",
        createdAt: { gte: since24h },
        userId: { not: session.userId },
      },
      select: { uniqueCode: true },
    }),
  ]);

  if (!user) {
    return NextResponse.json({ error: "Sesi Anda telah berakhir. Silakan login kembali." }, { status: 401 });
  }

  const eligibility = isDepositEligible({
    role: user.role,
    isSuspended: user.isSuspended,
    hasPendingDeposit: Boolean(pendingOwn),
    cycleStatus: latestCycle?.status ?? null,
  });

  if (!eligibility.eligible) {
    return NextResponse.json({
      eligible: false,
      reason: eligibility.reason,
      invoice: null,
    });
  }

  const cycleNumber = latestCycle?.cycleNumber ?? 1;
  const activeCodes = new Set(activePendingRows.map((r) => r.uniqueCode));
  const invoice = getOrReserveDepositInvoice(
    session.userId,
    cycleNumber,
    activeCodes
  );

  return NextResponse.json({
    eligible: true,
    invoice,
  });
}
