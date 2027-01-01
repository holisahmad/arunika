import { NextResponse } from "next/server";
import { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "@/lib/auth";
import { hasFinalReferralUsername } from "@/lib/auth-helpers";
import { canAccessCorporatePresentation } from "@/lib/marketing-materials";

export async function GET() {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json(
      { error: "Sesi Anda telah berakhir. Silakan login kembali." },
      { status: 401 }
    );
  }
  if (session.mustChangePassword) {
    return NextResponse.json(
      {
        error: "Anda wajib membuat password baru terlebih dahulu.",
        mustChangePassword: true,
      },
      { status: 403 }
    );
  }

  const user = await prisma.user.findUnique({
    where: { id: session.userId },
    select: {
      id: true,
      username: true,
      manualLoginId: true,
      passwordHash: true,
      googleId: true,
      fullName: true,
      role: true,
      city: true,
      referralCode: true,
      isSuspended: true,
    },
  });

  if (!user || user.isSuspended) {
    return NextResponse.json(
      { error: "Akun tidak ditemukan atau sedang ditangguhkan sementara." },
      { status: 403 }
    );
  }

  const canViewCompanyDeck = canAccessCorporatePresentation(user.role);

  const [starterEbooks, featuredEbooks] = await Promise.all([
    prisma.ebook.findMany({
      where: { isActive: true, isStarter: true },
      orderBy: { createdAt: "asc" },
      take: 2,
      select: {
        id: true,
        title: true,
        synopsis: true,
      },
    }),
    prisma.ebook.findMany({
      where: { isActive: true },
      orderBy: [{ isStarter: "desc" }, { createdAt: "desc" }],
      take: 6,
      select: {
        id: true,
        title: true,
        synopsis: true,
        isStarter: true,
      },
    }),
  ]);

  let companyStats: {
    activeEbookCount: number;
    starterEbookCount: number;
    activeMemberCount: number;
    citiesCount: number;
  } | null = null;

  if (canViewCompanyDeck) {
    const [activeEbookCount, starterEbookCount, activeMemberCount, cities] =
      await Promise.all([
        prisma.ebook.count({ where: { isActive: true } }),
        prisma.ebook.count({ where: { isActive: true, isStarter: true } }),
        prisma.user.count({
          where: {
            role: UserRole.MEMBER,
            cycles: { some: { status: { not: "REGISTERED_UNPAID" } } },
          },
        }),
        prisma.user.groupBy({
          by: ["city"],
          where: { role: UserRole.MEMBER },
        }),
      ]);

    companyStats = {
      activeEbookCount,
      starterEbookCount,
      activeMemberCount,
      citiesCount: cities.length,
    };
  }

  return NextResponse.json({
    user: {
      username: user.username,
      manualLoginId: user.manualLoginId,
      hasFinalUsername: hasFinalReferralUsername(user),
      fullName: user.fullName,
      role: user.role,
      city: user.city,
      referralCode: user.referralCode,
    },
    canViewCompanyDeck,
    starterEbooks,
    featuredEbooks,
    companyStats,
  });
}
