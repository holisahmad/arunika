import { NextResponse } from "next/server";
import fs from "node:fs";
import { prisma } from "@/lib/prisma";
import { getEbookCoverPath } from "@/lib/ebook-pages";

/**
 * Endpoint publik aman khusus thumbnail cover eBook Starter (isStarter=true & isActive=true).
 * Tidak pernah mengekspos file PDF, halaman eBook, atau eBook non-starter.
 */
export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const ebook = await prisma.ebook.findFirst({
    where: { id, isStarter: true, isActive: true },
    select: { id: true, filePath: true },
  });

  if (!ebook) {
    return NextResponse.json({ error: "Cover starter tidak tersedia." }, { status: 404 });
  }

  const coverPath = getEbookCoverPath(ebook.filePath);
  if (!coverPath) {
    return NextResponse.json({ error: "Cover belum tersedia." }, { status: 404 });
  }

  const stat = fs.statSync(coverPath);
  const etag = `"starter-cover-${id}-${Math.floor(stat.mtimeMs)}"`;
  if (request.headers.get("if-none-match") === etag) {
    return new NextResponse(null, { status: 304 });
  }

  const bytes = fs.readFileSync(coverPath);
  return new NextResponse(bytes, {
    status: 200,
    headers: {
      "Content-Type": "image/webp",
      "Cache-Control": "public, max-age=3600, stale-while-revalidate=86400",
      ETag: etag,
      "X-Content-Type-Options": "nosniff",
    },
  });
}
