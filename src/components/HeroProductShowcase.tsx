"use client";

import React, { useEffect, useRef, useState } from "react";
import { BRAND_CONFIG } from "@/config/brand";
import type { LandingStarterItem } from "@/lib/landing-data";

interface HeroProductShowcaseProps {
  starters: LandingStarterItem[];
}

/**
 * Komposisi bukti produk berlapis (kartu jaringan 5 slot, kartu saldo gelap,
 * dan 2 cover eBook starter asli) dengan parallax halus berbasis scroll + mouse.
 */
export function HeroProductShowcase({ starters }: HeroProductShowcaseProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [offset, setOffset] = useState({ x: 0, y: 0, scroll: 0 });
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(mq.matches);
    const onMqChange = () => setReducedMotion(mq.matches);
    mq.addEventListener("change", onMqChange);
    return () => mq.removeEventListener("change", onMqChange);
  }, []);

  useEffect(() => {
    if (reducedMotion) return;

    let rafId = 0;
    let latestScroll = Math.min(window.scrollY, 320);
    let latestX = 0;
    let latestY = 0;

    const flush = () => {
      rafId = 0;
      setOffset({ x: latestX, y: latestY, scroll: latestScroll });
    };

    const schedule = () => {
      if (!rafId) rafId = requestAnimationFrame(flush);
    };

    const onScroll = () => {
      latestScroll = Math.min(window.scrollY, 320);
      schedule();
    };

    const onMouseMove = (e: MouseEvent) => {
      if (window.innerWidth < 768) return;
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect) return;
      const relX = (e.clientX - (rect.left + rect.width / 2)) / rect.width;
      const relY = (e.clientY - (rect.top + rect.height / 2)) / rect.height;
      latestX = Math.max(-1, Math.min(1, relX));
      latestY = Math.max(-1, Math.min(1, relY));
      schedule();
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("mousemove", onMouseMove, { passive: true });
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("mousemove", onMouseMove);
    };
  }, [reducedMotion]);

  const tx = (factorX: number, factorY: number, scrollFactor: number) => {
    if (reducedMotion) return undefined;
    const x = (offset.x * factorX).toFixed(1);
    const y = (offset.y * factorY + offset.scroll * scrollFactor).toFixed(1);
    return `translate3d(${x}px, ${y}px, 0)`;
  };

  const starterA = starters[0];
  const starterB = starters[1];

  return (
    <div
      ref={containerRef}
      className="relative w-full max-w-[440px] mx-auto pt-2 pb-4 select-none"
    >
      {/* Layer 1: Dark Wallet Card (Back-top) */}
      <div
        className="rounded-2xl bg-[#18181B] border border-white/15 p-4 sm:p-5 text-white shadow-xl will-change-transform"
        style={{ transform: tx(-6, -5, -0.03) }}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] font-bold uppercase tracking-wider text-[#EF4444]">
            DOMPET MEMBER
          </span>
          <span className="px-2 py-0.5 rounded-full bg-white/10 text-[10px] font-semibold text-zinc-200">
            Tahap 1 · Siklus 1
          </span>
        </div>
        <div className="mt-2 flex items-baseline justify-between gap-3">
          <div>
            <div className="text-[11px] text-zinc-400">Saldo Siap WD Siklus</div>
            <div className="font-mono text-xl sm:text-2xl font-extrabold tabular-nums text-white">
              Rp1.000.000
            </div>
          </div>
          <div className="text-right">
            <div className="text-[11px] text-zinc-400">Saldo Terkunci</div>
            <div className="font-mono text-sm font-bold tabular-nums text-zinc-200">
              Rp1.000.000
            </div>
          </div>
        </div>
      </div>

      {/* Layer 2: 5-Slot FIFO Network Card (Middle) */}
      <div
        className="mt-3 rounded-2xl bg-white text-zinc-900 border border-[#E5E7EB] p-4 shadow-xl will-change-transform"
        style={{ transform: tx(8, 6, -0.05) }}
      >
        <div className="flex items-center justify-between gap-2 mb-3">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#991B1B]">
              JARINGAN 5 MITRA / FIFO
            </div>
            <div className="font-heading font-bold text-sm text-zinc-900">
              3 dari 5 mitra terisi
            </div>
          </div>
          <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-semibold">
            Antrean tercatat
          </span>
        </div>
        <div className="grid grid-cols-5 gap-2">
          {[
            { n: 1, label: "Sari", filled: true },
            { n: 2, label: "Budi", filled: true },
            { n: 3, label: "Dewi", filled: true },
            { n: 4, label: "Kosong", filled: false },
            { n: 5, label: "Kosong", filled: false },
          ].map((slot) => (
            <div key={slot.n} className="flex flex-col items-center">
              <div
                className={`w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center text-xs font-bold ${
                  slot.filled
                    ? "bg-[#DC2626] text-white"
                    : "bg-zinc-100 text-zinc-400 border border-zinc-200"
                }`}
              >
                {slot.n}
              </div>
              <span
                className={`mt-1 text-[10px] truncate max-w-full ${
                  slot.filled ? "font-semibold text-zinc-800" : "text-zinc-400"
                }`}
              >
                {slot.label}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Layer 3: 2 Real Starter eBook Covers (Front-bottom) */}
      <div
        className="mt-3 grid grid-cols-2 gap-2.5 will-change-transform"
        style={{ transform: tx(-4, 7, -0.07) }}
      >
        {[starterA, starterB].map((book, idx) => (
          <div
            key={book?.id ?? idx}
            className="rounded-xl bg-white/95 backdrop-blur border border-white/40 p-2.5 shadow-lg flex items-center gap-2.5 min-w-0"
          >
            {book?.coverUrl ? (
              <img
                src={book.coverUrl}
                alt={book.title}
                className="w-10 h-14 object-cover rounded-lg border border-zinc-200 shrink-0"
              />
            ) : (
              <div className="w-10 h-14 rounded-lg bg-[#991B1B] text-white flex items-center justify-center text-[9px] font-bold shrink-0">
                eBook
              </div>
            )}
            <div className="min-w-0">
              <div className="text-[9px] font-bold uppercase tracking-wider text-[#991B1B]">
                Starter Gratis
              </div>
              <div className="font-heading font-bold text-[11px] text-zinc-900 line-clamp-2 leading-snug">
                {book?.title || `${BRAND_CONFIG.name} Starter ${idx + 1}`}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
