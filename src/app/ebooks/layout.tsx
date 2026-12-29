import type { Metadata } from "next";
import React from "react";
import { BRAND_CONFIG } from "@/config/brand";

export const metadata: Metadata = {
  title: `Perpustakaan eBook — ${BRAND_CONFIG.name}`,
  robots: { index: false, follow: false },
};

export default function EbooksLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
