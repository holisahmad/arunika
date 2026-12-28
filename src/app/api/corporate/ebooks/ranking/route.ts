import { NextResponse } from "next/server";
import { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { getEbookManifest } from "@/lib/ebook-pages";

function getWibDateDaysAgo(daysAgo: number): string {
  const wibMs = Date.now() + 7 * 3600_000 - daysAgo * 86_400_000;
  return new Date(wibMs).toISOString().slice(0, 10);
}

export async function GET(request: Request) {
  const auth = await requireRole([UserRole.ADMIN_MEMBER, UserRole.DEVELOPER]);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const url = new URL(request.url);
  const period = url.searchParams.get("period") || "30d"; // 7d | 30d | all
  const segment = url.searchParams.get("segment") || "ALL"; // ALL | STARTER | ACTIVE

  const minDate =
    period === "7d"
      ? getWibDateDaysAgo(6)
      : period === "30d"
      ? getWibDateDaysAgo(29)
      : null;

  const [ebooks, dailyStats, progressRows] = await Promise.all([
    prisma.ebook.findMany({
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        title: true,
        filePath: true,
        isActive: true,
        isStarter: true,
      },
    }),
    prisma.ebookDailyStat.groupBy({
      by: ["ebookId"],
      where: {
        ...(minDate ? { date: { gte: minDate } } : {}),
        ...(segment !== "ALL" ? { segment } : {}),
      },
      _sum: {
        sessions: true,
        uniqueReaders: true,
      },
    }),
    prisma.ebookReadProgress.findMany({
      where: {
        ...(minDate
          ? {
              lastReadDate: { gte: minDate },
            }
          : {}),
        ...(segment === "STARTER"
          ? { isStarterSegment: true }
          : segment === "ACTIVE"
          ? { isStarterSegment: false }
          : {}),
      },
      select: {
        ebookId: true,
        maxPercent: true,
        lastReadAt: true,
      },
    }),
  ]);

  const dailyMap = new Map(
    dailyStats.map((d) => [
      d.ebookId,
      {
        sessions: d._sum.sessions ?? 0,
        dailyUnique: d._sum.uniqueReaders ?? 0,
      },
    ])
  );

  const progMap = new Map<
    string,
    {
      count: number;
      sumPct: number;
      completedCount: number;
      lastReadAt: Date | null;
    }
  >();

  for (const row of progressRows) {
    const cur = progMap.get(row.ebookId) || {
      count: 0,
      sumPct: 0,
      completedCount: 0,
      lastReadAt: null,
    };
    cur.count += 1;
    cur.sumPct += row.maxPercent;
    if (row.maxPercent >= 80) cur.completedCount += 1;
    if (!cur.lastReadAt || row.lastReadAt > cur.lastReadAt) {
      cur.lastReadAt = row.lastReadAt;
    }
    progMap.set(row.ebookId, cur);
  }

  const ranking = ebooks
    .map((eb) => {
      const manifest = getEbookManifest(eb.filePath);
      const daily = dailyMap.get(eb.id);
      const prog = progMap.get(eb.id);

      const uniqueReaders =
        period === "all"
          ? prog?.count ?? 0
          : daily?.dailyUnique ?? prog?.count ?? 0;
      const sessions = daily?.sessions ?? 0;
      const avgPercent =
        prog && prog.count > 0 ? Math.round(prog.sumPct / prog.count) : 0;
      const completionRate =
        prog && prog.count > 0
          ? Math.round((prog.completedCount / prog.count) * 100)
          : 0;

      return {
        id: eb.id,
        title: eb.title,
        isActive: eb.isActive,
        isStarter: eb.isStarter,
        coverUrl: manifest?.hasCover ? `/api/ebooks/${eb.id}/cover` : null,
        pageCount: manifest?.pageCount ?? 0,
        uniqueReaders,
        sessions,
        avgPercent,
        completionRate,
        lastReadAt: prog?.lastReadAt ? prog.lastReadAt.toISOString() : null,
      };
    })
    .sort((a, b) => {
      if (b.uniqueReaders !== a.uniqueReaders) {
        return b.uniqueReaders - a.uniqueReaders;
      }
      if (b.completionRate !== a.completionRate) {
        return b.completionRate - a.completionRate;
      }
      return b.sessions - a.sessions;
    });

  const topByReaders = ranking[0] && ranking[0].uniqueReaders > 0 ? ranking[0] : null;
  const topByCompletion =
    [...ranking]
      .filter((r) => r.uniqueReaders > 0)
      .sort((a, b) => b.completionRate - a.completionRate || b.avgPercent - a.avgPercent)[0] ??
    null;

  return NextResponse.json({
    ranking,
    highlights: {
      topByReaders,
      topByCompletion,
    },
  });
}
