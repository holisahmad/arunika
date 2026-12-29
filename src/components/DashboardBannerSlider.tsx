"use client";

import React, { useEffect, useMemo, useState } from "react";
import { X, Sparkles, ArrowRight } from "lucide-react";
import Link from "next/link";
import { BRAND_CONFIG } from "@/config/brand";

interface SlideItem {
  id: string;
  badge: string;
  title: string;
  desc: string;
  ctaLabel: string;
  ctaHref: string;
}

const DISMISS_KEY = "arunika_dashboard_banner_dismissed";

export function DashboardBannerSlider({
  hasLockedBank = false,
  isUnpaid = false,
  starterCount = 2,
  ebookStageQuota = 20,
}: {
  hasLockedBank?: boolean;
  isUnpaid?: boolean;
  starterCount?: number;
  ebookStageQuota?: number;
}) {
  const [dismissed, setDismissed] = useState(false);
  const [paused, setPaused] = useState(false);
  const [index, setIndex] = useState(0);

  const slides: SlideItem[] = useMemo(
    () => [
      {
        id: "slide-estimasi",
        badge: "SIMULASI BERSYARAT",
        title: `Simulasi Siklus & Potensi ${BRAND_CONFIG.name}`,
        desc: "Potensi Tahap 1 s.d. 3 hingga Rp16 juta+ per siklus adalah simulasi bersyarat bila 5 mitra dan syarat referral terpenuhi—bergantung pada pertumbuhan member, bukan janji tanggal atau hasil pasti.",
        ctaLabel: "Pelajari Skema",
        ctaHref: "/help?q=siklus",
      },
      {
        id: "slide-bank-lock",
        badge: hasLockedBank ? "REKENING TERLINDUNGI" : "KEAMANAN AKUN",
        title: hasLockedBank
          ? "Bank Lock Aktif pada Rekening Anda"
          : "Aktifkan Bank Lock Sebelum Penarikan",
        desc: hasLockedBank
          ? "Rekening tujuan WD Anda sudah terkunci. Jika perlu perubahan karena alasan darurat, ajukan verifikasi ke Admin."
          : "Rekening yang sudah disimpan otomatis dikunci oleh sistem agar pencairan dana tetap aman meskipun password akun diretas.",
        ctaLabel: "Profil & Rekening",
        ctaHref: "/dashboard?tab=profile",
      },
      {
        id: "slide-ebook",
        badge: "PERPUSTAKAAN DIGITAL",
        title: isUnpaid
          ? starterCount > 0
            ? `${starterCount} eBook Starter Gratis 30 Hari`
            : "Perpustakaan Digital Non-Downloadable"
          : `Kuota Fase Anda: ${ebookStageQuota} eBook Eksklusif`,
        desc: isUnpaid
          ? "Baca langsung di browser sebelum aktivasi Tahap 1. Setelah aktivasi, kuota fase 20/30/50 judul terbuka permanen."
          : "Koleksi eBook per fase tetap aktif dan dapat dibaca langsung di browser walaupun akun mengalami Auto-Reset.",
        ctaLabel: "Buka Perpustakaan",
        ctaHref: "/ebooks",
      },
    ],
    [hasLockedBank, isUnpaid, starterCount, ebookStageQuota]
  );

  useEffect(() => {
    try {
      if (sessionStorage.getItem(DISMISS_KEY) === "1") {
        setDismissed(true);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  useEffect(() => {
    if (dismissed || paused || slides.length <= 1) return;
    const mq =
      typeof window !== "undefined"
        ? window.matchMedia("(prefers-reduced-motion: reduce)")
        : null;
    if (mq?.matches) return;
    const t = setInterval(() => {
      setIndex((i) => (i + 1) % slides.length);
    }, 6500);
    return () => clearInterval(t);
  }, [dismissed, paused, slides.length]);

  if (dismissed || slides.length === 0) return null;

  const active = slides[index] || slides[0];

  function handleDismiss() {
    setDismissed(true);
    try {
      sessionStorage.setItem(DISMISS_KEY, "1");
    } catch {
      // ignore
    }
  }

  return (
    <div
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={() => setPaused(false)}
      className="relative overflow-hidden rounded-2xl border border-[#7F1D1D]/20 bg-gradient-to-r from-[#7F1D1D] to-[#991B1B] text-white shadow-card"
    >
      <div className="relative p-4 md:p-5 pr-12 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/15 text-[10px] font-bold tracking-wider uppercase text-red-100">
            <Sparkles className="w-3 h-3 shrink-0" />
            <span>{active.badge}</span>
          </div>
          <h2 className="font-heading font-bold text-sm md:text-base leading-snug">
            {active.title}
          </h2>
          <p className="text-[11px] md:text-xs text-red-100/90 leading-relaxed max-w-2xl">
            {active.desc}
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <Link
            href={active.ctaHref}
            className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2 rounded-xl bg-white text-[#991B1B] text-xs font-bold shadow-sm hover:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white transition"
          >
            <span>{active.ctaLabel}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>

      {/* Dots indicator (area sentuh 44px tetap nyaman, visual titik tetap ringkas) */}
      {slides.length > 1 && (
        <div className="relative flex items-center gap-0.5 px-3 pb-1">
          {slides.map((s, i) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setIndex(i)}
              aria-label={`Tampilkan info ${i + 1}: ${s.badge}`}
              aria-current={i === index ? "true" : undefined}
              className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              <span
                className={`block h-2 rounded-full transition-all ${
                  i === index ? "w-6 bg-white" : "w-2 bg-white/40"
                }`}
              />
            </button>
          ))}
        </div>
      )}

      {/* Close button */}
      <button
        type="button"
        onClick={handleDismiss}
        className="absolute top-2 right-2 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full text-white/80 hover:bg-black/25 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white transition"
        aria-label="Tutup banner informasi"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}
