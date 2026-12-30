"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Lock,
  Maximize2,
  Minimize2,
  UserPlus,
} from "lucide-react";
import { ArunikaLogo } from "@/components/ui/ArunikaLogo";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { BRAND_CONFIG } from "@/config/brand";

interface PreviewReaderProps {
  token: string;
  title: string;
  synopsis: string;
  previewMaxPages: number;
  totalPages: number;
  coverUrl: string | null;
  expiresAt: string;
  sharer: {
    fullName: string;
    username: string;
    referralCode: string;
  };
}

export function PreviewReaderClient({
  token,
  title,
  synopsis,
  previewMaxPages,
  totalPages,
  coverUrl,
  expiresAt,
  sharer,
}: PreviewReaderProps) {
  const [page, setPage] = useState(1);
  const [fitMode, setFitMode] = useState<"fit-page" | "fit-width">("fit-page");
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [imgLoading, setImgLoading] = useState(true);
  const [imgError, setImgError] = useState(false);
  const maxSentRef = useRef(1);
  const scrollAreaRef = useRef<HTMLDivElement | null>(null);

  // Record view once on mount
  useEffect(() => {
    fetch(`/api/preview/${token}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "view" }),
      keepalive: true,
    }).catch(() => {});
  }, [token]);

  // Block right click & Ctrl+S/P/U
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (
        (e.ctrlKey || e.metaKey) &&
        ["s", "p", "u"].includes(e.key.toLowerCase())
      ) {
        e.preventDefault();
      } else if (e.key === "ArrowRight") {
        setPage((p) => Math.min(previewMaxPages, p + 1));
      } else if (e.key === "ArrowLeft") {
        setPage((p) => Math.max(1, p - 1));
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [previewMaxPages]);

  // Track maxPageSeen throttled (only when advancing further)
  useEffect(() => {
    if (scrollAreaRef.current) {
      scrollAreaRef.current.scrollTop = 0;
    }
    setImgLoading(true);
    setImgError(false);
    if (page > maxSentRef.current) {
      maxSentRef.current = page;
      fetch(`/api/preview/${token}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "page", page }),
        keepalive: true,
      }).catch(() => {});
    }
  }, [page, token]);

  function trackCta() {
    if (typeof document !== "undefined") {
      const maxAge = 60 * 60 * 24 * 7;
      document.cookie = `arunika_ref=${encodeURIComponent(
        sharer.referralCode
      )}; path=/; max-age=${maxAge}; SameSite=Lax`;
      document.cookie = `arunika_pl=${encodeURIComponent(
        token
      )}; path=/; max-age=${maxAge}; SameSite=Lax`;
    }
    const payload = JSON.stringify({ action: "cta" });
    if (navigator.sendBeacon) {
      navigator.sendBeacon(
        `/api/preview/${token}`,
        new Blob([payload], { type: "application/json" })
      );
    } else {
      fetch(`/api/preview/${token}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: payload,
        keepalive: true,
      }).catch(() => {});
    }
  }

  function toggleFullscreen() {
    if (typeof document === "undefined") return;
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
      setIsFullscreen(true);
    } else {
      document.exitFullscreen?.().catch(() => {});
      setIsFullscreen(false);
    }
  }

  const landingHref = `/r/${sharer.username}?pl=${encodeURIComponent(token)}`;
  const registerHref = `/register?ref=${encodeURIComponent(
    sharer.referralCode
  )}&pl=${encodeURIComponent(token)}`;

  return (
    <div
      onContextMenu={(e) => e.preventDefault()}
      className="min-h-[100dvh] flex flex-col bg-[#FAFAFA] select-none"
    >
      {/* HEADER */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-[#E5E7EB] px-3 md:px-6 py-2.5">
        <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <Link href={landingHref} onClick={trackCta} className="shrink-0">
              <ArunikaLogo size="sm" showText={false} />
            </Link>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge tone="tahap">
                  Pratinjau Terbatas ({previewMaxPages} hal)
                </Badge>
                <span className="text-[11px] font-semibold text-zinc-600 truncate">
                  Dibagikan oleh <strong>{sharer.fullName}</strong> (@
                  {sharer.username})
                </span>
              </div>
              <h1 className="font-heading font-bold text-sm md:text-base text-zinc-900 truncate mt-0.5">
                {title}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() =>
                setFitMode((m) => (m === "fit-page" ? "fit-width" : "fit-page"))
              }
              className="min-h-[44px] px-3 rounded-xl border border-[#E5E7EB] bg-white hover:bg-zinc-50 text-xs font-semibold text-zinc-700 transition"
            >
              {fitMode === "fit-page" ? "Pas Halaman" : "Lebar Penuh"}
            </button>
            <button
              type="button"
              onClick={toggleFullscreen}
              aria-label={isFullscreen ? "Keluar layar penuh" : "Layar penuh"}
              className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-xl border border-[#E5E7EB] bg-white hover:bg-zinc-50 text-zinc-700 transition"
            >
              {isFullscreen ? (
                <Minimize2 className="w-4 h-4" />
              ) : (
                <Maximize2 className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* READER AREA */}
      <main
        ref={scrollAreaRef}
        className="flex-1 overflow-auto px-2 md:px-6 py-4 flex flex-col items-center gap-4"
      >
        {/* Info card on page 1 */}
        {page === 1 && (
          <Card padding="md" className="max-w-3xl w-full flex flex-col sm:flex-row gap-4 items-start">
            {coverUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={coverUrl}
                alt={title}
                className="w-20 h-28 object-cover rounded-lg border border-zinc-200 shrink-0"
              />
            )}
            <div className="space-y-1.5 min-w-0">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#991B1B]">
                PRATINJAU EBOOK · {BRAND_CONFIG.name}
              </div>
              <p className="text-xs text-zinc-600 leading-relaxed">{synopsis}</p>
              <div className="text-[11px] text-zinc-500">
                Menampilkan {previewMaxPages} dari {totalPages} halaman pertama ·
                Berlaku hingga{" "}
                {new Date(expiresAt).toLocaleDateString("id-ID", {
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                })}
              </div>
            </div>
          </Card>
        )}

        {/* Page image */}
        <div className="relative shrink-0 flex items-center justify-center">
          {imgLoading && !imgError && (
            <div className="w-[320px] h-[440px] rounded-xl bg-zinc-200 animate-pulse" />
          )}
          {imgError ? (
            <Card padding="lg" className="max-w-md text-center space-y-3">
              <p className="text-xs text-zinc-600">
                Gagal memuat halaman pratinjau.
              </p>
              <Button
                size="sm"
                onClick={() => {
                  setImgError(false);
                  setImgLoading(true);
                }}
              >
                Coba Muat Ulang
              </Button>
            </Card>
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={`${token}-${page}`}
              src={`/api/preview/${token}/pages/${page}`}
              alt={`${title} halaman ${page}`}
              draggable={false}
              onLoad={() => setImgLoading(false)}
              onError={() => {
                setImgLoading(false);
                setImgError(true);
              }}
              className={`rounded-xl border border-[#E5E7EB] shadow-md bg-white transition-opacity ${
                imgLoading ? "opacity-0 absolute" : "opacity-100"
              } ${
                fitMode === "fit-page"
                  ? "max-h-[calc(100dvh-210px)] w-auto max-w-full object-contain"
                  : "w-full max-w-4xl h-auto"
              }`}
            />
          )}
        </div>

        {/* End of preview CTA card */}
        {page === previewMaxPages && (
          <Card
            padding="lg"
            className="max-w-2xl w-full border-[#DC2626]/30 bg-white space-y-3"
          >
            <div className="flex items-center gap-2 text-[#991B1B] font-heading font-bold text-sm md:text-base">
              <Lock className="w-4 h-4 shrink-0" />
              <span>Batas Pratinjau Terbatas Tercapai</span>
            </div>
            <p className="text-xs text-zinc-600 leading-relaxed">
              Anda telah membaca seluruh {previewMaxPages} halaman pratinjau.
              Isi lengkap ({totalPages} halaman) tersedia di Perpustakaan{" "}
              {BRAND_CONFIG.name} setelah bergabung menjadi member sesuai hak
              tahap. Daftar gratis sekarang untuk langsung membaca 2 eBook
              Starter selama 30 hari.
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              <Link
                href={registerHref}
                onClick={trackCta}
                className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2.5 rounded-xl bg-[#DC2626] hover:bg-[#991B1B] text-white text-xs font-semibold transition"
              >
                <UserPlus className="w-4 h-4" />
                Daftar Gratis via @{sharer.username}
              </Link>
              <Link
                href={landingHref}
                onClick={trackCta}
                className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2.5 rounded-xl border border-[#E5E7EB] bg-white hover:bg-zinc-50 text-zinc-800 text-xs font-semibold transition"
              >
                <BookOpen className="w-4 h-4" />
                Pelajari Sistem {BRAND_CONFIG.name}
              </Link>
              <Link
                href="/login"
                onClick={trackCta}
                className="inline-flex items-center justify-center min-h-[44px] px-4 py-2.5 rounded-xl text-xs font-semibold text-zinc-600 hover:text-zinc-900"
              >
                Sudah punya akun? Masuk
              </Link>
            </div>
          </Card>
        )}
      </main>

      {/* FOOTER PAGER */}
      <footer className="sticky bottom-0 z-30 bg-white border-t border-[#E5E7EB] px-3 md:px-6 py-2.5">
        <div className="max-w-5xl mx-auto flex items-center justify-between gap-2">
          <Button
            size="sm"
            variant="secondary"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
          >
            <ChevronLeft className="w-4 h-4" />
            Sebelumnya
          </Button>

          <div className="text-xs font-semibold text-zinc-700 font-mono tabular-nums">
            Hal {page} dari {previewMaxPages} (Pratinjau)
          </div>

          <Button
            size="sm"
            disabled={page >= previewMaxPages}
            onClick={() => setPage((p) => Math.min(previewMaxPages, p + 1))}
          >
            Berikutnya
            <ChevronRight className="w-4 h-4" />
          </Button>
        </div>
      </footer>
    </div>
  );
}
