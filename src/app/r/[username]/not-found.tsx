import React from "react";
import Link from "next/link";
import { BRAND_CONFIG } from "@/config/brand";
import { PublicShell } from "@/components/PublicShell";
import { Card } from "@/components/ui/Card";

export default function ReferralNotFoundPage() {
  return (
    <PublicShell activeKey="landing" breadcrumb="Undangan tidak ditemukan">
      <Card padding="lg" className="max-w-xl mx-auto space-y-4">
        <div className="text-[11px] font-bold uppercase tracking-wider text-[#991B1B]">
          TAUTAN UNDANGAN
        </div>
        <h1 className="font-heading text-2xl font-extrabold text-zinc-900">
          Tautan referral tidak tersedia
        </h1>
        <p className="text-sm text-zinc-600 leading-relaxed">
          Username pengajak tidak ditemukan atau akun pengajak sedang tidak
          aktif. Anda tetap dapat mempelajari sistem {BRAND_CONFIG.name} di
          beranda atau mendaftar langsung.
        </p>
        <div className="flex flex-wrap gap-3 pt-1">
          <Link
            href="/"
            className="inline-flex items-center justify-center min-h-[44px] px-4 py-2 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-semibold transition"
          >
            Kembali ke Beranda
          </Link>
          <Link
            href="/register"
            className="inline-flex items-center justify-center min-h-[44px] px-4 py-2 rounded-xl border border-[#E5E7EB] bg-white hover:bg-zinc-50 text-zinc-800 text-xs font-semibold transition"
          >
            Daftar Mandiri
          </Link>
        </div>
      </Card>
    </PublicShell>
  );
}
