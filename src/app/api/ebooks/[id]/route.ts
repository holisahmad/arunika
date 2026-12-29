import { NextResponse } from "next/server";
import { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getServerSession, requireRole } from "@/lib/auth";
import { recordAuditLog } from "@/lib/audit";
import { getEbookManifest } from "@/lib/ebook-pages";
import { triggerBackgroundEbookConvert } from "@/lib/ebook-generator";
import { getUserEbookAccessContext, STARTER_MAX_COUNT } from "@/lib/ebook-starter";

/**
 * Endpoint ringan untuk mengambil detail 1 eBook bagi halaman baca (/ebooks/[id]/read)
 * tanpa perlu memuat seluruh katalog eBook dan dashboard.
 */
export async function GET(
  _request: Request,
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

  const [ebook, user, progress] = await Promise.all([
    prisma.ebook.findUnique({
      where: { id },
      select: {
        id: true,
        title: true,
        synopsis: true,
        filePath: true,
        isActive: true,
        isStarter: true,
      },
    }),
    prisma.user.findUnique({
      where: { id: session.userId },
      select: { username: true },
    }),
    prisma.ebookReadProgress.findUnique({
      where: { userId_ebookId: { userId: session.userId, ebookId: id } },
      select: { maxPageReached: true, maxPercent: true },
    }),
  ]);

  if (!ebook) {
    return NextResponse.json(
      { error: "eBook tidak ditemukan." },
      { status: 404 }
    );
  }

  const manifest = getEbookManifest(ebook.filePath);
  const pageCount = manifest?.pageCount ?? 0;

  if (isAdmin) {
    return NextResponse.json({
      ebook: {
        id: ebook.id,
        title: ebook.title,
        synopsis: ebook.synopsis,
        pageCount,
        isStarter: ebook.isStarter,
        canRead: true,
        lockedReason: null,
        lastPageReached: progress?.maxPageReached ?? 1,
      },
      username: user?.username || "admin",
      isAdminView: true,
      accessContext: null,
    });
  }

  const accessContext = await getUserEbookAccessContext(session.userId);
  let canRead = false;
  let lockedReason: string | null = null;
  let grantedPhase: number | undefined;

  if (accessContext.isActiveMember) {
    if (!ebook.isActive || pageCount < 1) {
      lockedReason = "eBook ini sedang tidak aktif atau masih diproses.";
    } else {
      const alloc = await prisma.userEbookAllocation.findUnique({
        where: { userId_ebookId: { userId: session.userId, ebookId: id } },
        select: { grantedPhase: true },
      });
      if (alloc) {
        canRead = true;
        grantedPhase = alloc.grantedPhase;
      } else {
        lockedReason = "eBook ini belum termasuk dalam alokasi fase akun Anda.";
      }
    }
  } else {
    if (!ebook.isActive || !ebook.isStarter) {
      lockedReason = "Terbuka setelah aktivasi Tahap 1.";
    } else if (pageCount < 1) {
      lockedReason = "eBook sedang disiapkan admin.";
    } else if (!accessContext.isStarterActive) {
      lockedReason =
        "Masa akses starter 30 hari telah berakhir. Aktivasi Tahap 1 untuk melanjutkan.";
    } else {
      canRead = true;
    }
  }

  return NextResponse.json({
    ebook: {
      id: ebook.id,
      title: ebook.title,
      synopsis: ebook.synopsis,
      pageCount,
      grantedPhase,
      isStarter: ebook.isStarter,
      canRead,
      lockedReason,
      lastPageReached: progress?.maxPageReached ?? 1,
    },
    username: user?.username || "member",
    isAdminView: false,
    accessContext,
  });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole([UserRole.ADMIN_MEMBER, UserRole.DEVELOPER]);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { id } = await context.params;
  const ebook = await prisma.ebook.findUnique({ where: { id } });
  if (!ebook) {
    return NextResponse.json(
      { error: "eBook tidak ditemukan." },
      { status: 404 }
    );
  }

  const body = await request.json().catch(() => ({}));
  const action = String(body.action || "");

  if (action === "TOGGLE_ACTIVE") {
    const nextActive = !ebook.isActive;
    if (nextActive) {
      const manifest = getEbookManifest(ebook.filePath);
      if (!manifest || manifest.pageCount < 1) {
        return NextResponse.json(
          {
            error:
              "eBook belum selesai dikonversi ke WebP sehingga belum dapat diaktifkan.",
          },
          { status: 400 }
        );
      }
    }
    const updated = await prisma.ebook.update({
      where: { id },
      data: {
        isActive: nextActive,
        ...(nextActive ? {} : { isStarter: false }),
      },
      select: {
        id: true,
        title: true,
        synopsis: true,
        isActive: true,
        isStarter: true,
      },
    });
    await recordAuditLog({
      actorId: auth.session.userId,
      action: nextActive ? "ACTIVATE_EBOOK" : "DEACTIVATE_EBOOK",
      metadata: { ebookId: id, title: updated.title },
    });
    return NextResponse.json({ ok: true, ebook: updated });
  }

  if (action === "TOGGLE_STARTER") {
    const nextStarter = !ebook.isStarter;
    try {
      const updated = await prisma.$transaction(async (tx) => {
        // Lock tabel Ebook ringan untuk mencegah race melebihi batas maksimal 2 starter
        await tx.$queryRaw`SELECT id FROM "Ebook" WHERE id = ${id} FOR UPDATE`;
        const current = await tx.ebook.findUniqueOrThrow({ where: { id } });
        if (nextStarter) {
          if (!current.isActive) {
            throw new Error(
              "Aktifkan eBook terlebih dahulu sebelum menjadikannya Starter."
            );
          }
          const starterCount = await tx.ebook.count({
            where: { isStarter: true, isActive: true },
          });
          if (starterCount >= STARTER_MAX_COUNT) {
            throw new Error(
              `Maksimal ${STARTER_MAX_COUNT} eBook Starter yang dapat aktif bersamaan. Nonaktifkan salah satu terlebih dahulu.`
            );
          }
        }
        return tx.ebook.update({
          where: { id },
          data: { isStarter: nextStarter },
          select: {
            id: true,
            title: true,
            synopsis: true,
            isActive: true,
            isStarter: true,
          },
        });
      });

      await recordAuditLog({
        actorId: auth.session.userId,
        action: nextStarter ? "SET_EBOOK_STARTER" : "UNSET_EBOOK_STARTER",
        metadata: { ebookId: id, title: updated.title },
      });
      return NextResponse.json({ ok: true, ebook: updated });
    } catch (err) {
      return NextResponse.json(
        {
          error:
            err instanceof Error
              ? err.message
              : "Gagal mengubah status starter.",
        },
        { status: 400 }
      );
    }
  }

  if (action === "TOGGLE_SHAREABLE") {
    const nextShareable = !ebook.isShareable;
    if (nextShareable) {
      const manifest = getEbookManifest(ebook.filePath);
      if (!ebook.isActive || !manifest || manifest.pageCount < 1) {
        return NextResponse.json(
          {
            error:
              "eBook harus aktif dan selesai dikonversi ke WebP sebelum diizinkan dibagikan.",
          },
          { status: 400 }
        );
      }
    }
    const updated = await prisma.ebook.update({
      where: { id },
      data: { isShareable: nextShareable },
      select: {
        id: true,
        title: true,
        isActive: true,
        isStarter: true,
        isShareable: true,
      },
    });
    await recordAuditLog({
      actorId: auth.session.userId,
      action: nextShareable ? "ALLOW_EBOOK_SHARE" : "REVOKE_EBOOK_SHARE",
      metadata: { ebookId: id, title: updated.title },
    });
    return NextResponse.json({ ok: true, ebook: updated });
  }

  if (action === "RETRY_CONVERT") {
    await recordAuditLog({
      actorId: auth.session.userId,
      action: "RETRY_CONVERT_EBOOK",
      metadata: { ebookId: id, title: ebook.title },
    });
    triggerBackgroundEbookConvert(ebook.id, ebook.filePath);
    return NextResponse.json({ ok: true, status: "PROCESSING" });
  }

  return NextResponse.json({ error: "Aksi tidak dikenali." }, { status: 400 });
}
