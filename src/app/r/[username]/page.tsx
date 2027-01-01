import { cache } from "react";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { BRAND_CONFIG } from "@/config/brand";
import { hasFinalReferralUsername } from "@/lib/auth-helpers";
import { LandingParallax } from "@/components/LandingParallax";
import { RefCookieSetter } from "@/components/RefCookieSetter";
import {
  buildAbsoluteUrl,
  getLandingPublicData,
  getPublicBaseUrl,
} from "@/lib/landing-data";

const getReferrerByUsername = cache(async (username: string) => {
  return prisma.user.findUnique({
    where: { username: username.toLowerCase() },
    select: {
      username: true,
      fullName: true,
      waNumber: true,
      referralCode: true,
      isSuspended: true,
      accountType: true,
      manualLoginId: true,
      passwordHash: true,
      googleId: true,
    },
  });
});

export async function generateMetadata({
  params,
}: {
  params: Promise<{ username: string }>;
}): Promise<Metadata> {
  const { username } = await params;
  const user = await getReferrerByUsername(username);

  if (
    !user ||
    user.isSuspended ||
    user.accountType === "PROMO" ||
    !hasFinalReferralUsername(user)
  ) {
    return {
      title: `Undangan Tidak Ditemukan — ${BRAND_CONFIG.name}`,
    };
  }

  const baseUrl = getPublicBaseUrl(await headers());
  const title = `Undangan ${user.fullName} (@${user.username}) — ${BRAND_CONFIG.name}`;
  const description = `Diajak oleh ${user.fullName} (@${user.username}) bergabung di ${BRAND_CONFIG.name}: antrean FIFO 5 mitra, 3 tahap transparan, dan perpustakaan eBook komunitas.`;
  const ogImage = buildAbsoluteUrl(baseUrl, "/images/og-arunika.png");

  return {
    ...(baseUrl ? { metadataBase: new URL(baseUrl) } : {}),
    alternates: { canonical: buildAbsoluteUrl(baseUrl, `/r/${user.username}`) },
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
          alt: title,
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

export default async function MemberReferralLandingPage({
  params,
}: {
  params: Promise<{ username: string }>;
}) {
  const { username } = await params;
  const [user, publicData] = await Promise.all([
    getReferrerByUsername(username),
    getLandingPublicData(),
  ]);

  if (
    !user ||
    user.isSuspended ||
    user.accountType === "PROMO" ||
    !hasFinalReferralUsername(user)
  ) {
    notFound();
  }

  return (
    <>
      <RefCookieSetter referralCode={user.referralCode} />
      <LandingParallax
        referrer={{
          username: user.username,
          fullName: user.fullName,
          waNumber: user.waNumber,
          referralCode: user.referralCode,
        }}
        publicData={publicData}
      />
    </>
  );
}
