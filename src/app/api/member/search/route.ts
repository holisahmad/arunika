import { NextResponse } from "next/server";
import { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "@/lib/auth";
import { getUserEbookAccessContext } from "@/lib/ebook-starter";

export async function GET(request: Request) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: "Sesi Anda telah berakhir. Silakan login kembali." }, { status: 401 });
  }

  const url = new URL(request.url);
  const q = (url.searchParams.get("q") || "").trim();
  if (q.length < 2) {
    return NextResponse.json({ ebooks: [], members: [] });
  }

  const isAdmin =
    session.role === UserRole.ADMIN_MEMBER ||
    session.role === UserRole.DEVELOPER;

  if (!isAdmin) {
    return NextResponse.json(
      { error: "Gunakan Pusat Bantuan (/help) untuk pencarian informasi sistem." },
      { status: 403 }
    );
  }

  const accessCtx = isAdmin
    ? null
    : await getUserEbookAccessContext(session.userId);

  let ebooks: Array<{ id: string; title: string; subtitle: string; href: string }> = [];

  if (isAdmin) {
    const rows = await prisma.ebook.findMany({
      where: {
        OR: [
          { title: { contains: q, mode: "insensitive" } },
          { synopsis: { contains: q, mode: "insensitive" } },
        ],
      },
      take: 5,
      select: { id: true, title: true, isActive: true },
    });
    ebooks = rows.map((b) => ({
      id: b.id,
      title: b.title,
      subtitle: b.isActive ? "eBook Aktif" : "eBook Nonaktif",
      href: `/ebooks/${b.id}/read`,
    }));
  } else if (accessCtx?.isActiveMember) {
    const allocs = await prisma.userEbookAllocation.findMany({
      where: {
        userId: session.userId,
        ebook: {
          OR: [
            { title: { contains: q, mode: "insensitive" } },
            { synopsis: { contains: q, mode: "insensitive" } },
          ],
        },
      },
      take: 5,
      select: {
        grantedPhase: true,
        ebook: { select: { id: true, title: true } },
      },
    });
    ebooks = allocs.map((a) => ({
      id: a.ebook.id,
      title: a.ebook.title,
      subtitle: `eBook Fase ${a.grantedPhase}`,
      href: `/ebooks/${a.ebook.id}/read`,
    }));
  } else {
    const rows = await prisma.ebook.findMany({
      where: {
        isActive: true,
        OR: [
          { title: { contains: q, mode: "insensitive" } },
          { synopsis: { contains: q, mode: "insensitive" } },
        ],
      },
      take: 5,
      select: { id: true, title: true, isStarter: true },
    });
    ebooks = rows.map((b) => ({
      id: b.id,
      title: b.title,
      subtitle:
        b.isStarter && accessCtx?.isStarterActive
          ? "eBook Starter (Bisa Dibaca)"
          : "Terbuka setelah aktivasi",
      href:
        b.isStarter && accessCtx?.isStarterActive
          ? `/ebooks/${b.id}/read`
          : "/ebooks",
    }));
  }

  let members: Array<{ id: string; title: string; subtitle: string; href: string }> = [];
  if (isAdmin) {
    const mRows = await prisma.user.findMany({
      where: {
        OR: [
          { username: { contains: q, mode: "insensitive" } },
          { fullName: { contains: q, mode: "insensitive" } },
          { city: { contains: q, mode: "insensitive" } },
        ],
      },
      take: 5,
      select: { id: true, username: true, fullName: true, city: true },
    });
    members = mRows.map((m) => ({
      id: m.id,
      title: m.fullName,
      subtitle: `@${m.username} · ${m.city}`,
      href: "/corporate",
    }));
  }

  return NextResponse.json({ ebooks, members });
}
