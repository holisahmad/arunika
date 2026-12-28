import React from "react";
import type { Metadata } from "next";
import { BRAND_CONFIG } from "@/config/brand";
import { LandingParallax } from "@/components/LandingParallax";
import { getLandingPublicData, getPublicBaseUrl } from "@/lib/landing-data";

export const dynamic = "force-dynamic";

export function generateMetadata(): Metadata {
  const baseUrl = getPublicBaseUrl();
  const title = `${BRAND_CONFIG.name} — ${BRAND_CONFIG.tagline}`;
  const description = BRAND_CONFIG.shortDesc;

  return {
    ...(baseUrl ? { metadataBase: new URL(baseUrl) } : {}),
    alternates: { canonical: "/" },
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
          url: "/images/hero-parallax.webp",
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
      images: ["/images/hero-parallax.webp"],
    },
  };
}

export default async function HomePage() {
  const publicData = await getLandingPublicData();
  return <LandingParallax referrer={null} publicData={publicData} />;
}
