import { NextResponse } from "next/server";
import fs from "node:fs";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { getEbookPagePath } from "@/lib/ebook-pages";
import { resolvePublicPreviewByToken } from "@/lib/ebook-preview-server";

export async function GET(
  request: Request,
  context: { params: Promise<{ token: string; page: string }> }
) {
  const rl = checkRateLimit(`preview-page:${getClientIp(request.headers)}`, 120, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Terlalu banyak permintaan." }, { status: 429 });
  }

  const { token, page } = await context.params;
  const pageNum = Number.parseInt(page, 10);
  if (!Number.isFinite(pageNum) || pageNum < 1 || pageNum > 15) {
    return NextResponse.json(
      { error: "Halaman di luar batas pratinjau terbatas." },
      { status: 403 }
    );
  }

  const resolved = await resolvePublicPreviewByToken(token);
  if (!resolved.ok) {
    return NextResponse.json({ error: resolved.message }, { status: 403 });
  }

  if (pageNum > resolved.ebook.previewMaxPages) {
    return NextResponse.json(
      {
        error: `Pratinjau terbatas hanya menampilkan ${resolved.ebook.previewMaxPages} halaman pertama.`,
      },
      { status: 403 }
    );
  }

  const pagePath = getEbookPagePath(resolved.ebook.filePath, pageNum);
  if (!pagePath) {
    return NextResponse.json({ error: "Halaman tidak ditemukan." }, { status: 404 });
  }

  const bytes = fs.readFileSync(pagePath);
  return new NextResponse(bytes, {
    status: 200,
    headers: {
      "Content-Type": "image/webp",
      "Cache-Control": "private, max-age=300",
      "X-Robots-Tag": "noindex",
    },
  });
}
