import { NextResponse } from "next/server";
import { Prisma, UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { maskWaNumber } from "@/lib/corporate-helpers";
import { maskAccountNumber } from "@/lib/dashboard-helpers";

export async function GET(request: Request) {
  const auth = await requireRole([UserRole.ADMIN_MEMBER, UserRole.DEVELOPER]);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { searchParams } = new URL(request.url);
  const q = (searchParams.get("q") || "").trim().slice(0, 64);
  const statusFilter = searchParams.get("status") || "ALL";
  const city = (searchParams.get("city") || "").trim();
  const cursor = Math.max(
    0,
    Number.parseInt(searchParams.get("cursor") || "0", 10) || 0
  );
  const limit = Math.min(
    100,
    Math.max(1, Number.parseInt(searchParams.get("limit") || "50", 10) || 50)
  );

  // Optimasi ringan: awalan '@' memfokuskan pencarian prefix pada username agar lebih hemat scan
  const searchFilter: Prisma.UserWhereInput | undefined = q
    ? q.startsWith("@") && q.length > 1
      ? { username: { startsWith: q.slice(1), mode: "insensitive" } }
      : {
          OR: [
            { username: { contains: q, mode: "insensitive" } },
            { fullName: { contains: q, mode: "insensitive" } },
            { city: { contains: q, mode: "insensitive" } },
          ],
        }
    : undefined;

  const where: Prisma.UserWhereInput = {
    role: { in: [UserRole.MEMBER, UserRole.CONSULTANT] },
    ...(city && city !== "ALL" ? { city } : {}),
    ...(statusFilter === "FROZEN"
      ? { isWdFrozen: true }
      : statusFilter === "SUSPENDED"
      ? { isSuspended: true }
      : statusFilter === "AKTIF"
      ? { isWdFrozen: false, isSuspended: false }
      : {}),
    ...(searchFilter ? searchFilter : {}),
  };

  const [rows, totalMatching] = await Promise.all([
    prisma.user.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: cursor,
      take: limit,
      select: {
        id: true,
        username: true,
        fullName: true,
        city: true,
        role: true,
        accountType: true,
        waNumber: true,
        isSuspended: true,
        isWdFrozen: true,
        createdAt: true,
        referredBy: {
          select: { username: true, fullName: true },
        },
        bankAccount: {
          select: {
            isLocked: true,
            bankName: true,
            accountNumber: true,
            wdCooldownUntil: true,
          },
        },
        cycles: {
          orderBy: { cycleNumber: "desc" },
          take: 1,
          select: { status: true, currentStage: true },
        },
      },
    }),
    prisma.user.count({ where }),
  ]);

  const members = rows.map((m) => ({
    id: m.id,
    username: m.username,
    fullName: m.fullName,
    city: m.city,
    role: m.role,
    accountType: m.accountType,
    maskedWa: maskWaNumber(m.waNumber),
    isSuspended: m.isSuspended,
    isWdFrozen: m.isWdFrozen,
    createdAt: m.createdAt,
    referredBy: m.referredBy
      ? { username: m.referredBy.username, fullName: m.referredBy.fullName }
      : null,
    cycleStatus: m.cycles[0]?.status ?? "REGISTERED_UNPAID",
    currentStage: m.cycles[0]?.currentStage ?? 0,
    bankAccount: m.bankAccount
      ? {
          isLocked: m.bankAccount.isLocked,
          bankName: m.bankAccount.bankName,
          maskedNumber: maskAccountNumber(m.bankAccount.accountNumber),
          wdCooldownUntil: m.bankAccount.wdCooldownUntil
            ? m.bankAccount.wdCooldownUntil.toISOString()
            : null,
        }
      : null,
  }));

  const nextCursor =
    cursor + members.length < totalMatching ? cursor + members.length : null;

  return NextResponse.json({ members, totalMatching, nextCursor });
}
