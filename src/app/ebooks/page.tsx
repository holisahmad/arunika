"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { BookOpen, Copy, Eye, MessageCircle, Search, Share2, Trash2, X } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { ActionToast } from "@/components/ActionToast";
import { Card, DarkCard } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { SkeletonCard } from "@/components/ui/SkeletonCard";
import { StatusBanner } from "@/components/ui/StatusBanner";
import { inputBaseClass } from "@/components/ui/FormField";
import { BRAND_CONFIG } from "@/config/brand";

interface EbookItem {
  id: string;
  title: string;
  synopsis: string;
  coverWebpUrl: string;
  coverUrl?: string | null;
  pageCount?: number;
  grantedPhase?: number;
  isStarter?: boolean;
  canRead?: boolean;
  lockedReason?: string | null;
  uniqueReaders?: number;
  lastPageReached?: number;
  maxPercent?: number;
  lastReadAt?: string | null;
  isShareable?: boolean;
  previewMaxPages?: number;
  activePreviewLink?: {
    expiresAt: string;
    remainingDays: number;
    viewsCount: number;
    maxPageSeen: number;
    ctaClickCount: number;
    registrationsCount?: number;
  } | null;
}

interface AccessContext {
  isActiveMember: boolean;
  maxStage: number;
  isStarterActive: boolean;
  isStarterExpired: boolean;
  starterRemainingDays: number;
}

function formatCompactCount(n: number): string {
  if (n >= 1_000_000) {
    return `${(n / 1_000_000).toFixed(1).replace(".", ",")} jt`;
  }
  if (n >= 1_000) {
    return `${(n / 1_000).toFixed(1).replace(".", ",")} rb`;
  }
  return String(n);
}

export default function EbooksPage() {
  const [ebooks, setEbooks] = useState<EbookItem[]>([]);
  const [isAdminView, setIsAdminView] = useState(false);
  const [accessContext, setAccessContext] = useState<AccessContext | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedPhase, setSelectedPhase] = useState<number>(1);
  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState<"default" | "popular" | "title">("default");
  const [brokenCovers, setBrokenCovers] = useState<Record<string, boolean>>({});
  const [shareBook, setShareBook] = useState<EbookItem | null>(null);
  const [shareSubmitting, setShareSubmitting] = useState(false);
  const [generatedShareUrl, setGeneratedShareUrl] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState("");
  const [toastType, setToastType] = useState<"success" | "error">("success");
  const [userInfo, setUserInfo] = useState<{
    username?: string;
    fullName?: string;
    role?: string;
    city?: string;
    stage?: number;
  }>({});

  const loadCatalog = useCallback(async () => {
    setLoadError(null);
    try {
      const ebRes = await fetch("/api/ebooks");
      if (ebRes.status === 401) {
        window.location.href = "/login";
        return;
      }
      if (ebRes.status === 403) {
        const errJson = await ebRes.json().catch(() => null);
        if (errJson?.mustChangePassword) {
          window.location.href = "/buat-password-baru";
          return;
        }
      }
      if (!ebRes.ok) {
        setLoadError("Gagal memuat daftar eBook. Silakan coba lagi.");
        return;
      }
      const ebData = await ebRes.json().catch(() => null);
      if (!ebData || !Array.isArray(ebData.ebooks)) {
        setLoadError("Data perpustakaan tidak valid. Silakan coba lagi.");
        return;
      }
      setEbooks(ebData.ebooks);
      setIsAdminView(Boolean(ebData.isAdminView));
      setAccessContext(ebData.accessContext || null);

      const stageFromAccess = Math.max(
        1,
        Math.min(3, ebData.accessContext?.maxStage || 1)
      );
      if (ebData.accessContext?.isActiveMember) {
        setSelectedPhase(stageFromAccess);
      }

      if (ebData.viewer) {
        setUserInfo({
          username: ebData.viewer.username,
          fullName: ebData.viewer.fullName,
          role: ebData.viewer.role,
          city: ebData.viewer.city,
          stage: stageFromAccess,
        });
      }
    } catch {
      setLoadError("Koneksi bermasalah saat memuat perpustakaan eBook.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  const isUnpaidMember =
    !isAdminView && accessContext && !accessContext.isActiveMember;
  const userStage = userInfo.stage || 1;
  const quota = selectedPhase === 3 ? 50 : selectedPhase === 2 ? 30 : 20;
  const phaseLocked =
    !isAdminView && !isUnpaidMember && selectedPhase > userStage;

  const qLow = searchQuery.trim().toLowerCase();
  const filteredBooks = (
    isUnpaidMember
      ? ebooks
      : ebooks.filter((b) => !b.grantedPhase || b.grantedPhase <= selectedPhase)
  )
    .filter(
      (b) =>
        !qLow ||
        b.title.toLowerCase().includes(qLow) ||
        b.synopsis.toLowerCase().includes(qLow)
    )
    .sort((a, b) => {
      if (sortBy === "popular") {
        return (b.uniqueReaders ?? 0) - (a.uniqueReaders ?? 0);
      }
      if (sortBy === "title") {
        return a.title.localeCompare(b.title, "id");
      }
      return 0;
    });

  const readableStarterCount = ebooks.filter((b) => b.canRead).length;
  const lockedStarterCatalogCount = Math.max(0, ebooks.length - readableStarterCount);

  return (
    <AppShell
      role={userInfo.role}
      username={userInfo.username}
      fullName={userInfo.fullName}
      city={userInfo.city}
      preferDepositNav={Boolean(isUnpaidMember)}
      activeSection="ebooks"
    >
      <div className="space-y-5 animate-bottom-up">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-wider text-[#991B1B]">
            RUANG BACA
          </div>
          <h1 className="font-heading text-2xl md:text-3xl font-extrabold text-zinc-900 mt-1">
            Perpustakaan eBook
          </h1>
          <p className="text-sm text-zinc-500 mt-1">
            Baca di {BRAND_CONFIG.name}. Akses tetap aktif setelah reset; dokumen
            tidak dapat diunduh.
          </p>
        </div>

        {/* STARTER BANNER FOR UNPAID ACCOUNTS */}
        {isUnpaidMember && accessContext && (
          <StatusBanner
            tone={accessContext.isStarterActive ? "info" : "warning"}
            title={
              accessContext.isStarterActive
                ? `Akses eBook Starter aktif · Sisa ${accessContext.starterRemainingDays} hari`
                : "Masa akses eBook Starter 30 hari telah berakhir"
            }
            description={
              accessContext.isStarterActive
                ? "Anda dapat membaca 2 eBook Starter pilihan secara penuh. Aktivasi Tahap 1 untuk membuka 20 eBook eksklusif."
                : "Lakukan aktivasi Tahap 1 untuk membuka kembali akses baca dan mendapatkan kuota 20 eBook."
            }
            action={
              <Link
                href="/dashboard?tab=deposit"
                className="inline-flex items-center justify-center min-h-[44px] px-4 py-2 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-semibold whitespace-nowrap transition"
              >
                Aktivasi Tahap 1
              </Link>
            }
          />
        )}

        {/* HONEST QUOTA CARD */}
        <DarkCard padding="lg" className="space-y-1.5">
          <div className="text-[11px] font-bold uppercase tracking-wider text-[#EF4444]">
            {isUnpaidMember
              ? "AKSES STARTER / MAKS. 2 EBOOK"
              : `FASE ${selectedPhase} / KUOTA ${quota} EBOOK`}
          </div>
          <div className="font-heading text-2xl font-extrabold text-white">
            {isUnpaidMember
              ? `${readableStarterCount} eBook Starter bisa dibaca · ${lockedStarterCatalogCount} terkunci`
              : `${ebooks.length} dari kuota ${quota} judul dialokasikan`}
          </div>
          <p className="text-xs text-zinc-400">
            {isUnpaidMember
              ? "2 eBook Starter termasuk dalam kuota 20 eBook setelah aktivasi Tahap 1."
              : "Fase 2: maks. 30 · Fase 3: maks. 50"}
          </p>
        </DarkCard>

        {/* RECENT READ LOGS (NEWEST FIRST) */}
        {(() => {
          const recentReads = ebooks
            .filter((b) => b.canRead && b.lastReadAt && (b.lastPageReached ?? 0) > 0)
            .sort(
              (a, b) =>
                new Date(b.lastReadAt || 0).getTime() -
                new Date(a.lastReadAt || 0).getTime()
            )
            .slice(0, 3);
          if (recentReads.length === 0) return null;
          return (
            <Card padding="md" className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#991B1B]">
                  LOG BACA TERAKHIR
                </div>
                <span className="text-[11px] text-zinc-400">Terbaru di atas</span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                {recentReads.map((item) => (
                  <Link
                    key={item.id}
                    href={`/ebooks/${item.id}/read`}
                    className="min-h-[44px] rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] hover:bg-zinc-100 p-3 flex items-center justify-between gap-3 transition"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-zinc-900 truncate">
                        {item.title}
                      </div>
                      <div className="text-[11px] text-zinc-500 mt-0.5 tabular-nums">
                        Hal. {item.lastPageReached}/{item.pageCount || "?"} ·{" "}
                        {item.maxPercent}%
                      </div>
                    </div>
                    <span className="shrink-0 text-xs font-semibold text-[#DC2626]">
                      Lanjut
                    </span>
                  </Link>
                ))}
              </div>
            </Card>
          );
        })()}

        {/* PHASE TABS + SEARCH + SORT */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          {!isUnpaidMember && (
            <div
              role="tablist"
              aria-label="Filter fase eBook"
              onKeyDown={(e) => {
                if (e.key === "ArrowRight") {
                  e.preventDefault();
                  setSelectedPhase((p) => (p >= 3 ? 1 : p + 1));
                } else if (e.key === "ArrowLeft") {
                  e.preventDefault();
                  setSelectedPhase((p) => (p <= 1 ? 3 : p - 1));
                } else if (e.key === "Home") {
                  e.preventDefault();
                  setSelectedPhase(1);
                } else if (e.key === "End") {
                  e.preventDefault();
                  setSelectedPhase(3);
                }
              }}
              className="grid grid-cols-3 gap-2 w-full md:max-w-sm"
            >
              {[1, 2, 3].map((ph) => {
                const active = selectedPhase === ph;
                return (
                  <button
                    key={ph}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setSelectedPhase(ph)}
                    className={`min-h-[44px] rounded-xl text-sm font-semibold transition border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DC2626]/50 ${
                      active
                        ? "bg-[#DC2626] text-white border-[#DC2626] shadow-sm"
                        : "bg-white text-zinc-700 border-[#E5E7EB] hover:bg-zinc-50"
                    }`}
                  >
                    Fase {ph}
                  </button>
                );
              })}
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-2 flex-1 md:justify-end">
            <div className="relative flex-1 md:max-w-xs">
              <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                aria-label="Cari judul atau topik eBook"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari judul atau topik eBook..."
                className={`${inputBaseClass} pl-10`}
              />
            </div>
            <select
              value={sortBy}
              onChange={(e) =>
                setSortBy(e.target.value as "default" | "popular" | "title")
              }
              aria-label="Urutkan eBook"
              className={`${inputBaseClass} sm:w-44`}
            >
              <option value="default">Urutan default</option>
              <option value="popular">Terpopuler</option>
              <option value="title">Judul A–Z</option>
            </select>
          </div>
        </div>

        {/* FULL-WIDTH EBOOK CATALOG GRID */}
        {loading ? (
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-3.5 md:gap-4">
            <SkeletonCard title="Memuat eBook" rows={3} />
            <SkeletonCard title="Memuat eBook" rows={3} />
            <SkeletonCard title="Memuat eBook" rows={3} />
          </div>
        ) : loadError ? (
          <Card padding="lg" className="max-w-md mx-auto space-y-4">
            <StatusBanner
              tone="error"
              title="Gagal memuat katalog"
              description={loadError}
            />
            <Button
              fullWidth
              onClick={() => {
                setLoading(true);
                void loadCatalog();
              }}
            >
              Coba lagi
            </Button>
          </Card>
        ) : filteredBooks.length === 0 ? (
          <EmptyState
            icon={<BookOpen className="w-5 h-5" />}
            title={
              qLow
                ? "Tidak ada eBook yang cocok"
                : "Belum ada eBook dialokasikan"
            }
            description={
              qLow
                ? "Coba kata kunci pencarian lain atau hapus filter."
                : "Selesaikan aktivasi Tahap 1 atau tunggu Admin menambahkan katalog eBook."
            }
          />
        ) : (
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-3.5 md:gap-4">
            {filteredBooks.map((book, idx) => {
              const isCrimsonCover = idx % 2 === 0;
              const isLockedBook = isUnpaidMember
                ? !book.canRead
                : phaseLocked ||
                  (!isAdminView && (book.grantedPhase ?? 1) > userStage);
              const showRealCover =
                Boolean(book.coverUrl) && !brokenCovers[book.id];
              const lastPage = book.lastPageReached ?? 0;
              const pct = book.maxPercent ?? 0;
              const readHref = `/ebooks/${book.id}/read`;

              const coverVisual = showRealCover ? (
                <div className="relative rounded-xl overflow-hidden bg-zinc-100 aspect-[3/4] border border-[#E5E7EB]">
                  <img
                    src={book.coverUrl!}
                    alt={book.title}
                    loading="lazy"
                    onError={() =>
                      setBrokenCovers((prev) => ({
                        ...prev,
                        [book.id]: true,
                      }))
                    }
                    className="w-full h-full object-cover"
                  />
                  {book.isStarter && (
                    <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-[#991B1B] text-white text-[10px] font-semibold">
                      Starter
                    </span>
                  )}
                  {pct >= 80 && (
                    <span className="absolute top-2 right-2 px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-semibold">
                      Selesai
                    </span>
                  )}
                  {book.pageCount ? (
                    <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded-full bg-zinc-900/80 text-white font-mono text-[10px] font-semibold tabular-nums">
                      {book.pageCount} hal
                    </span>
                  ) : null}
                </div>
              ) : (
                <div
                  className={`rounded-xl p-3.5 aspect-[3/4] flex flex-col justify-between text-white ${
                    isCrimsonCover
                      ? "bg-gradient-to-br from-[#991B1B] to-[#7F1D1D]"
                      : "bg-[#27272A]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 text-[10px] font-semibold uppercase tracking-wider text-white/75">
                    <span>
                      {BRAND_CONFIG.name} / {String(idx + 1).padStart(2, "0")}
                    </span>
                    {book.isStarter && (
                      <span className="px-1.5 py-0.5 rounded bg-white/20 text-[9px] text-white">
                        Starter
                      </span>
                    )}
                  </div>
                  <div>
                    <div className="font-heading font-bold text-sm leading-snug line-clamp-3">
                      {book.title}
                    </div>
                    <div className="mt-1.5 w-6 h-0.5 bg-[#EF4444] rounded-full" />
                  </div>
                </div>
              );

              return (
                <Card
                  key={book.id}
                  padding="sm"
                  className="flex flex-col justify-between space-y-3"
                >
                  <div className="space-y-2.5">
                    {isLockedBook ? (
                      coverVisual
                    ) : (
                      <Link href={readHref} className="block group">
                        {coverVisual}
                      </Link>
                    )}

                    <div className="space-y-1">
                      {isLockedBook ? (
                        <h2 className="font-heading font-bold text-sm text-zinc-900 line-clamp-2 leading-snug">
                          {book.title}
                        </h2>
                      ) : (
                        <Link
                          href={readHref}
                          className="font-heading font-bold text-sm text-zinc-900 hover:text-[#991B1B] line-clamp-2 leading-snug min-h-[44px] flex items-center transition"
                        >
                          {book.title}
                        </Link>
                      )}
                      <p className="text-xs text-zinc-500 line-clamp-2 leading-relaxed">
                        {book.synopsis}
                      </p>
                      <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-500 pt-0.5">
                        <span className="inline-flex items-center gap-1">
                          <Eye className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                          <span className="font-mono tabular-nums">
                            {formatCompactCount(book.uniqueReaders ?? 0)}
                          </span>
                        </span>
                        {lastPage > 1 && !isLockedBook && (
                          <span className="font-mono text-[#991B1B] font-semibold tabular-nums">
                            Hal {lastPage}/{book.pageCount || "?"}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {isLockedBook ? (
                    isUnpaidMember ? (
                      <Link
                        href="/dashboard?tab=deposit"
                        className="inline-flex items-center justify-center w-full min-h-[44px] px-3 py-2 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-zinc-700 border border-[#E5E7EB] text-xs font-semibold text-center transition"
                      >
                        {book.isStarter
                          ? "Masa starter berakhir · Aktivasi"
                          : "Aktivasi untuk membuka"}
                      </Link>
                    ) : (
                      <Badge
                        tone="netral"
                        withLockIcon
                        className="w-full min-h-[44px] justify-center py-2 text-center whitespace-normal"
                      >
                        Terkunci · Fase {book.grantedPhase ?? selectedPhase}
                      </Badge>
                    )
                  ) : (
                    <div className="space-y-2">
                      <Link
                        href={readHref}
                        className="inline-flex items-center justify-center w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-red-50 hover:bg-red-100 active:bg-red-200/70 text-[#991B1B] border border-red-100 text-xs font-semibold transition"
                      >
                        {pct >= 80
                          ? "Baca Lagi"
                          : lastPage > 1
                          ? "Lanjutkan Membaca"
                          : "Baca"}
                      </Link>
                      {!isAdminView &&
                        (book.isShareable ? (
                          <button
                            type="button"
                            onClick={() => {
                              setShareBook(book);
                              setGeneratedShareUrl(null);
                            }}
                            className="inline-flex items-center justify-center gap-1.5 w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#E5E7EB] bg-white hover:bg-zinc-50 text-zinc-700 text-xs font-semibold transition"
                          >
                            <Share2 className="w-3.5 h-3.5" />
                            {book.activePreviewLink
                              ? `Kelola Pratinjau (${book.activePreviewLink.viewsCount}x dilihat)`
                              : "Bagikan Pratinjau"}
                          </button>
                        ) : (
                          <div className="text-[11px] text-zinc-400 text-center px-1">
                            Belum diizinkan admin untuk dibagikan
                          </div>
                        ))}
                    </div>
                  )}
                </Card>
              );
            })}
          </div>
        )}
      </div>

      <ActionToast
        message={toastMsg || null}
        type={toastType}
        onDone={() => setToastMsg("")}
      />

      {shareBook && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Bagikan pratinjau ${shareBook.title}`}
          className="fixed inset-0 z-[70] flex items-end md:items-center justify-center bg-black/55 backdrop-blur-[2px] p-0 md:p-4"
        >
          <div className="w-full md:max-w-lg max-h-[92dvh] overflow-y-auto bg-white rounded-t-3xl md:rounded-2xl border border-zinc-200 shadow-2xl p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#991B1B]">
                  PRATINJAU TERBATAS ({shareBook.previewMaxPages || 1} HALAMAN)
                </div>
                <h2 className="font-heading font-bold text-base text-zinc-900 mt-0.5">
                  {shareBook.title}
                </h2>
              </div>
              <button
                type="button"
                aria-label="Tutup modal bagikan pratinjau"
                onClick={() => setShareBook(null)}
                className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-full text-zinc-400 hover:bg-zinc-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-zinc-600 leading-relaxed">
              Penerima dapat membaca maksimal{" "}
              <strong>{shareBook.previewMaxPages || 1} halaman pertama</strong>{" "}
              ber-watermark tanpa login selama 7 hari, lalu diarahkan mendaftar
              melalui tautan referral Anda.
            </p>

            {shareBook.activePreviewLink && (
              <div className="rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] p-3.5 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-zinc-800">
                    Tautan Aktif Saat Ini
                  </span>
                  <Badge tone="aktif">
                    Sisa {shareBook.activePreviewLink.remainingDays} hari
                  </Badge>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 text-center">
                  <div className="rounded-lg bg-white border border-zinc-200 p-2">
                    <div className="text-[10px] text-zinc-500">Dilihat</div>
                    <div className="font-mono font-bold text-sm text-zinc-900">
                      {shareBook.activePreviewLink.viewsCount}
                    </div>
                  </div>
                  <div className="rounded-lg bg-white border border-zinc-200 p-2">
                    <div className="text-[10px] text-zinc-500">Hal. Terjauh</div>
                    <div className="font-mono font-bold text-sm text-zinc-900">
                      {shareBook.activePreviewLink.maxPageSeen}
                    </div>
                  </div>
                  <div className="rounded-lg bg-white border border-zinc-200 p-2">
                    <div className="text-[10px] text-zinc-500">Klik CTA</div>
                    <div className="font-mono font-bold text-sm text-zinc-900">
                      {shareBook.activePreviewLink.ctaClickCount}
                    </div>
                  </div>
                  <div className="rounded-lg bg-white border border-zinc-200 p-2">
                    <div className="text-[10px] text-zinc-500">Daftar</div>
                    <div className="font-mono font-bold text-sm text-[#991B1B]">
                      {shareBook.activePreviewLink.registrationsCount ?? 0}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {generatedShareUrl && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 space-y-2.5">
                <div className="text-xs font-bold text-emerald-900">
                  Tautan Pratinjau Siap Dibagikan (Berlaku 7 Hari)
                </div>
                <div className="rounded-lg bg-white border border-emerald-200 px-3 py-2 font-mono text-[11px] text-zinc-800 break-all">
                  {generatedShareUrl}
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(generatedShareUrl);
                        setToastType("success");
                        setToastMsg("Tautan pratinjau disalin.");
                      } catch {
                        setToastType("error");
                        setToastMsg("Gagal menyalin tautan.");
                      }
                    }}
                  >
                    <Copy className="w-3.5 h-3.5" />
                    Salin Tautan
                  </Button>
                  <a
                    href={`https://wa.me/?text=${encodeURIComponent(
                      `Halo, saya ingin berbagi pratinjau eBook "${shareBook.title}" di ${BRAND_CONFIG.name} (${shareBook.previewMaxPages || 1} halaman pertama gratis):\n${generatedShareUrl}`
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    Bagikan WhatsApp
                  </a>
                </div>
              </div>
            )}

            <div className="flex flex-wrap gap-2 pt-1">
              <Button
                fullWidth={!shareBook.activePreviewLink}
                disabled={shareSubmitting}
                onClick={async () => {
                  setShareSubmitting(true);
                  try {
                    const r = await fetch(`/api/ebooks/${shareBook.id}/preview-link`, {
                      method: "POST",
                    });
                    const d = await r.json().catch(() => ({}));
                    if (!r.ok || !d.previewPath) {
                      setToastType("error");
                      setToastMsg(d.error || "Gagal membuat tautan pratinjau.");
                      return;
                    }
                    const full = `${window.location.origin}${d.previewPath}`;
                    setGeneratedShareUrl(full);
                    setToastType("success");
                    setToastMsg("Tautan pratinjau baru dibuat (tautan lama dicabut).");
                    await loadCatalog();
                  } finally {
                    setShareSubmitting(false);
                  }
                }}
              >
                <Share2 className="w-4 h-4" />
                {shareBook.activePreviewLink
                  ? "Buat Tautan Baru (Ganti Lama)"
                  : "Buat Tautan Pratinjau 7 Hari"}
              </Button>

              {shareBook.activePreviewLink && (
                <Button
                  variant="danger"
                  disabled={shareSubmitting}
                  onClick={async () => {
                    setShareSubmitting(true);
                    try {
                      const r = await fetch(`/api/ebooks/${shareBook.id}/preview-link`, {
                        method: "DELETE",
                      });
                      if (r.ok) {
                        setGeneratedShareUrl(null);
                        setToastType("success");
                        setToastMsg("Tautan pratinjau telah dicabut.");
                        await loadCatalog();
                        setShareBook(null);
                      }
                    } finally {
                      setShareSubmitting(false);
                    }
                  }}
                >
                  <Trash2 className="w-4 h-4" />
                  Cabut Tautan
                </Button>
              )}
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
