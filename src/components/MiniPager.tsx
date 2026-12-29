"use client";

import React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

/**
 * Paginasi ringan untuk daftar/tabel agar layar tetap rapi di mobile & desktop.
 */
export function MiniPager({
  page,
  totalItems,
  pageSize = 5,
  onChange,
}: {
  page: number;
  totalItems: number;
  pageSize?: number;
  onChange: (nextPage: number) => void;
}) {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  if (totalItems <= pageSize) return null;

  return (
    <div className="flex items-center justify-between pt-2 border-t border-zinc-100 text-[11px] text-zinc-600">
      <span>
        Hal <strong>{page}</strong> / {totalPages} ({totalItems} data)
      </span>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onChange(page - 1)}
          className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-lg border border-zinc-200 bg-white disabled:opacity-40 hover:bg-zinc-50"
          aria-label="Halaman sebelumnya"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => onChange(page + 1)}
          className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-lg border border-zinc-200 bg-white disabled:opacity-40 hover:bg-zinc-50"
          aria-label="Halaman berikutnya"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
