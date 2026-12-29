import { NextResponse } from "next/server";
import { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "@/lib/auth";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { getEbookManifest } from "@/lib/ebook-pages";
import { getUserEbookAccessContext } from "@/lib/ebook-starter";
import {
  computePreviewExpiryDate,
  computePreviewMaxPages,
  generatePreviewToken,
  hashPreviewToken,
  userCanShareEbook,
} from "@/lib/ebook-preview";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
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

  const rl = checkRateLimit(
    `preview-create:${session.userId}:${getClientIp(request.headers)}`,
    20,
    10 * 60_000
  );
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Terlalu sering membuat tautan pratinjau. Tunggu beberapa menit." },
      { status: 429 }
    );
  }

  const { id } = await context.params;
  const isAdmin =
    session.role === UserRole.ADMIN_MEMBER ||
    session.role === UserRole.DEVELOPER;

  const [ebook, accessCtx, alloc] = await Promise.all([
    prisma.ebook.findUnique({
      where: { id },
      select: {
        id: true,
        title: true,
        filePath: true,
        isActive: true,
        isStarter: true,
        isShareable: true,
      },
    }),
    isAdmin ? null : getUserEbookAccessContext(session.userId),
    isAdmin
      ? null
      : prisma.userEbookAllocation.findUnique({
          where: { userId_ebookId: { userId: session.userId, ebookId: id } },
          select: { id: true },
        }),
  ]);

  if (!ebook) {
    return NextResponse.json({ error: "eBook tidak ditemukan." }, { status: 404 });
  }

  const manifest = getEbookManifest(ebook.filePath);
  const pageCount = manifest?.pageCount ?? 0;

  const permission = userCanShareEbook({
    isAdmin,
    ebookIsActive: ebook.isActive,
    ebookIsShareable: ebook.isShareable,
    isActiveMember: Boolean(accessCtx?.isActiveMember),
    hasAllocation: Boolean(alloc),
    isStarter: ebook.isStarter,
    isStarterActive: Boolean(accessCtx?.isStarterActive),
    pageCount,
  });

  if (!permission.allowed) {
    return NextResponse.json(
      { error: permission.reason || "Anda tidak berhak membagikan eBook ini." },
      { status: 403 }
    );
  }

  const rawToken = generatePreviewToken();
  const tokenHash = hashPreviewToken(rawToken);
  const now = new Date();
  const expiresAt = computePreviewExpiryDate(now);
  const previewMaxPages = computePreviewMaxPages(pageCount);

  const created = await prisma.$transaction(async (tx) => {
    // Cabut tautan aktif sebelumnya untuk eBook yang sama agar tidak menumpuk
    await tx.ebookPreviewLink.updateMany({
      where: {
        userId: session.userId,
        ebookId: id,
        revokedAt: null,
      },
      data: { revokedAt: now },
    });

    return tx.ebookPreviewLink.create({
      data: {
        tokenHash,
        ebookId: id,
        userId: session.userId,
        expiresAt,
      },
      select: {
        id: true,
        expiresAt: true,
        viewsCount: true,
        maxPageSeen: true,
        ctaClickCount: true,
      },
    });
  });

  return NextResponse.json({
    ok: true,
    token: rawToken,
    previewPath: `/preview/${rawToken}`,
    previewMaxPages,
    link: created,
  });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json(
      { error: "Sesi Anda telah berakhir. Silakan login kembali." },
      { status: 401 }
    );
  }

  const { id } = await context.params;
  const now = new Date();
  await prisma.ebookPreviewLink.updateMany({
    where: {
      userId: session.userId,
      ebookId: id,
      revokedAt: null,
    },
    data: { revokedAt: now },
  });

  return NextResponse.json({ ok: true });
}
