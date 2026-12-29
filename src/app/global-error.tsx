"use client";

import React from "react";
import Link from "next/link";

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="id">
      <body className="min-h-screen bg-[#FAFAFA] text-zinc-900 flex items-center justify-center p-4 font-sans">
        <main className="w-full max-w-md rounded-2xl border border-[#E5E7EB] bg-white p-6 shadow-sm text-center space-y-4">
          <div className="inline-flex items-center justify-center px-3 py-1 rounded-full bg-red-50 border border-red-200 text-xs font-bold text-[#991B1B]">
            Gangguan Sistem Sementara
          </div>
          <h1 className="text-xl font-extrabold text-zinc-900">
            Halaman mengalami kendala tak terduga
          </h1>
          <p className="text-sm text-zinc-600 leading-relaxed">
            Silakan muat ulang halaman ini. Jika kendala terus berulang, hubungi
            tim bantuan resmi melalui Pusat Bantuan.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => reset()}
              className="inline-flex items-center justify-center min-h-[44px] px-4 py-2 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-semibold transition"
            >
              Muat Ulang Halaman
            </button>
            <Link
              href="/help"
              className="inline-flex items-center justify-center min-h-[44px] px-4 py-2 rounded-xl border border-[#E5E7EB] bg-white hover:bg-zinc-50 text-zinc-800 text-xs font-semibold transition"
            >
              Pusat Bantuan
            </Link>
            <Link
              href="/"
              className="inline-flex items-center justify-center min-h-[44px] px-4 py-2 rounded-xl border border-[#E5E7EB] bg-white hover:bg-zinc-50 text-zinc-700 text-xs font-semibold transition"
            >
              Ke Beranda
            </Link>
          </div>
        </main>
      </body>
    </html>
  );
}
