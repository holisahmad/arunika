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
  const ogImage = buildAbsoluteUrl(baseUrl, "/images/hero-parallax.webp");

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
  const publicData = await getLandingPublicData();
  return <LandingParallax referrer={null} publicData={publicData} />;
}
