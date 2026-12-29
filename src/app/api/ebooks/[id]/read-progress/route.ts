import { NextResponse } from "next/server";
import { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "@/lib/auth";
import { getEbookManifest } from "@/lib/ebook-pages";
import {
  clampProgressPage,
  getUserEbookAccessContext,
} from "@/lib/ebook-starter";

function getTodayWib(): string {
  const wibMs = Date.now() + 7 * 3600_000;
  return new Date(wibMs).toISOString().slice(0, 10);
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: "Sesi Anda telah berakhir. Silakan login kembali." }, { status: 401 });
  }

  // Admin, developer, atau sesi impersonate tidak dihitung ke statistik pembaca member
  if (
    session.impersonatorId ||
    session.role === UserRole.ADMIN_MEMBER ||
    session.role === UserRole.DEVELOPER
  ) {
    return NextResponse.json({ ok: true, ignored: true });
  }

  const { id } = await context.params;
  const userAccount = await prisma.user.findUnique({
    where: { id: session.userId },
    select: { accountType: true },
  });
  if (userAccount?.accountType === "PROMO") {
    return NextResponse.json({ ok: true, ignored: true });
  }
  const ebook = await prisma.ebook.findUnique({
    where: { id },
    select: { id: true, filePath: true, isActive: true, isStarter: true },
  });
  if (!ebook) {
    return NextResponse.json({ error: "eBook tidak ditemukan." }, { status: 404 });
  }

  if (!ebook.isActive) {
    return NextResponse.json({ error: "Anda tidak memiliki izin untuk mengakses data ini." }, { status: 403 });
  }

  const accessCtx = await getUserEbookAccessContext(session.userId);
  if (accessCtx.isActiveMember) {
    const alloc = await prisma.userEbookAllocation.findUnique({
      where: { userId_ebookId: { userId: session.userId, ebookId: id } },
      select: { id: true },
    });
    if (!alloc) {
      return NextResponse.json({ error: "Anda tidak memiliki izin untuk mengakses data ini." }, { status: 403 });
    }
  } else {
    if (!ebook.isStarter || !accessCtx.isStarterActive) {
      return NextResponse.json({ error: "Anda tidak memiliki izin untuk mengakses data ini." }, { status: 403 });
    }
  }

  const body = await request.json().catch(() => ({}));
  const manifest = getEbookManifest(ebook.filePath);
  const totalPages = Math.max(
    1,
    manifest?.pageCount || Number(body.totalPages) || 1
  );
  const { page, percent } = clampProgressPage(Number(body.page) || 1, totalPages);
  const today = getTodayWib();
  const segment = accessCtx.isActiveMember ? "ACTIVE" : "STARTER";

  await prisma.$transaction(async (tx) => {
    const existing = await tx.ebookReadProgress.findUnique({
      where: { userId_ebookId: { userId: session.userId, ebookId: id } },
    });

    const isNewDayOrFirst = !existing || existing.lastReadDate !== today;

    if (!existing) {
      await tx.ebookReadProgress.create({
        data: {
          userId: session.userId,
          ebookId: id,
          maxPageReached: page,
          totalPages,
          maxPercent: percent,
          lastReadDate: today,
          isStarterSegment: !accessCtx.isActiveMember,
        },
      });
    } else {
      const nextMaxPage = Math.max(existing.maxPageReached, page);
      const nextMaxPct = Math.max(existing.maxPercent, percent);
      await tx.ebookReadProgress.update({
        where: { id: existing.id },
        data: {
          maxPageReached: nextMaxPage,
          totalPages,
          maxPercent: nextMaxPct,
          lastReadDate: today,
          lastReadAt: new Date(),
          isStarterSegment: !accessCtx.isActiveMember,
        },
      });
    }

    // Dedupe sesi & pembaca unik harian per user + eBook + hari
    if (isNewDayOrFirst) {
      await tx.ebookDailyStat.upsert({
        where: {
          ebookId_date_segment: {
            ebookId: id,
            date: today,
            segment,
          },
        },
        create: {
          ebookId: id,
          date: today,
          segment,
          sessions: 1,
          uniqueReaders: 1,
        },
        update: {
          sessions: { increment: 1 },
          uniqueReaders: { increment: 1 },
        },
      });
    }
  });

  return NextResponse.json({ ok: true });
}
