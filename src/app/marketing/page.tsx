"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Copy,
  FileText,
  Maximize2,
  MessageCircle,
  Minimize2,
  Presentation,
  Printer,
  RefreshCw,
  Share2,
  ShieldCheck,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { ActionToast } from "@/components/ActionToast";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, DarkCard } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { SkeletonCard } from "@/components/ui/SkeletonCard";
import { StatusBanner } from "@/components/ui/StatusBanner";
import { BRAND_CONFIG } from "@/config/brand";
import {
  buildMarketingTemplates,
  buildWhatsAppShareUrl,
  OBJECTION_ANSWERS,
  PRESENTATION_SLIDES,
} from "@/lib/marketing-materials";
import { formatRoleLabel } from "@/lib/ui-labels";

interface MarketingPayload {
  user: {
    username: string;
    manualLoginId?: string | null;
    hasFinalUsername?: boolean;
    fullName: string;
    role: string;
    city: string;
    referralCode: string;
  };
  canViewCompanyDeck: boolean;
  starterEbooks: Array<{ id: string; title: string; synopsis: string }>;
  featuredEbooks: Array<{
    id: string;
    title: string;
    synopsis: string;
    isStarter: boolean;
  }>;
  companyStats: {
    activeEbookCount: number;
    starterEbookCount: number;
    activeMemberCount: number;
    citiesCount: number;
  } | null;
}

type MarketingTab = "deck" | "onepager" | "templates" | "referral";

export default function MarketingPage() {
  const [data, setData] = useState<MarketingPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<MarketingTab>("deck");
  const [slideIdx, setSlideIdx] = useState(0);
  const [isFullscreenDeck, setIsFullscreenDeck] = useState(false);
  const [toastMsg, setToastMsg] = useState("");
  const [toastType, setToastType] = useState<"success" | "error">("success");
  const [origin, setOrigin] = useState("");

  useEffect(() => {
    if (typeof window !== "undefined") {
      setOrigin(window.location.origin);
    }
  }, []);

  const loadData = useCallback(async () => {
    setLoadError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/marketing");
      if (res.status === 401) {
        window.location.href = "/login?next=%2Fmarketing";
        return;
      }
      if (res.status === 403) {
        const j = await res.json().catch(() => null);
        if (j?.mustChangePassword) {
          window.location.href = "/buat-password-baru";
          return;
        }
        setLoadError(
          j?.error || "Akses ditolak. Hubungi Admin melalui Pusat Bantuan."
        );
        return;
      }
      if (!res.ok) {
        setLoadError("Gagal memuat materi marketing. Silakan coba lagi.");
        return;
      }
      const json = (await res.json().catch(() => null)) as MarketingPayload | null;
      if (!json || !json.user) {
        setLoadError("Respons server tidak valid. Silakan coba lagi.");
        return;
      }
      setData(json);
      if (!json.canViewCompanyDeck) {
        setActiveTab("referral");
      }
    } catch {
      setLoadError("Koneksi bermasalah saat memuat materi marketing.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (!isFullscreenDeck) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "ArrowRight") {
        setSlideIdx((i) => Math.min(PRESENTATION_SLIDES.length - 1, i + 1));
      } else if (e.key === "ArrowLeft") {
        setSlideIdx((i) => Math.max(0, i - 1));
      } else if (e.key === "Escape") {
        setIsFullscreenDeck(false);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isFullscreenDeck]);

  function notify(message: string, type: "success" | "error" = "success") {
    setToastType(type);
    setToastMsg(message);
  }

  async function copyText(text: string, successLabel: string) {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement("textarea");
        ta.value = text;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand("copy");
        document.body.removeChild(ta);
        if (!ok) throw new Error("copy failed");
      }
      notify(successLabel, "success");
    } catch {
      notify("Gagal menyalin otomatis. Silakan salin teks secara manual.", "error");
    }
  }

  if (loading) {
    return (
      <AppShell activeSection="marketing" breadcrumb="Materi & Promosi">
        <div className="space-y-4">
          <SkeletonCard />
          <SkeletonCard />
        </div>
      </AppShell>
    );
  }

  if (loadError || !data) {
    return (
      <AppShell activeSection="marketing" breadcrumb="Materi & Promosi">
        <StatusBanner
          tone="error"
          title="Gagal Memuat Materi Marketing"
          description={loadError || "Data tidak tersedia."}
          action={
            <Button size="sm" onClick={() => void loadData()}>
              <RefreshCw className="w-4 h-4" />
              Coba Lagi
            </Button>
          }
        />
      </AppShell>
    );
  }

  const hasFinalUsername = data.user.hasFinalUsername !== false;
  const referralUrl = hasFinalUsername ? `${origin}/r/${data.user.username}` : "";
  const templateLinkFallback = hasFinalUsername
    ? referralUrl
    : "[Buat username dulu di Profil -> Metode Login]";
  const templates = buildMarketingTemplates({
    fullName: data.user.fullName,
    username: hasFinalUsername ? data.user.username : undefined,
    referralUrl: templateLinkFallback,
  });
  const currentSlide = PRESENTATION_SLIDES[slideIdx] || PRESENTATION_SLIDES[0];

  const tabs: Array<{ id: MarketingTab; label: string; icon: React.ComponentType<{ className?: string }> }> =
    data.canViewCompanyDeck
      ? [
          { id: "deck", label: "Slide Presentasi", icon: Presentation },
          { id: "onepager", label: "One-Pager Cetak", icon: FileText },
          { id: "templates", label: "Template & Keberatan", icon: MessageCircle },
          { id: "referral", label: "Aset Referral & eBook", icon: Share2 },
        ]
      : [
          { id: "referral", label: "Aset Referral & eBook", icon: Share2 },
          { id: "templates", label: "Template & Keberatan", icon: MessageCircle },
        ];

  return (
    <AppShell
      role={data.user.role}
      username={data.user.username}
      fullName={data.user.fullName}
      city={data.user.city}
      activeSection="marketing"
      breadcrumb={
        data.canViewCompanyDeck ? "Materi Presentasi" : "Aset Promosi"
      }
    >
      <style jsx global>{`
        @media print {
          aside,
          header,
          nav,
          .no-print {
            display: none !important;
          }
          body,
          main {
            background: #ffffff !important;
            padding: 0 !important;
            margin: 0 !important;
          }
          .print-area {
            border: none !important;
            box-shadow: none !important;
            padding: 0 !important;
          }
        }
      `}</style>

      <div className="space-y-5 animate-bottom-up">
        <ActionToast
          message={toastMsg || null}
          type={toastType}
          onDone={() => setToastMsg("")}
        />

        {/* HEADER */}
        <div className="no-print space-y-2">
          <div className="text-[11px] font-bold uppercase tracking-wider text-[#991B1B]">
            {data.canViewCompanyDeck
              ? "MATERI MARKETING PERUSAHAAN"
              : "ASET PROMOSI PRIBADI"}
          </div>
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
            <div>
              <h1 className="font-heading text-2xl md:text-3xl font-extrabold text-zinc-900">
                {data.canViewCompanyDeck
                  ? "Materi Presentasi & Promosi"
                  : "Aset Promosi & Template Referral"}
              </h1>
              <p className="text-sm text-zinc-500 mt-1">
                {data.canViewCompanyDeck
                  ? "Materi presentasi jujur, one-pager siap cetak PDF, template WhatsApp, dan jawaban keberatan."
                  : "Bagikan tautan referral Anda dengan template pesan yang jelas, jujur, dan tanpa janji penghasilan."}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="tahap">{formatRoleLabel(data.user.role)}</Badge>
              {data.canViewCompanyDeck && (
                <Button
                  size="sm"
                  onClick={() => {
                    setActiveTab("deck");
                    setIsFullscreenDeck(true);
                  }}
                >
                  <Maximize2 className="w-4 h-4" />
                  Mode Presentasi
                </Button>
              )}
            </div>
          </div>
        </div>

        {/* HONEST CLAIM BANNER */}
        <div className="no-print">
          <StatusBanner
            tone="info"
            title={`Pedoman Komunikasi Jujur ${BRAND_CONFIG.name}`}
            description="Potensi dan simulasi tahap bukan janji penghasilan atau tanggal pencairan pasti. Selalu sampaikan komponen biaya, syarat referral, dan akses eBook Starter 30 hari secara terbuka."
          />
        </div>

        {/* TABS */}
        <div
          role="tablist"
          aria-label="Pilih bagian materi marketing"
          className="no-print flex flex-wrap gap-2"
        >
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={`min-h-[44px] px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold border inline-flex items-center gap-2 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DC2626]/50 ${
                  active
                    ? "bg-[#DC2626] text-white border-[#DC2626] shadow-sm"
                    : "bg-white text-zinc-700 border-[#E5E7EB] hover:bg-zinc-50"
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* TAB 1: SLIDE PRESENTASI (COMPANY / ADMIN / DEVELOPER) */}
        {activeTab === "deck" && data.canViewCompanyDeck && (
          <div className="space-y-4">
            {data.companyStats && (
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <Card padding="md">
                  <div className="text-[11px] font-semibold text-zinc-500">
                    eBook Aktif
                  </div>
                  <div className="font-heading text-2xl font-extrabold text-zinc-900 mt-1 tabular-nums">
                    {data.companyStats.activeEbookCount}
                  </div>
                </Card>
                <Card padding="md">
                  <div className="text-[11px] font-semibold text-zinc-500">
                    eBook Starter
                  </div>
                  <div className="font-heading text-2xl font-extrabold text-zinc-900 mt-1 tabular-nums">
                    {data.companyStats.starterEbookCount}
                  </div>
                </Card>
                <Card padding="md">
                  <div className="text-[11px] font-semibold text-zinc-500">
                    Member Aktif Siklus
                  </div>
                  <div className="font-heading text-2xl font-extrabold text-zinc-900 mt-1 tabular-nums">
                    {data.companyStats.activeMemberCount}
                  </div>
                </Card>
                <Card padding="md">
                  <div className="text-[11px] font-semibold text-zinc-500">
                    Sebaran Kota
                  </div>
                  <div className="font-heading text-2xl font-extrabold text-zinc-900 mt-1 tabular-nums">
                    {data.companyStats.citiesCount}
                  </div>
                </Card>
              </div>
            )}

            <DarkCard padding="lg" className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#EF4444]">
                  SLIDE {currentSlide.number} DARI {PRESENTATION_SLIDES.length} ·{" "}
                  {currentSlide.eyebrow}
                </div>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => setIsFullscreenDeck(true)}
                >
                  <Maximize2 className="w-4 h-4" />
                  Layar Penuh
                </Button>
              </div>

              <div className="space-y-2">
                <h2 className="font-heading text-xl md:text-2xl font-extrabold text-white">
                  {currentSlide.title}
                </h2>
                <p className="text-sm text-zinc-300 leading-relaxed">
                  {currentSlide.summary}
                </p>
              </div>

              <ul className="space-y-2.5 text-sm text-zinc-100">
                {currentSlide.points.map((pt, idx) => (
                  <li
                    key={idx}
                    className="rounded-xl bg-zinc-800/80 border border-zinc-700/80 px-4 py-3 leading-relaxed"
                  >
                    {pt}
                  </li>
                ))}
              </ul>

              {currentSlide.honestNote && (
                <div className="rounded-xl bg-red-950/60 border border-red-800/60 p-3.5 text-xs text-red-100 leading-relaxed">
                  <strong>Penegasan Jujur:</strong> {currentSlide.honestNote}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-zinc-800">
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={slideIdx === 0}
                  onClick={() => setSlideIdx((i) => Math.max(0, i - 1))}
                >
                  <ChevronLeft className="w-4 h-4" />
                  Sebelumnya
                </Button>

                <div className="flex flex-wrap gap-1.5">
                  {PRESENTATION_SLIDES.map((s, idx) => (
                    <button
                      key={s.id}
                      type="button"
                      aria-label={`Pilih slide ${s.number}: ${s.title}`}
                      onClick={() => setSlideIdx(idx)}
                      className={`min-w-[44px] min-h-[44px] rounded-xl text-xs font-bold transition ${
                        idx === slideIdx
                          ? "bg-[#DC2626] text-white"
                          : "bg-zinc-800 text-zinc-300 hover:bg-zinc-700"
                      }`}
                    >
                      {s.number}
                    </button>
                  ))}
                </div>

                <Button
                  size="sm"
                  disabled={slideIdx === PRESENTATION_SLIDES.length - 1}
                  onClick={() =>
                    setSlideIdx((i) =>
                      Math.min(PRESENTATION_SLIDES.length - 1, i + 1)
                    )
                  }
                >
                  Berikutnya
                  <ChevronRight className="w-4 h-4" />
                </Button>
              </div>
            </DarkCard>
          </div>
        )}

        {/* TAB 2: ONE-PAGER CETAK / PDF */}
        {activeTab === "onepager" && data.canViewCompanyDeck && (
          <div className="space-y-4">
            <div className="no-print flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-zinc-500">
                Gunakan tombol di kanan untuk mencetak atau menyimpan sebagai PDF
                melalui dialog print browser.
              </p>
              <Button size="sm" onClick={() => window.print()}>
                <Printer className="w-4 h-4" />
                Cetak / Simpan PDF
              </Button>
            </div>

            <Card padding="lg" className="print-area space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-zinc-200 pb-4">
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#991B1B]">
                    RINGKASAN RESMI · {BRAND_CONFIG.name}
                  </div>
                  <h2 className="font-heading text-xl md:text-2xl font-extrabold text-zinc-900 mt-1">
                    {BRAND_CONFIG.name} — Perpustakaan eBook &amp; Komunitas 3 Tahap
                  </h2>
                </div>
                <div className="text-xs text-zinc-600 font-mono">
                  {hasFinalUsername
                    ? referralUrl
                    : `Kode referral: ${data.user.referralCode}`}
                </div>
              </div>

              <div className="grid md:grid-cols-2 gap-4 text-xs leading-relaxed text-zinc-700">
                <div className="space-y-2 rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] p-4">
                  <div className="font-heading font-bold text-sm text-zinc-900">
                    1. Alur Komunitas FIFO 3 Tahap
                  </div>
                  <p>
                    Setiap member yang terverifikasi masuk antrean global FIFO
                    dengan 5 mitra per tahap (Tahap 1, 2, dan 3). Penempatan mitra
                    mengikuti urutan konfirmasi pembayaran, bukan siapa yang
                    mengundang.
                  </p>
                  <p>
                    Syarat naik tahap &amp; WD siklus: Tahap 1 min. 1 referral,
                    Tahap 2 min. 2 referral, Tahap 3 min. 5 referral sebelum
                    reset siklus baru.
                  </p>
                </div>

                <div className="space-y-2 rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] p-4">
                  <div className="font-heading font-bold text-sm text-zinc-900">
                    2. Transparansi Biaya &amp; Bonus
                  </div>
                  <ul className="space-y-1 list-disc pl-4">
                    <li>
                      Deposit aktivasi: Rp500.000 + Rp50.000 + biaya layanan/bank
                      (bawaan Rp5.000 sesuai pengaturan aktif) + kode unik 3
                      digit (contoh Rp555.666) via kanal manual/QRIS/VA yang
                      aktif.
                    </li>
                    <li>
                      Bonus referral langsung: Rp100.000 per referral Tahap 1
                      terverifikasi.
                    </li>
                    <li>
                      Biaya penarikan (WD): biaya admin 10% + biaya bank transfer
                      (bawaan Rp5.000 sesuai pengaturan aktif), dengan verifikasi
                      dua tahap untuk WD minimal Rp2.000.000.
                    </li>
                  </ul>
                </div>

                <div className="space-y-2 rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] p-4">
                  <div className="font-heading font-bold text-sm text-zinc-900">
                    3. Produk Edukasi eBook
                  </div>
                  <p>
                    Pendaftar baru mendapat akses gratis 2 eBook Starter selama
                    30 hari. Aktivasi Tahap 1 membuka kuota 20 eBook, Tahap 2
                    sebanyak 30 eBook, dan Tahap 3 sebanyak 50 eBook (read-only
                    ber-watermark, tetap aktif setelah reset).
                  </p>
                </div>

                <div className="space-y-2 rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] p-4">
                  <div className="font-heading font-bold text-sm text-zinc-900">
                    4. Keamanan &amp; Penegasan Jujur
                  </div>
                  <p>
                    Rekening tujuan WD dikunci atas nama pemilik. Perubahan
                    rekening wajib verifikasi bukti Admin + masa tunggu WD 24
                    jam. {BRAND_CONFIG.name} tidak menjanjikan penghasilan pasti atau tanggal
                    pencairan tertentu.
                  </p>
                </div>
              </div>
            </Card>
          </div>
        )}

        {/* TAB 3: TEMPLATE & JAWABAN KEBERATAN */}
        {activeTab === "templates" && (
          <div className="space-y-5">
            {!hasFinalUsername && (
              <StatusBanner
                tone="warning"
                title="Link referral username belum dibuat"
                description={`Template di bawah belum berisi link /r/username karena Anda belum membuat akun manual opsional username@myfifoglobal.com. Buat username di Profil → Metode Login agar tombol bagikan WhatsApp aktif. Kode referral lama (${data.user.referralCode}) tetap bekerja.`}
                action={
                  <Link
                    href="/dashboard?tab=profile"
                    className="inline-flex items-center justify-center min-h-[44px] px-4 py-2 rounded-xl bg-white border border-amber-300 text-amber-900 text-xs font-semibold hover:bg-amber-50 transition"
                  >
                    Buat Username
                  </Link>
                }
              />
            )}
            <div className="grid md:grid-cols-2 gap-4">
              {templates.map((tpl) => (
                <Card key={tpl.id} padding="lg" className="space-y-3 flex flex-col justify-between">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="font-heading text-base font-bold text-zinc-900">
                        {tpl.title}
                      </h2>
                      <Badge tone="netral">{tpl.channel}</Badge>
                    </div>
                    <pre className="whitespace-pre-wrap font-sans text-xs text-zinc-700 bg-[#FAFAFA] border border-[#E5E7EB] rounded-xl p-3.5 leading-relaxed">
                      {tpl.body}
                    </pre>
                  </div>
                  <div className="flex flex-wrap gap-2 pt-1">
                    {hasFinalUsername ? (
                      <>
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() =>
                            void copyText(
                              tpl.body,
                              `Template "${tpl.title}" disalin.`
                            )
                          }
                        >
                          <Copy className="w-4 h-4" />
                          Salin Teks
                        </Button>
                        <a
                          href={buildWhatsAppShareUrl(tpl.body)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition"
                        >
                          <MessageCircle className="w-4 h-4" />
                          Buka di WhatsApp
                        </a>
                      </>
                    ) : (
                      <Button size="sm" variant="secondary" disabled>
                        <Copy className="w-4 h-4" />
                        Buat Username Dulu untuk Menyalin
                      </Button>
                    )}
                  </div>
                </Card>
              ))}
            </div>

            <Card padding="lg" className="space-y-4">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-[#991B1B]" />
                <h2 className="font-heading text-lg font-bold text-zinc-900">
                  Jawaban Keberatan Umum
                </h2>
              </div>
              <div className="grid md:grid-cols-2 gap-3">
                {OBJECTION_ANSWERS.map((obj) => (
                  <div
                    key={obj.id}
                    className="rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] p-4 space-y-2"
                  >
                    <div className="text-xs font-bold text-zinc-900">
                      &ldquo;{obj.question}&rdquo;
                    </div>
                    <p className="text-xs text-zinc-600 leading-relaxed">
                      {obj.answer}
                    </p>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() =>
                        void copyText(
                          `${obj.question}\n\n${obj.answer}`,
                          "Jawaban keberatan disalin."
                        )
                      }
                    >
                      <Copy className="w-3.5 h-3.5" />
                      Salin Jawaban
                    </Button>
                  </div>
                ))}
              </div>
            </Card>
          </div>
        )}

        {/* TAB 4: ASET REFERRAL PRIBADI & KATALOG EBOOK NYATA */}
        {activeTab === "referral" && (
          <div className="space-y-5">
            <DarkCard padding="lg" className="space-y-4">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#EF4444]">
                TAUTAN LANDING REFERRAL PRIBADI
              </div>
              {hasFinalUsername ? (
                <>
                  <h2 className="font-heading text-xl font-bold text-white">
                    Bagikan Halaman Promosi @{data.user.username}
                  </h2>
                  <p className="text-xs text-zinc-300 leading-relaxed">
                    Calon member yang mendaftar lewat tautan ini akan melihat
                    nama lengkap dan tombol WhatsApp Anda sebagai pengajak.
                  </p>
                  <div className="rounded-xl bg-zinc-800 border border-zinc-700 px-3.5 py-2.5 font-mono text-xs text-white break-all">
                    {referralUrl}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      onClick={() =>
                        void copyText(
                          referralUrl,
                          "Tautan landing referral disalin."
                        )
                      }
                    >
                      <Copy className="w-4 h-4" />
                      Salin Link
                    </Button>
                    <a
                      href={buildWhatsAppShareUrl(templates[0].body)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition"
                    >
                      <MessageCircle className="w-4 h-4" />
                      Bagikan ke WhatsApp
                    </a>
                    <Link
                      href={`/r/${data.user.username}`}
                      className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2 rounded-xl bg-white text-zinc-900 text-xs font-semibold hover:bg-zinc-100 transition"
                    >
                      Lihat Landing Saya
                    </Link>
                  </div>
                </>
              ) : (
                <>
                  <h2 className="font-heading text-xl font-bold text-white">
                    Link referral username belum dibuat
                  </h2>
                  <p className="text-xs text-zinc-300 leading-relaxed">
                    Anda masuk menggunakan Google dan belum membuat username
                    pilihan final, sehingga username internal tidak ditampilkan
                    atau disalin sebagai link referral. Buat akun manual
                    opsional{" "}
                    <span className="font-mono text-white">
                      username@myfifoglobal.com
                    </span>{" "}
                    di Profil → Metode Login agar link{" "}
                    <span className="font-mono text-white">/r/username</span>{" "}
                    aktif. Kode referral lama Anda tetap bekerja:{" "}
                    <span className="font-mono text-white">
                      {data.user.referralCode}
                    </span>
                    .
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Link
                      href="/dashboard?tab=profile"
                      className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2 rounded-xl bg-white text-zinc-900 text-xs font-semibold hover:bg-zinc-100 transition"
                    >
                      Buat Username di Profil → Metode Login
                    </Link>
                    <Button size="sm" variant="secondary" disabled>
                      <Copy className="w-4 h-4" />
                      Salin Link Username (Belum Tersedia)
                    </Button>
                  </div>
                </>
              )}
            </DarkCard>

            <Card padding="lg" className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <BookOpen className="w-5 h-5 text-[#991B1B]" />
                  <h2 className="font-heading text-lg font-bold text-zinc-900">
                    Katalog eBook Starter &amp; Unggulan Nyata
                  </h2>
                </div>
                <Link
                  href="/ebooks"
                  className="inline-flex items-center min-h-[44px] text-xs font-semibold text-[#DC2626] hover:underline"
                >
                  Buka Perpustakaan
                </Link>
              </div>

              {data.featuredEbooks.length === 0 ? (
                <EmptyState
                  title="Katalog eBook sedang disiapkan"
                  description="Belum ada eBook aktif yang terdaftar saat ini."
                />
              ) : (
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {data.featuredEbooks.map((eb) => (
                    <div
                      key={eb.id}
                      className="rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] p-4 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <Badge tone={eb.isStarter ? "aktif" : "netral"}>
                          {eb.isStarter ? "eBook Starter" : "Katalog Fase"}
                        </Badge>
                      </div>
                      <div className="font-heading font-bold text-sm text-zinc-900">
                        {eb.title}
                      </div>
                      <p className="text-xs text-zinc-600 line-clamp-3 leading-relaxed">
                        {eb.synopsis}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        )}
      </div>

      {/* FULLSCREEN PRESENTATION OVERLAY */}
      {isFullscreenDeck && data.canViewCompanyDeck && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Mode presentasi layar penuh"
          className="fixed inset-0 z-[70] bg-zinc-950 text-white flex flex-col justify-between p-4 md:p-10 overflow-y-auto"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="text-xs font-bold uppercase tracking-wider text-[#EF4444]">
              {BRAND_CONFIG.name} · SLIDE {currentSlide.number}/
              {PRESENTATION_SLIDES.length}
            </div>
            <button
              type="button"
              onClick={() => setIsFullscreenDeck(false)}
              className="min-h-[44px] px-4 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-semibold inline-flex items-center gap-2"
            >
              <Minimize2 className="w-4 h-4" />
              Keluar Presentasi
            </button>
          </div>

          <div className="max-w-4xl mx-auto w-full py-6 space-y-5">
            <div className="text-xs font-bold uppercase tracking-wider text-zinc-400">
              {currentSlide.eyebrow}
            </div>
            <h2 className="font-heading text-2xl md:text-4xl font-extrabold text-white">
              {currentSlide.title}
            </h2>
            <p className="text-sm md:text-lg text-zinc-300 leading-relaxed">
              {currentSlide.summary}
            </p>
            <ul className="space-y-3 text-sm md:text-base text-zinc-100">
              {currentSlide.points.map((pt, idx) => (
                <li
                  key={idx}
                  className="rounded-2xl bg-zinc-900 border border-zinc-800 p-4 leading-relaxed"
                >
                  {pt}
                </li>
              ))}
            </ul>
            {currentSlide.honestNote && (
              <div className="rounded-xl bg-red-950/70 border border-red-800 p-4 text-xs md:text-sm text-red-100">
                <strong>Penegasan Jujur:</strong> {currentSlide.honestNote}
              </div>
            )}
          </div>

          <div className="flex items-center justify-between gap-3 pt-4 border-t border-zinc-800">
            <Button
              variant="secondary"
              disabled={slideIdx === 0}
              onClick={() => setSlideIdx((i) => Math.max(0, i - 1))}
            >
              <ChevronLeft className="w-4 h-4" />
              Sebelumnya
            </Button>
            <span className="text-xs text-zinc-400 hidden sm:inline">
              Gunakan panah kiri/kanan atau Esc untuk keluar
            </span>
            <Button
              disabled={slideIdx === PRESENTATION_SLIDES.length - 1}
              onClick={() =>
                setSlideIdx((i) =>
                  Math.min(PRESENTATION_SLIDES.length - 1, i + 1)
                )
              }
            >
              Berikutnya
              <ChevronRight className="w-4 h-4" />
            </Button>
          </div>
        </div>
      )}
    </AppShell>
  );
}
