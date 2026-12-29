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
    alternates: { canonical: buildAbsoluteUrl(baseUrl, "/help") },
    title: `Pusat Bantuan & FAQ — ${BRAND_CONFIG.name}`,
    description: `Tanya jawab resmi seputar siklus FIFO 3-tahap, deposit, penarikan dana (WD), eBook, dan keamanan akun ${BRAND_CONFIG.name}.`,
  };
}

export default function HelpLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
