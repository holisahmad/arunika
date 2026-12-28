import React from "react";
import Link from "next/link";
import { PublicShell } from "@/components/PublicShell";
import { Card } from "@/components/ui/Card";

export default function NotFoundPage() {
  return (
    <PublicShell activeKey="landing" breadcrumb="Halaman tidak ditemukan">
      <div className="py-10 max-w-lg mx-auto">
        <Card padding="lg" className="text-center space-y-4">
          <div className="font-mono text-4xl font-extrabold text-[#991B1B]">
            404
          </div>
          <h1 className="font-heading text-xl font-bold text-zinc-900">
            Halaman tidak ditemukan
          </h1>
          <p className="text-xs text-zinc-600 leading-relaxed">
            Tautan yang Anda buka tidak tersedia atau telah dipindahkan.
            Periksa kembali alamat URL atau kembali ke beranda.
          </p>
          <div className="flex flex-col sm:flex-row gap-2.5 pt-2 justify-center">
            <Link
              href="/dashboard"
              className="inline-flex items-center justify-center min-h-[44px] px-5 py-2.5 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-white text-sm font-semibold transition"
            >
              Ke Dashboard
            </Link>
            <Link
              href="/"
              className="inline-flex items-center justify-center min-h-[44px] px-5 py-2.5 rounded-xl border border-[#E5E7EB] bg-white hover:bg-zinc-50 text-sm font-semibold text-zinc-900 transition"
            >
              Kembali ke Beranda
            </Link>
          </div>
        </Card>
      </div>
    </PublicShell>
  );
}
