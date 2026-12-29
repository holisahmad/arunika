import type { Metadata } from "next";
import { headers } from "next/headers";
import React from "react";
import { BRAND_CONFIG } from "@/config/brand";
import { buildAbsoluteUrl, getPublicBaseUrl } from "@/lib/landing-data";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const baseUrl = getPublicBaseUrl(await headers());
  return {
    ...(baseUrl ? { metadataBase: new URL(baseUrl) } : {}),
    alternates: { canonical: buildAbsoluteUrl(baseUrl, "/register") },
    title: `Daftar Akun — ${BRAND_CONFIG.name}`,
    description: `Daftar akun gratis di ${BRAND_CONFIG.name} dan coba akses eBook Starter selama 30 hari.`,
  };
}

export default function RegisterLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
