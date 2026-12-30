import React from "react";
import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import { ArunikaLogo } from "@/components/ui/ArunikaLogo";
import { Card } from "@/components/ui/Card";
import { PreviewReaderClient } from "@/components/PreviewReaderClient";
import { BRAND_CONFIG } from "@/config/brand";
import { resolvePublicPreviewByToken } from "@/lib/ebook-preview-server";
import { buildAbsoluteUrl, getPublicBaseUrl } from "@/lib/landing-data";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ token: string }>;
}): Promise<Metadata> {
  const { token } = await params;
  const resolved = await resolvePublicPreviewByToken(token);
  if (!resolved.ok) {
    return {
      title: `Pratinjau eBook Tidak Tersedia · ${BRAND_CONFIG.name}`,
      robots: { index: false, follow: false },
    };
  }

  const baseUrl = getPublicBaseUrl(await headers());
  const title = `Pratinjau: ${resolved.ebook.title} · ${BRAND_CONFIG.name}`;
  const description = `Dibagikan oleh ${resolved.sharer.fullName}. ${resolved.ebook.synopsis}`;
  const images = resolved.ebook.hasCover
    ? [buildAbsoluteUrl(baseUrl, `/api/preview/${token}/cover`)]
    : undefined;

  return {
    ...(baseUrl ? { metadataBase: new URL(baseUrl) } : {}),
    title,
    description,
    robots: { index: false, follow: false },
    openGraph: {
      title,
      description,
      images,
      type: "article",
    },
    twitter: {
      card: images ? "summary_large_image" : "summary",
      title,
      description,
      images,
    },
  };
}

export default async function PublicEbookPreviewPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const resolved = await resolvePublicPreviewByToken(token);

  if (!resolved.ok) {
    return (
      <div className="min-h-[100dvh] bg-[#FAFAFA] flex flex-col items-center justify-center p-4">
        <div className="mb-6">
          <ArunikaLogo size="md" />
        </div>
        <Card padding="lg" className="max-w-md w-full text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-red-50 text-[#DC2626] flex items-center justify-center mx-auto">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <div className="space-y-1.5">
            <h1 className="font-heading text-lg font-bold text-zinc-900">
              Pratinjau Tidak Tersedia
            </h1>
            <p className="text-xs text-zinc-600 leading-relaxed">
              {resolved.message}
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-2 pt-1 justify-center">
            <Link
              href="/register"
              className="inline-flex items-center justify-center min-h-[44px] px-4 py-2.5 rounded-xl bg-[#DC2626] hover:bg-[#991B1B] text-white text-xs font-semibold transition"
            >
              Daftar Gratis {BRAND_CONFIG.name}
            </Link>
            <Link
              href="/"
              className="inline-flex items-center justify-center min-h-[44px] px-4 py-2.5 rounded-xl border border-[#E5E7EB] bg-white hover:bg-zinc-50 text-zinc-800 text-xs font-semibold transition"
            >
              Kembali ke Beranda
            </Link>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <PreviewReaderClient
      token={token}
      title={resolved.ebook.title}
      synopsis={resolved.ebook.synopsis}
      previewMaxPages={resolved.ebook.previewMaxPages}
      totalPages={resolved.ebook.totalPages}
      coverUrl={resolved.ebook.hasCover ? `/api/preview/${token}/cover` : null}
      expiresAt={resolved.expiresAt.toISOString()}
      sharer={resolved.sharer}
    />
  );
}
