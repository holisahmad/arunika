import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { resolvePublicPreviewByToken } from "@/lib/ebook-preview-server";

const analyticsSchema = z.object({
  action: z.enum(["view", "page", "cta"]),
  page: z.number().int().min(1).max(15).optional(),
});

export async function GET(
  request: Request,
  context: { params: Promise<{ token: string }> }
) {
  const ip = getClientIp(request.headers);
  const rl = checkRateLimit(`preview-meta:${ip}`, 60, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Terlalu banyak permintaan. Coba lagi sebentar." },
      { status: 429 }
    );
  }

  const { token } = await context.params;
  const resolved = await resolvePublicPreviewByToken(token);
  if (!resolved.ok) {
    const status = resolved.reason === "NOT_FOUND" ? 404 : 410;
    return NextResponse.json(
      { error: resolved.message, reason: resolved.reason },
      { status }
    );
  }

  return NextResponse.json({
    title: resolved.ebook.title,
    synopsis: resolved.ebook.synopsis,
    previewMaxPages: resolved.ebook.previewMaxPages,
    totalPages: resolved.ebook.totalPages,
    coverUrl: resolved.ebook.hasCover ? `/api/preview/${token}/cover` : null,
    expiresAt: resolved.expiresAt.toISOString(),
    sharer: {
      fullName: resolved.sharer.fullName,
      username: resolved.sharer.username,
      referralCode: resolved.sharer.referralCode,
    },
  });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ token: string }> }
) {
  const ip = getClientIp(request.headers);
  const rl = checkRateLimit(`preview-track:${ip}`, 40, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ ok: true });
  }

  const { token } = await context.params;
  const resolved = await resolvePublicPreviewByToken(token);
  if (!resolved.ok) {
    return NextResponse.json({ ok: false }, { status: 410 });
  }

  const body = await request.json().catch(() => null);
  const parsed = analyticsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Payload tidak valid." }, { status: 400 });
  }

  if (parsed.data.action === "view") {
    await prisma.ebookPreviewLink.update({
      where: { id: resolved.linkId },
      data: {
        viewsCount: { increment: 1 },
        maxPageSeen: resolved.maxPageSeen < 1 ? 1 : undefined,
      },
    });
  } else if (parsed.data.action === "cta") {
    await prisma.ebookPreviewLink.update({
      where: { id: resolved.linkId },
      data: { ctaClickCount: { increment: 1 } },
    });
  } else if (parsed.data.action === "page" && parsed.data.page) {
    const clampedPage = Math.min(resolved.ebook.previewMaxPages, parsed.data.page);
    if (clampedPage > resolved.maxPageSeen) {
      await prisma.ebookPreviewLink.updateMany({
        where: {
          id: resolved.linkId,
          maxPageSeen: { lt: clampedPage },
        },
        data: { maxPageSeen: clampedPage },
      });
    }
  }

  return NextResponse.json({ ok: true });
}
