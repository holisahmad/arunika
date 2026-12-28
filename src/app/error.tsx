"use client";

import React from "react";
import Link from "next/link";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { ArunikaLogo } from "@/components/ui/ArunikaLogo";

export default function GlobalErrorPage({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="min-h-screen bg-[#FAFAFA] flex flex-col items-center justify-center px-4 py-10">
      <div className="mb-6">
        <ArunikaLogo size="lg" showText tone="dark" />
      </div>
      <Card padding="lg" className="max-w-md w-full text-center space-y-4">
        <div className="text-[11px] font-bold uppercase tracking-wider text-[#991B1B]">
          GANGGUAN SEMENTARA
        </div>
        <h1 className="font-heading text-xl font-bold text-zinc-900">
          Terjadi kendala saat memuat halaman
        </h1>
        <p className="text-xs text-zinc-600 leading-relaxed">
          Silakan muat ulang halaman atau kembali ke beranda. Jika kendala
          berlanjut, hubungi Admin Member melalui Pusat Bantuan.
        </p>
        <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
          <Button fullWidth onClick={reset}>
            Muat Ulang
          </Button>
          <Link
            href="/"
            className="inline-flex items-center justify-center w-full min-h-[44px] px-4 py-2.5 rounded-xl border border-[#E5E7EB] bg-white hover:bg-zinc-50 text-sm font-semibold text-zinc-900 transition"
          >
            Beranda
          </Link>
        </div>
      </Card>
    </div>
  );
}
