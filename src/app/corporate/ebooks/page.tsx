"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, BookOpen, RefreshCw, Sparkles, Upload } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { Card, StatCard } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { FormField, inputBaseClass } from "@/components/ui/FormField";
import { StatusBanner } from "@/components/ui/StatusBanner";
import { EmptyState } from "@/components/ui/EmptyState";
import { SkeletonCard } from "@/components/ui/SkeletonCard";
import { ActionToast } from "@/components/ActionToast";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { buildEbookSynopsis, formatEbookTitle } from "@/lib/ebook-meta";
import { normalizeUserErrorMessage } from "@/lib/error-messages";

interface AdminEbookItem {
  id: string;
  title: string;
  synopsis: string;
  isActive: boolean;
  isStarter: boolean;
  isShareable?: boolean;
  coverUrl?: string | null;
  pageCount: number;
  previewMaxPages?: number;
  processStatus: "PROCESSING" | "READY" | "FAILED";
  processError?: string | null;
  uniqueReaders?: number;
  shareSummary?: {
    linksCount: number;
    viewsCount: number;
    ctaClickCount: number;
    registrationsCount?: number;
  };
}

interface RankingRow {
  id: string;
  title: string;
  isStarter: boolean;
  coverUrl?: string | null;
  uniqueReaders: number;
  sessions: number;
  avgPercent: number;
  completionRate: number;
  lastReadAt: string | null;
}

export default function CorporateEbooksPage() {
  const [role, setRole] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [ebooks, setEbooks] = useState<AdminEbookItem[]>([]);
  const [toast, setToast] = useState<{ msg: string; type: "success" | "error" } | null>(null);

  // Filter katalog admin
  const [catalogSearch, setCatalogSearch] = useState("");
  const [catalogFilter, setCatalogFilter] = useState<
    "ALL" | "ACTIVE" | "INACTIVE" | "STARTER" | "PROCESSING" | "FAILED"
  >("ALL");

  // Confirm dialog for toggle active / starter
  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    title: string;
    description: string;
    confirmLabel: string;
    variant: "primary" | "danger";
    onConfirm: () => Promise<void>;
  } | null>(null);

  // Ranking state
  const [period, setPeriod] = useState<"7d" | "30d" | "all">("30d");
  const [segment, setSegment] = useState<"ALL" | "STARTER" | "ACTIVE">("ALL");
  const [ranking, setRanking] = useState<RankingRow[]>([]);
  const [highlights, setHighlights] = useState<{
    topByReaders: RankingRow | null;
    topByCompletion: RankingRow | null;
  }>({ topByReaders: null, topByCompletion: null });

  // Upload form state
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreview, setCoverPreview] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [synopsis, setSynopsis] = useState("");
  const [titleDirty, setTitleDirty] = useState(false);
  const [synopsisDirty, setSynopsisDirty] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");

  const loadEbooks = useCallback(async () => {
    const res = await fetch("/api/ebooks");
    if (res.status === 401) {
      window.location.href = "/login";
      return;
    }
    if (!res.ok) {
      throw new Error("Gagal memuat daftar eBook.");
    }
    const data = await res.json();
    setEbooks(data.ebooks || []);
  }, []);

  const loadRanking = useCallback(
    async (p = period, s = segment) => {
      const res = await fetch(
        `/api/corporate/ebooks/ranking?period=${p}&segment=${s}`
      );
      if (res.ok) {
        const data = await res.json();
        setRanking(data.ranking || []);
        setHighlights(
          data.highlights || { topByReaders: null, topByCompletion: null }
        );
      }
    },
    [period, segment]
  );

  const initPage = useCallback(async () => {
    setLoadError(null);
    try {
      const r = await fetch("/api/corporate/overview");
      if (r.status === 401 || r.status === 403) {
        window.location.href = "/login";
        return;
      }
      if (!r.ok) {
        setLoadError("Gagal memeriksa akses halaman eBook admin.");
        return;
      }
      const ov = await r.json();
      setRole(ov.role || null);
      if (ov.role === "ADMIN_MEMBER" || ov.role === "DEVELOPER") {
        await Promise.all([loadEbooks(), loadRanking("30d", "ALL")]);
      }
    } catch {
      setLoadError("Koneksi bermasalah saat memuat data eBook admin.");
    } finally {
      setLoading(false);
    }
  }, [loadEbooks, loadRanking]);

  useEffect(() => {
    void initPage();
  }, [initPage]);

  useEffect(() => {
    if (role === "ADMIN_MEMBER" || role === "DEVELOPER") {
      void loadRanking(period, segment);
    }
  }, [period, segment, role, loadRanking]);

  // Lighter polling (6s) only when visible & at least one ebook is PROCESSING
  useEffect(() => {
    const hasProcessing = ebooks.some((e) => e.processStatus === "PROCESSING");
    if (!hasProcessing) return;
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") {
        void loadEbooks().catch(() => null);
      }
    }, 6000);
    return () => clearInterval(timer);
  }, [ebooks, loadEbooks]);

  useEffect(() => {
    if (!coverFile) {
      setCoverPreview(null);
      return;
    }
    const url = URL.createObjectURL(coverFile);
    setCoverPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [coverFile]);

  function handlePdfSelect(file: File | null) {
    setPdfFile(file);
    setFormError("");
    if (!file) return;

    const autoTitle = formatEbookTitle(file.name);
    if (!titleDirty) {
      setTitle(autoTitle);
    }
    if (!synopsisDirty) {
      setSynopsis(buildEbookSynopsis(titleDirty && title.trim() ? title : autoTitle));
    }
  }

  function handleRegenerateMeta() {
    if (!pdfFile) return;
    const autoTitle = formatEbookTitle(pdfFile.name);
    setTitle(autoTitle);
    setSynopsis(buildEbookSynopsis(autoTitle));
    setTitleDirty(false);
    setSynopsisDirty(false);
  }

  async function handleUpload(e: React.FormEvent) {
    e.preventDefault();
    setFormError("");

    if (!pdfFile || !coverFile) {
      setFormError("Pilih file PDF dan gambar cover terlebih dahulu.");
      return;
    }
    if (!title.trim() || !synopsis.trim()) {
      setFormError("Judul dan sinopsis wajib diisi.");
      return;
    }

    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append("title", title.trim());
      fd.append("synopsis", synopsis.trim());
      fd.append("pdf", pdfFile);
      fd.append("cover", coverFile);

      const res = await fetch("/api/ebooks", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) {
        setFormError(data.error || "Gagal mengunggah eBook.");
        return;
      }

      setToast({
        msg: `eBook "${title.trim()}" berhasil diunggah dan sedang dikonversi otomatis ke format baca.`,
        type: "success",
      });
      setPdfFile(null);
      setCoverFile(null);
      setTitle("");
      setSynopsis("");
      setTitleDirty(false);
      setSynopsisDirty(false);
      await loadEbooks();
    } catch {
      setFormError("Terjadi gangguan koneksi saat mengunggah.");
    } finally {
      setSubmitting(false);
    }
  }

  async function executeAdminAction(
    id: string,
    action: "TOGGLE_ACTIVE" | "TOGGLE_STARTER" | "TOGGLE_SHAREABLE" | "RETRY_CONVERT"
  ) {
    const target = ebooks.find((item) => item.id === id);
    const bookTitle = target?.title ? `"${target.title}"` : "eBook ini";

    const res = await fetch(`/api/ebooks/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    });
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) {
      setToast({
        msg: normalizeUserErrorMessage(
          data.error,
          `Gagal memperbarui ${bookTitle}. Muat ulang daftar lalu coba lagi.`
        ),
        type: "error",
      });
      return;
    }

    let successMsg = `Status eBook ${bookTitle} berhasil diperbarui.`;
    if (action === "RETRY_CONVERT") {
      successMsg = `Konversi ulang eBook ${bookTitle} sedang diproses otomatis.`;
    } else if (action === "TOGGLE_STARTER") {
      const nextStarter = target ? !target.isStarter : true;
      successMsg = nextStarter
        ? `eBook ${bookTitle} ditandai sebagai eBook Starter.`
        : `eBook ${bookTitle} dilepas dari daftar eBook Starter.`;
    } else if (action === "TOGGLE_ACTIVE") {
      const nextActive = target ? !target.isActive : true;
      successMsg = nextActive
        ? `eBook ${bookTitle} kini berstatus Aktif di katalog.`
        : `eBook ${bookTitle} kini berstatus Nonaktif dari katalog.`;
    } else if (action === "TOGGLE_SHAREABLE") {
      const nextShareable = target ? !target.isShareable : true;
      successMsg = nextShareable
        ? `Pratinjau terbatas eBook ${bookTitle} kini diizinkan untuk dibagikan member.`
        : `Izin bagikan pratinjau eBook ${bookTitle} telah dimatikan.`;
    }

    setToast({
      msg: successMsg,
      type: "success",
    });
    await loadEbooks();
  }

  if (loading) {
    return (
      <AppShell role={role || "ADMIN_MEMBER"} activeSection="corporate" breadcrumb="Kelola eBook">
        <SkeletonCard title="Memuat manajemen eBook" rows={4} />
      </AppShell>
    );
  }

  if (loadError) {
    return (
      <AppShell role={role || "ADMIN_MEMBER"} activeSection="corporate" breadcrumb="Kelola eBook">
        <Card padding="lg" className="max-w-md mx-auto my-8 space-y-4">
          <StatusBanner tone="error" title="Gagal memuat" description={loadError} />
          <Button
            fullWidth
            onClick={() => {
              setLoading(true);
              void initPage();
            }}
          >
            Coba lagi
          </Button>
        </Card>
      </AppShell>
    );
  }

  if (role !== "ADMIN_MEMBER" && role !== "DEVELOPER") {
    return (
      <AppShell role={role || "MEMBER"} activeSection="corporate" breadcrumb="Akses terbatas">
        <Card padding="lg" className="max-w-md mx-auto text-center space-y-3">
          <div className="font-heading font-bold text-lg text-zinc-900">
            Akses Khusus Admin &amp; Developer
          </div>
          <p className="text-xs text-zinc-500">
            Anda tidak memiliki izin untuk mengakses halaman upload eBook.
          </p>
          <Link
            href="/dashboard"
            className="inline-flex items-center justify-center min-h-[44px] px-5 py-2.5 rounded-xl bg-[#DC2626] text-white text-sm font-semibold"
          >
            Kembali ke Beranda
          </Link>
        </Card>
      </AppShell>
    );
  }

  const starterCount = ebooks.filter((e) => e.isStarter).length;
  const activeCount = ebooks.filter((e) => e.isActive).length;
  const inactiveCount = ebooks.filter(
    (e) => !e.isActive && e.processStatus === "READY"
  ).length;
  const failedCount = ebooks.filter((e) => e.processStatus === "FAILED").length;
  const totalReaders = ebooks.reduce((s, e) => s + (e.uniqueReaders ?? 0), 0);

  const cSearchLow = catalogSearch.trim().toLowerCase();
  const filteredCatalog = ebooks.filter((b) => {
    if (catalogFilter === "ACTIVE" && !b.isActive) return false;
    if (catalogFilter === "INACTIVE" && (b.isActive || b.processStatus !== "READY"))
      return false;
    if (catalogFilter === "STARTER" && !b.isStarter) return false;
    if (catalogFilter === "PROCESSING" && b.processStatus !== "PROCESSING")
      return false;
    if (catalogFilter === "FAILED" && b.processStatus !== "FAILED") return false;
    if (cSearchLow && !b.title.toLowerCase().includes(cSearchLow)) return false;
    return true;
  });

  return (
    <AppShell role={role} activeSection="corporate" breadcrumb="Kelola & Upload eBook">
      <ActionToast
        message={toast?.msg || null}
        type={toast?.type || "success"}
        onDone={() => setToast(null)}
      />

      <div className="space-y-6 animate-bottom-up">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <Link
              href="/corporate"
              className="inline-flex items-center gap-1.5 min-h-[44px] text-xs font-semibold text-[#991B1B] hover:underline mb-1"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Kembali ke Panel Korporat
            </Link>
            <h1 className="font-heading text-2xl md:text-3xl font-extrabold text-zinc-900">
              Upload, Starter &amp; Ranking eBook
            </h1>
            <p className="text-sm text-zinc-500 mt-1">
              Kelola katalog, tentukan maksimal 2 eBook Starter akun non-aktif,
              dan pantau ranking pembaca agregat.
            </p>
          </div>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              void loadEbooks().catch(() => null);
              void loadRanking(period, segment);
            }}
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh data
          </Button>
        </div>

        {/* ADMIN EBOOK SUMMARY KPI */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <StatCard label="Aktif / Nonaktif" value={`${activeCount} / ${inactiveCount}`} subtitle={`Total ${ebooks.length} judul`} />
          <StatCard label="Starter Non-Aktif" value={`${starterCount}/2`} subtitle="Maksimal 2 judul" />
          <StatCard label="Gagal Convert" value={failedCount} subtitle="Perlu konversi ulang" />
          <StatCard label="Akumulasi Pembaca" value={totalReaders} subtitle="Total pembaca unik per judul" />
        </div>

        <div className="grid md:grid-cols-12 gap-5 items-start">
          {/* UPLOAD FORM */}
          <Card padding="lg" className="md:col-span-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-heading text-lg font-bold text-zinc-900">
                Upload eBook Baru
              </h2>
              {pdfFile && (
                <button
                  type="button"
                  onClick={handleRegenerateMeta}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#991B1B] hover:underline"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Generate ulang
                </button>
              )}
            </div>

            {formError && <StatusBanner tone="error" description={formError} />}

            <form onSubmit={handleUpload} className="space-y-4">
              <FormField
                label="File PDF eBook (Wajib, maks. 25 MB)"
                htmlFor="ebook-pdf"
              >
                <label
                  htmlFor="ebook-pdf"
                  className="flex flex-col items-center justify-center rounded-xl border border-dashed border-zinc-300 bg-[#FAFAFA] p-4 text-center cursor-pointer hover:border-[#DC2626] transition"
                >
                  <Upload className="w-5 h-5 text-[#991B1B] mb-1.5" />
                  <span className="text-xs font-semibold text-zinc-800 truncate max-w-full">
                    {pdfFile ? pdfFile.name : "Pilih file PDF dari komputer"}
                  </span>
                  <span className="text-[11px] text-zinc-500 mt-0.5 font-mono">
                    {pdfFile
                      ? `${(pdfFile.size / 1024 / 1024).toFixed(2)} MB`
                      : "Format .pdf, maks. 25 MB"}
                  </span>
                  <input
                    id="ebook-pdf"
                    type="file"
                    accept="application/pdf,.pdf"
                    className="hidden"
                    onChange={(e) => handlePdfSelect(e.target.files?.[0] || null)}
                  />
                </label>
              </FormField>

              <FormField
                label="Gambar Cover (Wajib: PNG / JPG / WebP, maks. 15 MB)"
                htmlFor="ebook-cover"
              >
                <div className="flex items-start gap-3">
                  {coverPreview ? (
                    <img
                      src={coverPreview}
                      alt="Pratinjau cover"
                      className="w-16 h-22 object-cover rounded-lg border border-[#E5E7EB] shrink-0"
                    />
                  ) : (
                    <div className="w-16 h-22 rounded-lg border border-[#E5E7EB] bg-zinc-100 flex items-center justify-center text-[10px] text-zinc-400 shrink-0">
                      Cover
                    </div>
                  )}
                  <label
                    htmlFor="ebook-cover"
                    className="flex-1 flex flex-col justify-center rounded-xl border border-dashed border-zinc-300 bg-[#FAFAFA] p-3 cursor-pointer hover:border-[#DC2626] transition min-h-[84px]"
                  >
                    <span className="text-xs font-semibold text-zinc-800 truncate">
                      {coverFile ? coverFile.name : "Pilih gambar cover"}
                    </span>
                    <span className="text-[11px] text-zinc-500 mt-0.5">
                      Otomatis dikompresi menjadi thumbnail WebP 480px
                    </span>
                    <input
                      id="ebook-cover"
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={(e) => setCoverFile(e.target.files?.[0] || null)}
                    />
                  </label>
                </div>
              </FormField>

              <FormField
                label="Judul eBook"
                htmlFor="ebook-title"
                hint="Terisi otomatis dari nama PDF dan dapat diedit sebelum upload."
              >
                <input
                  id="ebook-title"
                  type="text"
                  required
                  maxLength={160}
                  value={title}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    setTitleDirty(true);
                  }}
                  placeholder="Judul eBook"
                  className={inputBaseClass}
                />
              </FormField>

              <FormField label="Sinopsis" htmlFor="ebook-synopsis">
                <textarea
                  id="ebook-synopsis"
                  required
                  rows={3}
                  maxLength={1000}
                  value={synopsis}
                  onChange={(e) => {
                    setSynopsis(e.target.value);
                    setSynopsisDirty(true);
                  }}
                  placeholder="Sinopsis singkat materi eBook..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5E7EB] bg-white text-sm text-zinc-900 focus:outline-none focus:ring-2 focus:ring-[#DC2626]/20 focus:border-[#DC2626]"
                />
              </FormField>

              <Button type="submit" fullWidth loading={submitting}>
                {submitting ? "Mengunggah..." : "Upload & Convert Otomatis"}
              </Button>
            </form>
          </Card>

          {/* ADMIN EBOOK LIST + SEARCH & FILTER */}
          <Card padding="lg" className="md:col-span-7 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h2 className="font-heading text-lg font-bold text-zinc-900">
                Daftar Katalog ({filteredCatalog.length})
              </h2>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  aria-label="Cari judul eBook di katalog"
                  value={catalogSearch}
                  onChange={(e) => setCatalogSearch(e.target.value)}
                  placeholder="Cari judul..."
                  className={inputBaseClass}
                />
                <select
                  value={catalogFilter}
                  onChange={(e) =>
                    setCatalogFilter(
                      e.target.value as typeof catalogFilter
                    )
                  }
                  aria-label="Filter status eBook"
                  className={inputBaseClass}
                >
                  <option value="ALL">Semua</option>
                  <option value="ACTIVE">Aktif</option>
                  <option value="INACTIVE">Nonaktif</option>
                  <option value="STARTER">Starter</option>
                  <option value="PROCESSING">Diproses</option>
                  <option value="FAILED">Gagal</option>
                </select>
              </div>
            </div>

            {filteredCatalog.length === 0 ? (
              <EmptyState
                icon={<BookOpen className="w-5 h-5" />}
                title="Tidak ada eBook cocok"
                description="Unggah PDF baru atau ubah filter pencarian."
              />
            ) : (
              <div className="space-y-3 max-h-[640px] overflow-y-auto pr-1">
                {filteredCatalog.map((book) => (
                  <div
                    key={book.id}
                    className="p-3.5 rounded-xl bg-[#FAFAFA] border border-[#E5E7EB] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      {book.coverUrl ? (
                        <img
                          src={book.coverUrl}
                          alt={book.title}
                          loading="lazy"
                          className="w-12 h-16 object-cover rounded-lg border border-[#E5E7EB] shrink-0 bg-white"
                        />
                      ) : (
                        <div className="w-12 h-16 rounded-lg bg-[#7F1D1D] text-white flex items-center justify-center text-[10px] font-bold shrink-0">
                          PDF
                        </div>
                      )}
                      <div className="min-w-0 space-y-1">
                        <div className="font-heading font-bold text-sm text-zinc-900 truncate">
                          {book.title}
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {book.processStatus === "PROCESSING" ? (
                            <Badge tone="menunggu">Diproses</Badge>
                          ) : book.processStatus === "FAILED" ? (
                            <Badge tone="ditolak">Gagal</Badge>
                          ) : book.isActive ? (
                            <Badge tone="aktif">Aktif</Badge>
                          ) : (
                            <Badge tone="netral">Nonaktif</Badge>
                          )}
                          {book.isStarter && <Badge tone="tahap">Starter</Badge>}
                          <Badge tone={book.isShareable ? "aktif" : "netral"}>
                            {book.isShareable ? "Boleh Dibagikan" : "Pratinjau Terkunci"}
                          </Badge>
                          <span className="text-[11px] font-mono text-zinc-500 tabular-nums">
                            {book.pageCount > 0 ? `${book.pageCount} hal` : "Menunggu"}
                          </span>
                          {book.shareSummary && book.shareSummary.linksCount > 0 && (
                            <span className="text-[11px] text-zinc-500">
                              · {book.shareSummary.linksCount} tautan · {book.shareSummary.viewsCount} dilihat · {book.shareSummary.ctaClickCount} CTA · {book.shareSummary.registrationsCount ?? 0} daftar
                            </span>
                          )}
                        </div>
                        {book.processStatus === "FAILED" && book.processError && (
                          <div className="text-[11px] text-[#DC2626]">
                            {book.processError}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {book.processStatus === "FAILED" && (
                        <Button
                          size="sm"
                          variant="primary"
                          onClick={() =>
                            void executeAdminAction(book.id, "RETRY_CONVERT")
                          }
                        >
                          Coba convert lagi
                        </Button>
                      )}
                      {book.processStatus === "READY" && (
                        <>
                          <Button
                            size="sm"
                            variant={book.isStarter ? "primary" : "soft"}
                            onClick={() =>
                              setConfirmState({
                                open: true,
                                title: book.isStarter
                                  ? `Lepas Starter "${book.title}"?`
                                  : `Jadikan "${book.title}" eBook Starter?`,
                                description: book.isStarter
                                  ? "eBook ini tidak lagi dapat dibaca oleh akun non-aktif."
                                  : "Akun non-aktif (dalam 30 hari) akan dapat membaca eBook ini. Maksimal 2 Starter aktif.",
                                confirmLabel: book.isStarter
                                  ? "Lepas Starter"
                                  : "Jadikan Starter",
                                variant: "primary",
                                onConfirm: async () => {
                                  setConfirmState(null);
                                  await executeAdminAction(
                                    book.id,
                                    "TOGGLE_STARTER"
                                  );
                                },
                              })
                            }
                          >
                            {book.isStarter ? "Lepas Starter" : "Jadikan Starter"}
                          </Button>
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() =>
                              setConfirmState({
                                open: true,
                                title: book.isActive
                                  ? `Nonaktifkan "${book.title}"?`
                                  : `Aktifkan "${book.title}"?`,
                                description: book.isActive
                                  ? "eBook yang dinonaktifkan tidak akan dialokasikan ke member baru dan status Starter-nya dilepas."
                                  : "eBook akan tersedia untuk alokasi katalog member.",
                                confirmLabel: book.isActive
                                  ? "Nonaktifkan"
                                  : "Aktifkan",
                                variant: book.isActive ? "danger" : "primary",
                                onConfirm: async () => {
                                  setConfirmState(null);
                                  await executeAdminAction(
                                    book.id,
                                    "TOGGLE_ACTIVE"
                                  );
                                },
                              })
                            }
                          >
                            {book.isActive ? "Nonaktifkan" : "Aktifkan"}
                          </Button>
                          <Button
                            size="sm"
                            variant={book.isShareable ? "primary" : "soft"}
                            onClick={() =>
                              setConfirmState({
                                open: true,
                                title: book.isShareable
                                  ? `Matikan Izin Bagikan "${book.title}"?`
                                  : `Izinkan Bagikan Pratinjau "${book.title}"?`,
                                description: book.isShareable
                                  ? "Seluruh tautan pratinjau publik untuk eBook ini akan langsung berhenti dapat diakses."
                                  : `Member yang berhak akan dapat membagikan pratinjau terbatas (${book.previewMaxPages || 1} halaman pertama) selama 7 hari.`,
                                confirmLabel: book.isShareable
                                  ? "Matikan Bagikan"
                                  : "Izinkan Bagikan",
                                variant: book.isShareable ? "danger" : "primary",
                                onConfirm: async () => {
                                  setConfirmState(null);
                                  await executeAdminAction(
                                    book.id,
                                    "TOGGLE_SHAREABLE"
                                  );
                                },
                              })
                            }
                          >
                            {book.isShareable ? "Matikan Bagikan" : "Izinkan Bagikan"}
                          </Button>
                          <Link
                            href={`/ebooks/${book.id}/read`}
                            className="inline-flex items-center justify-center min-h-[38px] px-3 py-1.5 rounded-xl border border-[#E5E7EB] bg-white hover:bg-zinc-50 text-zinc-800 text-xs font-semibold transition"
                          >
                            Baca
                          </Link>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>

        {/* AGGREGATE READER RANKING */}
        <Card padding="lg" className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h2 className="font-heading text-lg font-bold text-zinc-900">
                Ranking Pembaca eBook (Agregat)
              </h2>
              <p className="text-xs text-zinc-500">
                Statistik anonim tanpa daftar nama pembaca. Admin/developer
                tidak ikut dihitung.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <select
                value={period}
                onChange={(e) =>
                  setPeriod(e.target.value as "7d" | "30d" | "all")
                }
                aria-label="Filter periode ranking"
                className={inputBaseClass}
              >
                <option value="7d">7 hari terakhir</option>
                <option value="30d">30 hari terakhir</option>
                <option value="all">Sepanjang waktu</option>
              </select>

              <select
                value={segment}
                onChange={(e) =>
                  setSegment(e.target.value as "ALL" | "STARTER" | "ACTIVE")
                }
                aria-label="Filter segmen pembaca"
                className={inputBaseClass}
              >
                <option value="ALL">Semua segmen</option>
                <option value="STARTER">Starter (Non-aktif)</option>
                <option value="ACTIVE">Member aktif</option>
              </select>
            </div>
          </div>

          {/* 2 HIGHLIGHTS */}
          <div className="grid sm:grid-cols-2 gap-3">
            <div className="rounded-xl bg-[#FAFAFA] border border-[#E5E7EB] p-3.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#991B1B]">
                eBook Teratas Periode Ini
              </div>
              <div className="font-heading font-bold text-sm text-zinc-900 mt-1 truncate">
                {highlights.topByReaders
                  ? highlights.topByReaders.title
                  : "Belum ada data baca"}
              </div>
              <div className="text-xs text-zinc-500 mt-0.5 font-mono tabular-nums">
                {highlights.topByReaders
                  ? `${highlights.topByReaders.uniqueReaders} pembaca unik · ${highlights.topByReaders.sessions} sesi`
                  : "—"}
              </div>
            </div>

            <div className="rounded-xl bg-[#FAFAFA] border border-[#E5E7EB] p-3.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#991B1B]">
                Ketamatan Tertinggi (&ge;80%)
              </div>
              <div className="font-heading font-bold text-sm text-zinc-900 mt-1 truncate">
                {highlights.topByCompletion
                  ? highlights.topByCompletion.title
                  : "Belum ada data baca"}
              </div>
              <div className="text-xs text-zinc-500 mt-0.5 font-mono tabular-nums">
                {highlights.topByCompletion
                  ? `${highlights.topByCompletion.completionRate}% tamat · rata-rata ${highlights.topByCompletion.avgPercent}%`
                  : "—"}
              </div>
            </div>
          </div>

          {/* MOBILE RANKING CARDS */}
          <div className="space-y-2.5 md:hidden">
            {ranking.map((row, idx) => (
              <div
                key={row.id}
                className="p-3.5 rounded-xl bg-[#FAFAFA] border border-[#E5E7EB] space-y-2 text-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="font-mono font-bold text-[#991B1B] shrink-0">
                      #{idx + 1}
                    </span>
                    <span className="font-semibold text-zinc-900 truncate">
                      {row.title}
                    </span>
                  </div>
                  {row.isStarter && <Badge tone="tahap">Starter</Badge>}
                </div>
                <div className="grid grid-cols-3 gap-2 text-[11px] font-mono tabular-nums text-zinc-600">
                  <div>Unik: {row.uniqueReaders}</div>
                  <div>Sesi: {row.sessions}</div>
                  <div>Tamat: {row.completionRate}%</div>
                </div>
              </div>
            ))}
          </div>

          {/* DESKTOP RANKING TABLE */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E5E7EB] text-zinc-500">
                  <th className="py-2.5 px-3 font-semibold">#</th>
                  <th className="py-2.5 px-3 font-semibold">eBook</th>
                  <th className="py-2.5 px-3 font-semibold text-right">
                    Pembaca Unik
                  </th>
                  <th className="py-2.5 px-3 font-semibold text-right">
                    Sesi Baca
                  </th>
                  <th className="py-2.5 px-3 font-semibold text-right">
                    Rata-rata Hal
                  </th>
                  <th className="py-2.5 px-3 font-semibold text-right">
                    Tamat (&ge;80%)
                  </th>
                  <th className="py-2.5 px-3 font-semibold text-right">
                    Terakhir Dibaca
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {ranking.map((row, idx) => (
                  <tr key={row.id} className="hover:bg-zinc-50/70">
                    <td className="py-3 px-3 font-mono font-bold text-[#991B1B]">
                      {idx + 1}
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        {row.coverUrl ? (
                          <img
                            src={row.coverUrl}
                            alt={row.title}
                            loading="lazy"
                            className="w-8 h-10 object-cover rounded border border-[#E5E7EB] shrink-0"
                          />
                        ) : (
                          <div className="w-8 h-10 rounded bg-zinc-200 shrink-0" />
                        )}
                        <span className="font-semibold text-zinc-900 truncate max-w-xs">
                          {row.title}
                        </span>
                        {row.isStarter && <Badge tone="tahap">Starter</Badge>}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-right font-mono font-bold text-zinc-900 tabular-nums">
                      {row.uniqueReaders}
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-zinc-700 tabular-nums">
                      {row.sessions}
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-zinc-700 tabular-nums">
                      {row.avgPercent}%
                    </td>
                    <td className="py-3 px-3 text-right font-mono font-semibold text-emerald-700 tabular-nums">
                      {row.completionRate}%
                    </td>
                    <td className="py-3 px-3 text-right text-zinc-500 tabular-nums">
                      {row.lastReadAt
                        ? new Date(row.lastReadAt).toLocaleDateString("id-ID", {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                          })
                        : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      {confirmState && (
        <ConfirmDialog
          open={confirmState.open}
          title={confirmState.title}
          description={confirmState.description}
          confirmLabel={confirmState.confirmLabel}
          variant={confirmState.variant}
          onCancel={() => setConfirmState(null)}
          onConfirm={confirmState.onConfirm}
        />
      )}
    </AppShell>
  );
}
