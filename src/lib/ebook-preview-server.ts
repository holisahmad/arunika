import { prisma } from "./prisma";
import { getEbookManifest } from "./ebook-pages";
import {
  computePreviewMaxPages,
  hashPreviewToken,
  isPreviewLinkActive,
} from "./ebook-preview";

export type PreviewResolveResult =
  | {
      ok: true;
      linkId: string;
      expiresAt: Date;
      viewsCount: number;
      maxPageSeen: number;
      ctaClickCount: number;
      ebook: {
        id: string;
        title: string;
        synopsis: string;
        filePath: string;
        totalPages: number;
        previewMaxPages: number;
        hasCover: boolean;
      };
      sharer: {
        fullName: string;
        username: string;
        referralCode: string;
      };
    }
  | {
      ok: false;
      reason: "NOT_FOUND" | "REVOKED" | "EXPIRED" | "DISABLED" | "UNAVAILABLE";
      message: string;
    };

export async function resolvePublicPreviewByToken(
  rawToken: string
): Promise<PreviewResolveResult> {
  const clean = (rawToken || "").trim();
  if (!clean || clean.length < 16 || clean.length > 128) {
    return {
      ok: false,
      reason: "NOT_FOUND",
      message: "Tautan pratinjau tidak valid atau tidak ditemukan.",
    };
  }

  const tokenHash = hashPreviewToken(clean);
  const link = await prisma.ebookPreviewLink.findUnique({
    where: { tokenHash },
    select: {
      id: true,
      expiresAt: true,
      revokedAt: true,
      viewsCount: true,
      maxPageSeen: true,
      ctaClickCount: true,
      ebook: {
        select: {
          id: true,
          title: true,
          synopsis: true,
          filePath: true,
          isActive: true,
          isShareable: true,
        },
      },
      user: {
        select: {
          fullName: true,
          username: true,
          referralCode: true,
          isSuspended: true,
        },
      },
    },
  });

  if (!link) {
    return {
      ok: false,
      reason: "NOT_FOUND",
      message: "Tautan pratinjau tidak ditemukan.",
    };
  }

  if (link.revokedAt) {
    return {
      ok: false,
      reason: "REVOKED",
      message: "Tautan pratinjau ini telah dicabut oleh pembaginya.",
    };
  }

  if (!isPreviewLinkActive(link)) {
    return {
      ok: false,
      reason: "EXPIRED",
      message: "Masa berlaku tautan pratinjau 7 hari telah berakhir.",
    };
  }

  if (!link.ebook.isActive || !link.ebook.isShareable || link.user.isSuspended) {
    return {
      ok: false,
      reason: "DISABLED",
      message: "Pratinjau eBook ini sedang dinonaktifkan.",
    };
  }

  const manifest = getEbookManifest(link.ebook.filePath);
  const totalPages = manifest?.pageCount ?? 0;
  const previewMaxPages = computePreviewMaxPages(totalPages);
  if (totalPages < 1 || previewMaxPages < 1) {
    return {
      ok: false,
      reason: "UNAVAILABLE",
      message: "Halaman pratinjau eBook belum tersedia.",
    };
  }

  return {
    ok: true,
    linkId: link.id,
    expiresAt: link.expiresAt,
    viewsCount: link.viewsCount,
    maxPageSeen: link.maxPageSeen,
    ctaClickCount: link.ctaClickCount,
    ebook: {
      id: link.ebook.id,
      title: link.ebook.title,
      synopsis: link.ebook.synopsis,
      filePath: link.ebook.filePath,
      totalPages,
      previewMaxPages,
      hasCover: Boolean(manifest?.hasCover),
    },
    sharer: {
      fullName: link.user.fullName,
      username: link.user.username,
      referralCode: link.user.referralCode,
    },
  };
}
