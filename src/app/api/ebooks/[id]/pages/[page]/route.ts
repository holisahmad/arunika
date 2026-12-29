import { NextResponse } from "next/server";
import fs from "node:fs";
import { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "@/lib/auth";
import { getEbookManifest, getEbookPagePath } from "@/lib/ebook-pages";
import { getUserEbookAccessContext } from "@/lib/ebook-starter";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string; page: string }> }
) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: "Sesi Anda telah berakhir. Silakan login kembali." }, { status: 401 });
  }

  const { id, page } = await context.params;
  const pageNum = Number.parseInt(page, 10);
  if (!Number.isFinite(pageNum) || pageNum < 1 || pageNum > 2000) {
    return NextResponse.json(
      { error: "Nomor halaman tidak valid." },
      { status: 400 }
    );
  }

  const ebook = await prisma.ebook.findUnique({
    where: { id },
    select: { id: true, filePath: true, isActive: true, isStarter: true },
  });
  if (!ebook) {
    return NextResponse.json({ error: "eBook tidak ditemukan." }, { status: 404 });
  }

  const isAdmin =
    session.role === UserRole.ADMIN_MEMBER ||
    session.role === UserRole.DEVELOPER;

  if (!isAdmin) {
    if (!ebook.isActive) {
      return NextResponse.json(
        { error: "eBook ini sedang tidak aktif." },
        { status: 403 }
      );
    }
    const accessCtx = await getUserEbookAccessContext(session.userId);
    if (accessCtx.isActiveMember) {
      const alloc = await prisma.userEbookAllocation.findUnique({
        where: { userId_ebookId: { userId: session.userId, ebookId: id } },
        select: { id: true },
      });
      if (!alloc) {
        return NextResponse.json(
          { error: "Anda tidak memiliki akses ke eBook ini." },
          { status: 403 }
        );
      }
    } else {
      if (!ebook.isStarter) {
        return NextResponse.json(
          { error: "eBook ini hanya tersedia setelah aktivasi Tahap 1." },
          { status: 403 }
        );
      }
      if (!accessCtx.isStarterActive) {
        return NextResponse.json(
          {
            error:
              "Masa akses eBook Starter 30 hari telah berakhir. Silakan aktivasi Tahap 1.",
          },
          { status: 403 }
        );
      }
    }
  }

  const manifest = getEbookManifest(ebook.filePath);
  if (!manifest || pageNum > manifest.pageCount) {
    return NextResponse.json(
      { error: "Halaman eBook di luar batas." },
      { status: 404 }
    );
  }

  const pagePath = getEbookPagePath(ebook.filePath, pageNum);
  if (!pagePath) {
    return NextResponse.json(
      { error: "Halaman eBook belum tersedia." },
      { status: 404 }
    );
  }

  const stat = await fs.promises.stat(pagePath);
  const etag = `"ebook-${id}-p${pageNum}-${Math.floor(stat.mtimeMs)}"`;
  if (request.headers.get("if-none-match") === etag) {
    return new NextResponse(null, { status: 304 });
  }

  const bytes = await fs.promises.readFile(pagePath);
  return new NextResponse(bytes, {
    status: 200,
    headers: {
      "Content-Type": "image/webp",
      "Cache-Control": "private, max-age=31536000, immutable",
      ETag: etag,
      "X-Content-Type-Options": "nosniff",
    },
  });
}
