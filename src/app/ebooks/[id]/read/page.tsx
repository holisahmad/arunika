"use client";

import React, { use, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Lock,
  Maximize2,
  Minimize2,
  RefreshCw,
  ZoomIn,
} from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { SkeletonCard } from "@/components/ui/SkeletonCard";
import { StatusBanner } from "@/components/ui/StatusBanner";
import { BRAND_CONFIG } from "@/config/brand";
import {
  computeReaderPageBox,
  type ReaderFitMode,
} from "@/lib/ebook-reader-fit";

interface SingleEbookDetail {
  id: string;
  title: string;
  synopsis: string;
  pageCount: number;
  grantedPhase?: number;
  isStarter?: boolean;
  canRead: boolean;
  lockedReason: string | null;
  lastPageReached: number;
}

interface AccessContext {
  isActiveMember: boolean;
  isStarterActive: boolean;
  isStarterExpired: boolean;
  starterRemainingDays: number;
}

export default function EbookReadPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const containerRef = useRef<HTMLDivElement>(null);
  const viewportRef = useRef<HTMLElement>(null);
  const touchStart = useRef<{ x: number; y: number } | null>(null);

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [book, setBook] = useState<SingleEbookDetail | null>(null);
  const [isAdminView, setIsAdminView] = useState(false);
  const [accessContext, setAccessContext] = useState<AccessContext | null>(null);
  const [username, setUsername] = useState("member");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageError, setPageError] = useState(false);
  const [pageRetryNonce, setPageRetryNonce] = useState(0);
  const [fitMode, setFitMode] = useState<ReaderFitMode>("page");
  const [zoomScale, setZoomScale] = useState<1 | 1.25 | 1.5>(1);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const [viewportSize, setViewportSize] = useState({ w: 0, h: 0 });
  const [imgNatural, setImgNatural] = useState<{ w: number; h: number } | null>(
    null
  );

  const maxPageRef = useRef(1);
  const lastSentPageRef = useRef(0);

  const loadBookDetail = useCallback(async () => {
    setLoadError(null);
    try {
      const res = await fetch(`/api/ebooks/${id}`);
      if (res.status === 401) {
        window.location.href = "/login";
        return;
      }
      if (res.status === 404) {
        setBook(null);
        return;
      }
      if (!res.ok) {
        setLoadError("Gagal memuat detail eBook. Silakan coba lagi.");
        return;
      }
      const data = await res.json().catch(() => null);
      if (!data?.ebook) {
        setLoadError("Respons server tidak valid.");
        return;
      }
      setBook(data.ebook);
      setIsAdminView(Boolean(data.isAdminView));
      setAccessContext(data.accessContext || null);
      setUsername(data.username || "member");
      const resumePage = Math.max(
        1,
        Math.min(data.ebook.pageCount || 1, data.ebook.lastPageReached || 1)
      );
      setCurrentPage(resumePage);
      maxPageRef.current = resumePage;
    } catch {
      setLoadError("Koneksi bermasalah saat membuka eBook.");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void loadBookDetail();
  }, [loadBookDetail]);

  // Measure actual <main> viewport area using ResizeObserver
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;

    const measure = () => {
      const style = window.getComputedStyle(el);
      const padX =
        parseFloat(style.paddingLeft || "0") +
        parseFloat(style.paddingRight || "0");
      const padY =
        parseFloat(style.paddingTop || "0") +
        parseFloat(style.paddingBottom || "0");
      setViewportSize({
        w: Math.max(0, el.clientWidth - padX),
        h: Math.max(0, el.clientHeight - padY),
      });
    };

    measure();
    if (typeof ResizeObserver !== "undefined") {
      const ro = new ResizeObserver(measure);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [loading, book]);

  const sendProgress = useCallback(
    (pageToSend: number, totalPages: number, useBeacon = false) => {
      if (isAdminView) return;
      const payload = JSON.stringify({ page: pageToSend, totalPages });
      const url = `/api/ebooks/${id}/read-progress`;
      if (useBeacon && typeof navigator !== "undefined" && navigator.sendBeacon) {
        const blob = new Blob([payload], { type: "application/json" });
        navigator.sendBeacon(url, blob);
        lastSentPageRef.current = pageToSend;
        return;
      }
      lastSentPageRef.current = pageToSend;
      fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: payload,
        keepalive: true,
      }).catch(() => null);
    },
    [id, isAdminView]
  );

  // Record session once when reader opens
  useEffect(() => {
    if (!book || isAdminView || !book.canRead) return;
    if (lastSentPageRef.current === 0) {
      sendProgress(currentPage, book.pageCount || 1, false);
    }
  }, [book, isAdminView, currentPage, sendProgress]);

  // Throttled furthest-page update
  useEffect(() => {
    if (!book || isAdminView || !book.canRead) return;
    const total = book.pageCount || 1;
    if (currentPage > maxPageRef.current) {
      maxPageRef.current = currentPage;
    }
    const delta = maxPageRef.current - lastSentPageRef.current;
    if (delta >= 3 || (maxPageRef.current === total && lastSentPageRef.current < total)) {
      const timer = setTimeout(() => {
        sendProgress(maxPageRef.current, total, false);
      }, 600);
      return () => clearTimeout(timer);
    }
  }, [currentPage, book, isAdminView, sendProgress]);

  // Flush progress on exit
  useEffect(() => {
    const flush = () => {
      if (!book || isAdminView || !book.canRead) return;
      if (maxPageRef.current > lastSentPageRef.current) {
        sendProgress(maxPageRef.current, book.pageCount || 1, true);
      }
    };
    window.addEventListener("pagehide", flush);
    return () => {
      flush();
      window.removeEventListener("pagehide", flush);
    };
  }, [book, isAdminView, sendProgress]);

  // Prefetch next page only
  useEffect(() => {
    if (!book || !book.pageCount || !book.canRead) return;
    if (currentPage < book.pageCount) {
      const img = new window.Image();
      img.src = `/api/ebooks/${book.id}/pages/${currentPage + 1}`;
    }
  }, [book, currentPage]);

  const goToPage = useCallback(
    (next: number) => {
      if (!book?.pageCount) return;
      const clamped = Math.max(1, Math.min(book.pageCount, next));
      setPageError(false);
      setCurrentPage(clamped);
      viewportRef.current?.scrollTo({ top: 0, left: 0, behavior: "auto" });
    },
    [book]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        (e.ctrlKey || e.metaKey) &&
        ["s", "p", "u"].includes(e.key.toLowerCase())
      ) {
        e.preventDefault();
        return;
      }
      if (!book?.pageCount) return;
      if (e.key === "ArrowRight") {
        goToPage(currentPage + 1);
      } else if (e.key === "ArrowLeft") {
        goToPage(currentPage - 1);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [book, currentPage, goToPage]);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  async function toggleFullscreen() {
    try {
      if (!document.fullscreenElement) {
        await containerRef.current?.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore if unsupported
    }
  }

  function cycleZoom() {
    setZoomScale((z) => (z === 1 ? 1.25 : z === 1.25 ? 1.5 : 1));
  }

  function toggleFitMode() {
    setFitMode((m) => (m === "page" ? "width" : "page"));
    setZoomScale(1);
    viewportRef.current?.scrollTo({ top: 0, left: 0, behavior: "auto" });
  }

  if (loading) {
    return (
      <div className="min-h-[100dvh] bg-[#FAFAFA] flex items-center justify-center p-4">
        <div className="w-full max-w-lg">
          <SkeletonCard
            title="Membuka Ruang Baca"
            subtitle="Memeriksa akses dan menyiapkan halaman..."
            rows={4}
          />
        </div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="min-h-[100dvh] bg-[#FAFAFA] flex items-center justify-center p-4">
        <Card padding="lg" className="max-w-md w-full space-y-4">
          <StatusBanner
            tone="error"
            title="Gagal membuka eBook"
            description={loadError}
          />
          <div className="flex flex-col sm:flex-row gap-2.5">
            <Button
              fullWidth
              onClick={() => {
                setLoading(true);
                void loadBookDetail();
              }}
            >
              Coba lagi
            </Button>
            <Link
              href="/ebooks"
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 rounded-xl border border-[#E5E7EB] bg-white text-zinc-900 text-sm font-semibold"
            >
              Kembali ke Perpustakaan
            </Link>
          </div>
        </Card>
      </div>
    );
  }

  if (!book || !book.canRead) {
    return (
      <div className="min-h-[100dvh] bg-[#FAFAFA] flex items-center justify-center p-4">
        <Card padding="lg" className="max-w-md w-full text-center space-y-4">
          <div className="mx-auto w-11 h-11 rounded-full bg-red-50 text-[#991B1B] flex items-center justify-center">
            {book ? <Lock className="w-5 h-5" /> : <BookOpen className="w-5 h-5" />}
          </div>
          <h1 className="font-heading text-lg font-bold text-zinc-900">
            {book
              ? "Akses eBook Memerlukan Aktivasi"
              : "eBook Tidak Ditemukan atau Tidak Ada Akses"}
          </h1>
          <p className="text-xs text-zinc-600 leading-relaxed">
            {book?.lockedReason ||
              "Dokumen ini tidak tersedia pada alokasi akun Anda atau sudah dihapus."}
          </p>
          <div className="flex flex-col sm:flex-row gap-2 justify-center pt-1">
            {book && (
              <Link
                href="/dashboard?tab=deposit"
                className="inline-flex items-center justify-center min-h-[44px] px-5 py-2.5 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-white text-sm font-semibold transition"
              >
                Aktivasi Tahap 1
              </Link>
            )}
            <Link
              href="/ebooks"
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl border border-[#E5E7EB] bg-white hover:bg-zinc-50 text-zinc-900 text-sm font-semibold transition"
            >
              <ArrowLeft className="w-4 h-4" />
              Kembali ke Perpustakaan
            </Link>
          </div>
        </Card>
      </div>
    );
  }

  const totalPages = book.pageCount || 1;
  const pageSrc = `/api/ebooks/${book.id}/pages/${currentPage}${
    pageRetryNonce > 0 ? `?r=${pageRetryNonce}` : ""
  }`;
  const isStarterReader =
    !isAdminView && accessContext && !accessContext.isActiveMember;

  const computedBox =
    viewportSize.w > 0 && viewportSize.h > 0 && imgNatural
      ? computeReaderPageBox({
          viewportW: viewportSize.w,
          viewportH: viewportSize.h,
          naturalW: imgNatural.w,
          naturalH: imgNatural.h,
          fitMode,
          zoomScale,
        })
      : null;

  const canSwipeTurnPage = fitMode === "page" && zoomScale === 1;
  const touchActionClass =
    zoomScale > 1
      ? "touch-auto"
      : fitMode === "width"
      ? "touch-pan-y"
      : "touch-pan-y";

  return (
    <div
      ref={containerRef}
      onContextMenu={(e) => e.preventDefault()}
      className="h-[100dvh] flex flex-col bg-[#FAFAFA] select-none overflow-hidden"
    >
      {/* SLIM READER HEADER */}
      <header className="h-14 shrink-0 bg-white border-b border-[#E5E7EB] px-2.5 sm:px-6 flex items-center justify-between gap-2 z-20">
        <div className="flex items-center gap-2 min-w-0">
          <Link
            href="/ebooks"
            className="inline-flex items-center gap-1.5 min-h-[44px] px-3 py-1.5 rounded-xl border border-[#E5E7EB] bg-white hover:bg-zinc-50 text-xs font-semibold text-zinc-800 shrink-0 transition"
          >
            <ArrowLeft className="w-4 h-4" />
            <span className="hidden md:inline">Kembali ke Perpustakaan</span>
            <span className="md:hidden">Kembali</span>
          </Link>

          <h1 className="font-heading font-bold text-xs sm:text-base text-zinc-900 truncate">
            {book.title}
          </h1>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <Badge tone="netral" withLockIcon className="hidden lg:inline-flex">
            Baca saja
          </Badge>

          <button
            type="button"
            onClick={toggleFitMode}
            className="inline-flex items-center justify-center min-h-[44px] px-2.5 sm:px-3 rounded-xl border border-[#E5E7EB] bg-white hover:bg-zinc-50 text-[11px] sm:text-xs font-semibold text-zinc-800 transition whitespace-nowrap"
            aria-label={`Mode tampilan: ${
              fitMode === "page" ? "Pas Halaman" : "Lebar Penuh"
            }`}
          >
            {fitMode === "page" ? "Pas Halaman" : "Lebar Penuh"}
          </button>

          <button
            type="button"
            onClick={cycleZoom}
            className="inline-flex items-center justify-center gap-1 min-w-[44px] min-h-[44px] px-2.5 rounded-xl border border-[#E5E7EB] bg-white hover:bg-zinc-50 text-xs font-mono font-semibold text-zinc-700 transition"
            aria-label={`Zoom baca (${Math.round(zoomScale * 100)}%)`}
            title="Ubah zoom baca"
          >
            <ZoomIn className="w-4 h-4" />
            <span className="hidden sm:inline">{Math.round(zoomScale * 100)}%</span>
          </button>

          <button
            type="button"
            onClick={toggleFullscreen}
            className="inline-flex items-center justify-center min-w-[44px] min-h-[44px] rounded-xl border border-[#E5E7EB] bg-white hover:bg-zinc-50 text-zinc-700 transition"
            aria-label={isFullscreen ? "Keluar layar penuh" : "Layar penuh"}
            title={isFullscreen ? "Keluar layar penuh" : "Layar penuh"}
          >
            {isFullscreen ? (
              <Minimize2 className="w-4 h-4" />
            ) : (
              <Maximize2 className="w-4 h-4" />
            )}
          </button>
        </div>
      </header>

      {/* FULL-HEIGHT WEBP PAGER VIEWPORT: flex + child m-auto prevents top/left clipping */}
      <main
        ref={viewportRef}
        onTouchStart={(e) => {
          const t = e.touches[0];
          touchStart.current = t ? { x: t.clientX, y: t.clientY } : null;
        }}
        onTouchEnd={(e) => {
          if (!touchStart.current || !canSwipeTurnPage) {
            touchStart.current = null;
            return;
          }
          const t = e.changedTouches[0];
          if (!t) return;
          const dx = t.clientX - touchStart.current.x;
          const dy = t.clientY - touchStart.current.y;
          touchStart.current = null;
          // Only trigger horizontal swipe when clearly horizontal (avoid conflict with vertical scroll)
          if (Math.abs(dx) > 56 && Math.abs(dx) > Math.abs(dy) * 1.5) {
            if (dx < 0) goToPage(currentPage + 1);
            else goToPage(currentPage - 1);
          }
        }}
        className={`flex-1 min-h-0 overflow-auto bg-zinc-100 p-2 md:p-5 flex flex-col gap-4 ${touchActionClass}`}
      >
        <div
          className="relative shrink-0 m-auto bg-white rounded-xl md:rounded-2xl border border-[#E5E7EB] shadow-sm overflow-hidden flex items-center justify-center"
          style={
            computedBox
              ? { width: `${computedBox.width}px`, height: `${computedBox.height}px` }
              : undefined
          }
        >
          {!book.pageCount || pageError ? (
            <div className="p-8 text-center space-y-3">
              <div className="font-heading font-bold text-sm text-zinc-900">
                Halaman gagal dimuat
              </div>
              <p className="text-xs text-zinc-500">
                Halaman WebP untuk buku ini belum tersedia atau koneksi terganggu.
              </p>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  setPageError(false);
                  setPageRetryNonce((n) => n + 1);
                }}
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Coba muat halaman
              </Button>
            </div>
          ) : (
            <>
              <img
                key={pageSrc}
                src={pageSrc}
                alt={`${book.title} - Halaman ${currentPage}`}
                draggable={false}
                onLoad={(e) => {
                  const el = e.currentTarget;
                  if (el.naturalWidth > 0 && el.naturalHeight > 0) {
                    setImgNatural({
                      w: el.naturalWidth,
                      h: el.naturalHeight,
                    });
                  }
                }}
                onError={() => setPageError(true)}
                className={
                  computedBox
                    ? "w-full h-full block select-none pointer-events-none"
                    : fitMode === "page"
                    ? "max-w-full max-h-[calc(100dvh-11rem)] w-auto h-auto object-contain block select-none pointer-events-none"
                    : "w-full h-auto block select-none pointer-events-none"
                }
              />

              {/* Left / Right Tap Zones only when zoom=100% & Pas Halaman so vertical scroll is never blocked */}
              {fitMode === "page" && zoomScale === 1 && (
                <>
                  <button
                    type="button"
                    aria-label="Halaman sebelumnya"
                    onClick={() => goToPage(currentPage - 1)}
                    disabled={currentPage <= 1}
                    className="absolute inset-y-0 left-0 w-1/4 cursor-pointer bg-transparent touch-pan-y focus:outline-none disabled:cursor-default"
                  />
                  <button
                    type="button"
                    aria-label="Halaman berikutnya"
                    onClick={() => goToPage(currentPage + 1)}
                    disabled={currentPage >= totalPages}
                    className="absolute inset-y-0 right-0 w-1/4 cursor-pointer bg-transparent touch-pan-y focus:outline-none disabled:cursor-default"
                  />
                </>
              )}
            </>
          )}

          {/* CLIENT OVERLAY WATERMARK (@username - zero server load) */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 flex flex-col items-center justify-around overflow-hidden opacity-15"
          >
            {[0, 1, 2, 3].map((row) => (
              <div
                key={row}
                className="-rotate-24 font-mono font-bold text-xs sm:text-sm tracking-widest text-[#991B1B] whitespace-nowrap select-none"
              >
                @{username} · {BRAND_CONFIG.name} · @{username}
              </div>
            ))}
          </div>
        </div>

        {/* SUBTLE STARTER CTA AT END OF BOOK */}
        {isStarterReader && currentPage >= totalPages && (
          <div className="w-full max-w-4xl mx-auto px-2 pb-2 shrink-0">
            <Card
              padding="md"
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div>
                <div className="font-heading font-bold text-sm text-zinc-900">
                  Selesai membaca eBook Starter
                </div>
                <p className="text-xs text-zinc-500">
                  Aktivasi Tahap 1 untuk membuka 20 eBook eksklusif dan masuk ke
                  antrean FIFO komunitas.
                </p>
              </div>
              <Link
                href="/dashboard?tab=deposit"
                className="inline-flex items-center justify-center min-h-[44px] px-4 py-2 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-semibold shrink-0 transition"
              >
                Aktivasi Tahap 1
              </Link>
            </Card>
          </div>
        )}
      </main>

      {/* SLIM PAGER CONTROLS + PAGE JUMP SLIDER FOOTER */}
      <footer className="shrink-0 bg-white border-t border-[#E5E7EB] px-3 sm:px-6 py-2 flex flex-col gap-1.5 z-20">
        {totalPages > 1 && (
          <div className="flex items-center gap-3 max-w-4xl w-full mx-auto">
            <input
              type="range"
              min={1}
              max={totalPages}
              value={currentPage}
              onChange={(e) => goToPage(Number(e.target.value))}
              aria-label="Lompat halaman eBook"
              className="w-full accent-[#DC2626] cursor-pointer h-1.5"
            />
          </div>
        )}
        <div className="flex items-center justify-between gap-2 max-w-4xl w-full mx-auto">
          <button
            type="button"
            disabled={currentPage <= 1}
            onClick={() => goToPage(currentPage - 1)}
            className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-xl border border-[#E5E7EB] bg-white hover:bg-zinc-50 disabled:opacity-40 disabled:cursor-not-allowed text-xs font-semibold text-zinc-900 transition"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Sebelum</span>
          </button>

          <div className="text-center">
            <div className="font-mono text-xs font-bold text-zinc-900 tabular-nums">
              Halaman {currentPage} dari {totalPages}
            </div>
            <div className="hidden sm:block text-[10px] text-zinc-400">
              Watermark: @{username} · Tanpa unduhan
            </div>
          </div>

          <button
            type="button"
            disabled={currentPage >= totalPages}
            onClick={() => goToPage(currentPage + 1)}
            className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] disabled:opacity-40 disabled:cursor-not-allowed text-xs font-semibold text-white transition"
          >
            <span>Berikut</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </footer>
    </div>
  );
}
