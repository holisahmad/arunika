import { NextResponse } from "next/server";
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getServerSession, requireRole } from "@/lib/auth";
import { recordAuditLog } from "@/lib/audit";
import { allocateEbooksForPhase } from "@/lib/matrix-engine";
import { MATRIX_CONSTANTS } from "@/lib/matrix-math";
import {
  getEbookDir,
  getEbookManifest,
  getEbookProcessStatus,
  getEbookSlug,
} from "@/lib/ebook-pages";
import { triggerBackgroundEbookConvert } from "@/lib/ebook-generator";
import { getUserEbookAccessContext } from "@/lib/ebook-starter";
import { computePreviewMaxPages, getRemainingPreviewDays } from "@/lib/ebook-preview";

const EBOOK_DIR = path.resolve("storage/ebooks");
const MAX_PDF_BYTES = 25 * 1024 * 1024;
const MAX_COVER_BYTES = 15 * 1024 * 1024;

export async function GET() {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: "Sesi Anda telah berakhir. Silakan login kembali." }, { status: 401 });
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

  const [viewer, readerCounts, userProgressRows, userPreviewRows] = await Promise.all([
    prisma.user.findUnique({
      where: { id: session.userId },
      select: { username: true, fullName: true, role: true, city: true },
    }),
    prisma.ebookReadProgress.groupBy({
      by: ["ebookId"],
      _count: { userId: true },
    }),
    prisma.ebookReadProgress.findMany({
      where: { userId: session.userId },
      select: {
        ebookId: true,
        maxPageReached: true,
        maxPercent: true,
        lastReadAt: true,
      },
    }),
    prisma.ebookPreviewLink.findMany({
      where: {
        userId: session.userId,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: "desc" },
      select: {
        ebookId: true,
        expiresAt: true,
        viewsCount: true,
        maxPageSeen: true,
        ctaClickCount: true,
        registrationsCount: true,
      },
    }),
  ]);

  const userPreviewMap = new Map<
    string,
    {
      expiresAt: string;
      remainingDays: number;
      viewsCount: number;
      maxPageSeen: number;
      ctaClickCount: number;
      registrationsCount: number;
    }
  >();
  for (const pl of userPreviewRows) {
    if (!userPreviewMap.has(pl.ebookId)) {
      userPreviewMap.set(pl.ebookId, {
        expiresAt: pl.expiresAt.toISOString(),
        remainingDays: getRemainingPreviewDays(pl.expiresAt),
        viewsCount: pl.viewsCount,
        maxPageSeen: pl.maxPageSeen,
        ctaClickCount: pl.ctaClickCount,
        registrationsCount: pl.registrationsCount,
      });
    }
  }

  const countMap = new Map(
    readerCounts.map((r) => [r.ebookId, r._count.userId])
  );
  const progressMap = new Map(
    userProgressRows.map((p) => [
      p.ebookId,
      {
        maxPageReached: p.maxPageReached,
        maxPercent: p.maxPercent,
        lastReadAt: p.lastReadAt.toISOString(),
      },
    ])
  );

  const isAdmin =
    session.role === UserRole.ADMIN_MEMBER ||
    session.role === UserRole.DEVELOPER;

  if (isAdmin) {
    const [ebooks, previewStats] = await Promise.all([
      prisma.ebook.findMany({
        orderBy: [{ isStarter: "desc" }, { createdAt: "desc" }],
        select: {
          id: true,
          title: true,
          synopsis: true,
          filePath: true,
          isActive: true,
          isStarter: true,
          isShareable: true,
          createdAt: true,
        },
      }),
      prisma.ebookPreviewLink.groupBy({
        by: ["ebookId"],
        _count: { _all: true },
        _sum: { viewsCount: true, ctaClickCount: true, registrationsCount: true },
      }),
    ]);
    const previewAdminMap = new Map(
      previewStats.map((p) => [
        p.ebookId,
        {
          linksCount: p._count._all,
          viewsCount: p._sum.viewsCount ?? 0,
          ctaClickCount: p._sum.ctaClickCount ?? 0,
          registrationsCount: p._sum.registrationsCount ?? 0,
        },
      ])
    );
    return NextResponse.json({
      ebooks: ebooks.map((e) => {
        const manifest = getEbookManifest(e.filePath);
        const proc = getEbookProcessStatus(e.filePath);
        const pageCount = manifest?.pageCount ?? 0;
        return {
          id: e.id,
          title: e.title,
          synopsis: e.synopsis,
          isActive: e.isActive,
          isStarter: e.isStarter,
          isShareable: e.isShareable,
          createdAt: e.createdAt,
          coverUrl: manifest?.hasCover ? `/api/ebooks/${e.id}/cover` : null,
          pageCount,
          previewMaxPages: computePreviewMaxPages(pageCount),
          processStatus: proc.status,
          processError: proc.error ?? null,
          uniqueReaders: countMap.get(e.id) ?? 0,
          shareSummary: previewAdminMap.get(e.id) ?? {
            linksCount: 0,
            viewsCount: 0,
            ctaClickCount: 0,
            registrationsCount: 0,
          },
          canRead: true,
        };
      }),
      viewer,
      isAdminView: true,
      accessContext: null,
    });
  }

  const accessContext = await getUserEbookAccessContext(session.userId);

  if (accessContext.isActiveMember) {
    const maxPhase = Math.min(3, accessContext.maxStage) as 1 | 2 | 3;
    const targetQuota = MATRIX_CONSTANTS.EBOOK_QUOTA_BY_PHASE[maxPhase];
    const currentCount = await prisma.userEbookAllocation.count({
      where: { userId: session.userId, ebook: { isActive: true } },
    });
    if (currentCount < targetQuota) {
      await prisma.$transaction((tx) =>
        allocateEbooksForPhase(session.userId, maxPhase, tx)
      );
    }

    const allocations = await prisma.userEbookAllocation.findMany({
      where: { userId: session.userId, ebook: { isActive: true } },
      include: {
        ebook: {
          select: {
            id: true,
            title: true,
            synopsis: true,
            coverWebpUrl: true,
            filePath: true,
            isStarter: true,
            isShareable: true,
          },
        },
      },
      orderBy: [{ ebook: { isStarter: "desc" } }, { grantedAt: "asc" }],
    });

    return NextResponse.json({
      ebooks: allocations
        .map((a) => {
          const manifest = getEbookManifest(a.ebook.filePath);
          const pageCount = manifest?.pageCount ?? 0;
          if (pageCount < 1) return null;
          const prog = progressMap.get(a.ebook.id);
          return {
            id: a.ebook.id,
            title: a.ebook.title,
            synopsis: a.ebook.synopsis,
            coverWebpUrl: a.ebook.coverWebpUrl,
            coverUrl: manifest?.hasCover
              ? `/api/ebooks/${a.ebook.id}/cover`
              : null,
            pageCount,
            previewMaxPages: computePreviewMaxPages(pageCount),
            grantedPhase: a.grantedPhase,
            isStarter: a.ebook.isStarter,
            isShareable: a.ebook.isShareable,
            canRead: true,
            activePreviewLink: userPreviewMap.get(a.ebook.id) ?? null,
            uniqueReaders: countMap.get(a.ebook.id) ?? 0,
            lastPageReached: prog?.maxPageReached ?? 0,
            maxPercent: prog?.maxPercent ?? 0,
            lastReadAt: prog?.lastReadAt ?? null,
          };
        })
        .filter(Boolean),
      viewer,
      isAdminView: false,
      accessContext,
    });
  }

  // Akun non-aktif: tampilkan cover & sinopsis semua eBook aktif,
  // namun hanya maksimal 2 eBook Starter yang dapat dibaca (30 hari sejak akun dibuat).
  const activeBooks = await prisma.ebook.findMany({
    where: { isActive: true },
    orderBy: [{ isStarter: "desc" }, { createdAt: "asc" }],
    select: {
      id: true,
      title: true,
      synopsis: true,
      coverWebpUrl: true,
      filePath: true,
      isStarter: true,
      isShareable: true,
    },
  });

  return NextResponse.json({
    ebooks: activeBooks.map((b) => {
      const manifest = getEbookManifest(b.filePath);
      const pageCount = manifest?.pageCount ?? 0;
      const canRead =
        b.isStarter && accessContext.isStarterActive && pageCount > 0;
      const prog = progressMap.get(b.id);
      return {
        id: b.id,
        title: b.title,
        synopsis: b.synopsis,
        coverWebpUrl: b.coverWebpUrl,
        coverUrl: manifest?.hasCover ? `/api/ebooks/${b.id}/cover` : null,
        pageCount,
        previewMaxPages: computePreviewMaxPages(pageCount),
        isStarter: b.isStarter,
        isShareable: b.isShareable,
        canRead,
        activePreviewLink: canRead ? userPreviewMap.get(b.id) ?? null : null,
        lockedReason: b.isStarter
          ? accessContext.isStarterExpired
            ? "Masa akses starter 30 hari telah berakhir. Aktivasi Tahap 1 untuk melanjutkan."
            : pageCount < 1
            ? "eBook sedang disiapkan admin."
            : null
          : "Terbuka setelah aktivasi Tahap 1.",
        uniqueReaders: countMap.get(b.id) ?? 0,
        lastPageReached: prog?.maxPageReached ?? 0,
        maxPercent: prog?.maxPercent ?? 0,
        lastReadAt: prog?.lastReadAt ?? null,
      };
    }),
    viewer,
    isAdminView: false,
    accessContext,
  });
}

export async function POST(request: Request) {
  const auth = await requireRole([UserRole.ADMIN_MEMBER, UserRole.DEVELOPER]);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  let pdfDest: string | null = null;
  let outDir: string | null = null;

  try {
    const formData = await request.formData();
    const title = String(formData.get("title") || "").trim();
    const synopsis = String(formData.get("synopsis") || "").trim();
    const pdfFile = formData.get("pdf") as File | null;
    const coverFile = formData.get("cover") as File | null;

    if (!title || title.length > 160) {
      return NextResponse.json(
        { error: "Judul wajib diisi (maksimal 160 karakter)." },
        { status: 400 }
      );
    }
    if (!synopsis || synopsis.length > 1000) {
      return NextResponse.json(
        { error: "Sinopsis wajib diisi (maksimal 1000 karakter)." },
        { status: 400 }
      );
    }
    if (!pdfFile || !coverFile) {
      return NextResponse.json(
        { error: "File PDF dan gambar cover wajib diunggah." },
        { status: 400 }
      );
    }

    const dup = await prisma.ebook.findFirst({
      where: { title: { equals: title, mode: "insensitive" } },
      select: { id: true },
    });
    if (dup) {
      return NextResponse.json(
        { error: "Judul eBook sudah terdaftar di katalog." },
        { status: 409 }
      );
    }

    if (pdfFile.size <= 0 || pdfFile.size > MAX_PDF_BYTES) {
      return NextResponse.json(
        { error: "Ukuran file PDF maksimal 25 MB." },
        { status: 400 }
      );
    }
    if (coverFile.size <= 0 || coverFile.size > MAX_COVER_BYTES) {
      return NextResponse.json(
        { error: "Ukuran gambar cover maksimal 15 MB." },
        { status: 400 }
      );
    }

    const pdfBuf = Buffer.from(await pdfFile.arrayBuffer());
    if (pdfBuf.subarray(0, 5).toString("ascii") !== "%PDF-") {
      return NextResponse.json(
        { error: "File yang diunggah bukan dokumen PDF yang valid." },
        { status: 400 }
      );
    }

    const coverBuf = Buffer.from(await coverFile.arrayBuffer());
    let coverExt = "png";
    try {
      const meta = await sharp(coverBuf).metadata();
      if (!meta.format || !["png", "jpeg", "webp"].includes(meta.format)) {
        return NextResponse.json(
          { error: "Cover wajib berupa gambar PNG, JPG, atau WebP." },
          { status: 400 }
        );
      }
      if (
        !meta.width ||
        !meta.height ||
        meta.width < 100 ||
        meta.height < 100 ||
        meta.width > 12000 ||
        meta.height > 12000
      ) {
        return NextResponse.json(
          { error: "Dimensi gambar cover harus antara 100px sampai 12000px." },
          { status: 400 }
        );
      }
      coverExt = meta.format === "jpeg" ? "jpg" : meta.format;
    } catch {
      return NextResponse.json(
        { error: "File cover tidak dapat dibaca sebagai gambar valid." },
        { status: 400 }
      );
    }

    const rawBase = path.basename(pdfFile.name || "ebook.pdf");
    const safeSlug = getEbookSlug(rawBase) || "ebook";
    const uniqueStem = `${safeSlug}-${Date.now()}-${Math.floor(
      100 + Math.random() * 900
    )}`;
    const pdfFileName = `${uniqueStem}.pdf`;

    fs.mkdirSync(EBOOK_DIR, { recursive: true });
    pdfDest = path.join(EBOOK_DIR, pdfFileName);
    fs.writeFileSync(pdfDest, pdfBuf);

    outDir = getEbookDir(pdfFileName);
    fs.mkdirSync(outDir, { recursive: true });
    fs.writeFileSync(path.join(outDir, `source-cover.${coverExt}`), coverBuf);

    const ebook = await prisma.ebook.create({
      data: {
        title,
        synopsis,
        filePath: pdfFileName,
        coverWebpUrl: "/images/ebook-cover-default.webp",
        isActive: false,
      },
      select: {
        id: true,
        title: true,
        synopsis: true,
        isActive: true,
        isStarter: true,
        createdAt: true,
      },
    });

    await recordAuditLog({
      actorId: auth.session.userId,
      action: "UPLOAD_EBOOK",
      metadata: { ebookId: ebook.id, title: ebook.title },
    });

    triggerBackgroundEbookConvert(ebook.id, pdfFileName);

    return NextResponse.json({
      ok: true,
      ebook: {
        ...ebook,
        coverUrl: null,
        pageCount: 0,
        processStatus: "PROCESSING",
        processError: null,
      },
    });
  } catch (err) {
    if (pdfDest && fs.existsSync(pdfDest)) {
      try {
        fs.unlinkSync(pdfDest);
      } catch {
        // ignore
      }
    }
    if (outDir && fs.existsSync(/*turbopackIgnore: true*/ outDir)) {
      try {
        fs.rmSync(outDir, { recursive: true, force: true });
      } catch {
        // ignore
      }
    }
    console.error("Ebook upload error:", err);
    return NextResponse.json(
      { error: "Gagal mengunggah eBook." },
      { status: 500 }
    );
  }
}
