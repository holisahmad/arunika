import React from "react";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { BRAND_CONFIG } from "@/config/brand";
import { LandingParallax } from "@/components/LandingParallax";
import {
  buildAbsoluteUrl,
  getLandingPublicData,
  getPublicBaseUrl,
} from "@/lib/landing-data";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const baseUrl = getPublicBaseUrl(await headers());
  const title = `${BRAND_CONFIG.name} — ${BRAND_CONFIG.tagline}`;
  const description = BRAND_CONFIG.shortDesc;
  const ogImage = buildAbsoluteUrl(baseUrl, "/images/og-arunika.png");

  return {
    ...(baseUrl ? { metadataBase: new URL(baseUrl) } : {}),
    alternates: { canonical: buildAbsoluteUrl(baseUrl, "/") },
    title,
    description,
    openGraph: {
      title,
      description,
      type: "website",
      locale: "id_ID",
      siteName: BRAND_CONFIG.name,
      images: [
        {
          url: ogImage,
          width: 1200,
          height: 630,
          alt: `${BRAND_CONFIG.name} — ${BRAND_CONFIG.tagline}`,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [ogImage],
    },
  };
}

export default async function HomePage() {
  const [hdrs, publicData] = await Promise.all([
    headers(),
    getLandingPublicData(),
  ]);
  const baseUrl = getPublicBaseUrl(hdrs);
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        name: BRAND_CONFIG.name,
        description: BRAND_CONFIG.shortDesc,
        ...(baseUrl ? { url: baseUrl } : {}),
      },
      {
        "@type": "WebSite",
        name: BRAND_CONFIG.name,
        inLanguage: "id-ID",
        ...(baseUrl ? { url: baseUrl } : {}),
      },
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <LandingParallax referrer={null} publicData={publicData} />
    </>
  );
}
