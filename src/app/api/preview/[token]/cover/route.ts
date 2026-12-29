import { NextResponse } from "next/server";
import fs from "node:fs";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { getEbookCoverPath } from "@/lib/ebook-pages";
import { resolvePublicPreviewByToken } from "@/lib/ebook-preview-server";

export async function GET(
  request: Request,
  context: { params: Promise<{ token: string }> }
) {
  const rl = checkRateLimit(`preview-cover:${getClientIp(request.headers)}`, 80, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Terlalu banyak permintaan." }, { status: 429 });
  }

  const { token } = await context.params;
  const resolved = await resolvePublicPreviewByToken(token);
  if (!resolved.ok) {
    return NextResponse.json({ error: resolved.message }, { status: 403 });
  }

  const coverPath = getEbookCoverPath(resolved.ebook.filePath);
  if (!coverPath) {
    return NextResponse.json({ error: "Cover belum tersedia." }, { status: 404 });
  }

  const bytes = fs.readFileSync(coverPath);
  return new NextResponse(bytes, {
    status: 200,
    headers: {
      "Content-Type": "image/webp",
      "Cache-Control": "public, max-age=3600",
      "X-Robots-Tag": "noindex",
    },
  });
}
