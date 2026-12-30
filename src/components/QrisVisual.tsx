"use client";

import React from "react";
import { BRAND_CONFIG } from "@/config/brand";
import { formatRupiahSafe } from "@/lib/ui-labels";

/**
 * Visualisasi QRIS deterministik berbasis payload nominal + kode unik
 * untuk simulasi pembayaran QRIS yang ringan (SVG murni tanpa library eksternal).
 */
export function QrisVisual({
  amount,
  uniqueCode,
}: {
  amount: number;
  uniqueCode: number;
}) {
  const size = 21;
  const seedStr = `${BRAND_CONFIG.qrisMerchantName}|${amount}|${uniqueCode}`;
  let hash = 2166136261;
  for (let i = 0; i < seedStr.length; i++) {
    hash ^= seedStr.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }

  const isFinder = (r: number, c: number) => {
    const inTopLeft = r < 7 && c < 7;
    const inTopRight = r < 7 && c >= size - 7;
    const inBottomLeft = r >= size - 7 && c < 7;
    if (!inTopLeft && !inTopRight && !inBottomLeft) return null;
    const lr = r >= size - 7 ? r - (size - 7) : r;
    const lc = c >= size - 7 ? c - (size - 7) : c;
    if (lr === 0 || lr === 6 || lc === 0 || lc === 6) return true;
    if (lr >= 2 && lr <= 4 && lc >= 2 && lc <= 4) return true;
    return false;
  };

  const cells: Array<{ r: number; c: number }> = [];
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const finder = isFinder(r, c);
      if (finder === true) {
        cells.push({ r, c });
      } else if (finder === null) {
        const bit = ((hash >>> ((r * 5 + c * 3) % 24)) ^ (r * 7 + c * 13)) & 1;
        if (bit === 1) cells.push({ r, c });
      }
    }
  }

  return (
    <div className="flex flex-col items-center p-4 rounded-2xl bg-white border border-zinc-200 space-y-2">
      <div className="flex items-center justify-between w-full text-[11px] font-bold text-zinc-700">
        <span className="px-2 py-0.5 rounded bg-brand-600 text-white tracking-wider">
          QRIS
        </span>
        <span>{BRAND_CONFIG.qrisMerchantName}</span>
      </div>

      <svg
        viewBox={`0 0 ${size} ${size}`}
        className="w-40 h-40 p-2 rounded-xl border border-zinc-200 bg-white"
        role="img"
        aria-label={`QRIS ${amount}`}
      >
        {cells.map((cell) => (
          <rect
            key={`${cell.r}-${cell.c}`}
            x={cell.c}
            y={cell.r}
            width={1}
            height={1}
            fill="#18181B"
          />
        ))}
      </svg>

      <div className="text-[11px] text-zinc-500 text-center">
        Scan QRIS menggunakan m-Banking atau e-Wallet (nominal tepat{" "}
        <strong className="font-mono text-brand-700">
          {formatRupiahSafe(amount)}
        </strong>
        )
      </div>
    </div>
  );
}
