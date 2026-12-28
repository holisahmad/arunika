import { NextResponse } from "next/server";
import fs from "node:fs";
import { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "@/lib/auth";
import { getEbookCoverPath } from "@/lib/ebook-pages";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: "Sesi Anda telah berakhir. Silakan login kembali." }, { status: 401 });
  }

  const { id } = await context.params;
  const isAdmin =
    session.role === UserRole.ADMIN_MEMBER ||
    session.role === UserRole.DEVELOPER;

  const ebook = await prisma.ebook.findUnique({
    where: { id },
    select: { id: true, filePath: true, isActive: true },
  });

  if (!ebook) {
    return NextResponse.json({ error: "eBook tidak ditemukan." }, { status: 404 });
  }
  if (!isAdmin && !ebook.isActive) {
    return NextResponse.json({ error: "eBook tidak aktif." }, { status: 403 });
  }

  const coverPath = getEbookCoverPath(ebook.filePath);
  if (!coverPath) {
    return NextResponse.json({ error: "Cover belum tersedia." }, { status: 404 });
  }

  const stat = fs.statSync(coverPath);
  const etag = `"cover-${id}-${Math.floor(stat.mtimeMs)}"`;
  if (request.headers.get("if-none-match") === etag) {
    return new NextResponse(null, { status: 304 });
  }

  const bytes = fs.readFileSync(coverPath);
  return new NextResponse(bytes, {
    status: 200,
    headers: {
      "Content-Type": "image/webp",
      "Cache-Control": "private, max-age=86400, immutable",
      ETag: etag,
      "X-Content-Type-Options": "nosniff",
    },
  });
}
