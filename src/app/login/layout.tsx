import type { Metadata } from "next";
import React from "react";
import { BRAND_CONFIG } from "@/config/brand";

export const metadata: Metadata = {
  title: `Masuk Akun — ${BRAND_CONFIG.name}`,
  description: `Masuk ke akun ${BRAND_CONFIG.name} untuk memantau antrean FIFO, dompet, dan perpustakaan eBook Anda.`,
  robots: { index: false, follow: false },
};

export default function LoginLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
