"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Download,
  RefreshCw,
  Scale,
  Search,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { ActionToast } from "@/components/ActionToast";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { MiniPager } from "@/components/MiniPager";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, DarkCard, StatCard } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { inputBaseClass } from "@/components/ui/FormField";
import { MoneyText } from "@/components/ui/MoneyText";
import { SkeletonCard } from "@/components/ui/SkeletonCard";
import { StatusBanner } from "@/components/ui/StatusBanner";
import { normalizeUserErrorMessage } from "@/lib/error-messages";
import { FinancePeriod } from "@/lib/finance-helpers";
import {
  formatRoleLabel,
  formatDateTimeId,
  formatGatewayProviderLabel,
  formatRupiahSafe as rp,
  formatWithdrawalSourceLabel,
} from "@/lib/ui-labels";

interface QueueItem {
  kind: "DEPOSIT" | "WITHDRAWAL";
  id: string;
  createdAt: string;
  provider?: string | null;
  reviewedAt: string | null;
  status: string;
  rejectReason: string | null;
  username: string;
  fullName: string;
  city: string;
  sourceOrMethod: string;
  grossAmount: number;
  feeAmount: number;
  netAmount: number;
  maskedBankLabel?: string;
  proofImageUrl?: string | null;
  ageBucket: string;
  ageLabel: string;
  isStale: boolean;
  isLargeAmount: boolean;
  hasCooldownActive: boolean;
  baseAmount?: number;
  activationFee?: number;
  uniqueCode?: number;
  requiresSecondApproval?: boolean;
  firstCheckedById?: string | null;
  firstCheckedAt?: string | null;
  firstCheckedByUsername?: string | null;
  riskSignals?: Array<{ key: string; label: string; tone: "warning" | "danger" }>;
}

interface FinancePayload {
  role: string;
  currentActorId?: string;
  canApprove: boolean;
  period: FinancePeriod;
  periodLabel: string;
  summary: {
    depositApprovedCount: number;
    depositApprovedCompanyBase: number;
    depositPendingCount: number;
    depositPendingAmount: number;
    depositRejectedCount: number;
    wdRequestedCount: number;
    wdRequestedAmount: number;
    wdApprovedCount: number;
    wdApprovedGross: number;
    wdApprovedFee: number;
    wdApprovedNetPaid: number;
    wdRejectedCount: number;
    companyWdFeeShare: number;
    periodInflow: number;
    periodOutflow: number;
    periodNetCashflow: number;
    depositApprovedTotal?: number;
    depositActivationTotal?: number;
    depositUniqueCodeTotal?: number;
    developerWdFeeShare?: number;
    developerWalletBalance?: number;
  };
  ageBuckets: {
    lt1h: number;
    "1to6h": number;
    "6to24h": number;
    gt24h: number;
  };
  dailyFlow: Array<{ date: string; inflow: number; outflow: number }>;
  reconciliation: {
    statusLabel: "Seimbang" | "Selisih";
    isBalanced: boolean;
    wdMathDiff: number;
    depositComponentDiff?: number;
    walletVsLedgerDiff?: number;
    negativeWalletCount?: number;
  };
  exceptions: Array<{
    id: string;
    severity: "high" | "medium";
    title: string;
    description: string;
    nextStep: string;
  }>;
  cashHealth?: {
    canEditSnapshot: boolean;
    withdrawableLiability: number;
    realBankCash: number | null;
    snapshotNote: string | null;
    snapshotUpdatedAt: string | null;
    snapshotUpdatedBy: string | null;
    coverageLevel: "AMAN" | "WASPADA" | "KRITIS" | "BELUM_ADA";
    coverageStatusLabel: string;
    coverageRatio: number | null;
    coverageRatioLabel: string;
    isSnapshotStale: boolean;
    snapshotAgeHours: number | null;
    snapshotFreshnessLabel: string;
    promoQueue: {
      promoOpenSlots: number;
      totalOpenSlots: number;
      sharePct: number;
      isWarning: boolean;
      statusLabel: string;
    };
  };
  queues: {
    items: QueueItem[];
    page: number;
    totalPages: number;
    totalItems: number;
  };
}

export default function CorporateFinancePage() {
  const [data, setData] = useState<FinancePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [period, setPeriod] = useState<FinancePeriod>("30d");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [kindFilter, setKindFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("PENDING");
  const [sourceFilter, setSourceFilter] = useState("ALL");
  const [sortOrder, setSortOrder] = useState<"oldest" | "newest">("oldest");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  const [proofPreviewUrl, setProofPreviewUrl] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState("");
  const [toastType, setToastType] = useState<"success" | "error">("success");
  const [submittingId, setSubmittingId] = useState<string | null>(null);
  const [snapshotAmountInput, setSnapshotAmountInput] = useState("");
  const [snapshotNoteInput, setSnapshotNoteInput] = useState("");
  const [savingSnapshot, setSavingSnapshot] = useState(false);

  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    title: string;
    description: string;
    confirmLabel: string;
    variant: "danger" | "primary";
    requireNote: boolean;
    noteLabel?: string;
    notePlaceholder?: string;
    onConfirm: (note: string) => Promise<void>;
  } | null>(null);

  async function handleSaveSnapshot(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = Number(snapshotAmountInput.replace(/[^0-9]/g, ""));
    if (!Number.isFinite(cleaned) || snapshotAmountInput.trim() === "") {
      notify("Masukkan nominal kas bank riil yang valid (angka).", "error");
      return;
    }
    setSavingSnapshot(true);
    try {
      const res = await fetch("/api/corporate/finance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: cleaned,
          note: snapshotNoteInput.trim() || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || "Gagal menyimpan snapshot kas bank riil.");
      }
      setSnapshotNoteInput("");
      notify("Snapshot kas bank riil berhasil diperbarui dan dicatat ke audit log.");
      await loadFinance();
    } catch (err) {
      notify(
        normalizeUserErrorMessage(err, "Gagal menyimpan snapshot kas bank riil."),
        "error"
      );
    } finally {
      setSavingSnapshot(false);
    }
  }

  function notify(message: string, type: "success" | "error" = "success") {
    setToastType(type);
    setToastMsg(message);
  }

  const buildQueryString = useCallback(
    (extra?: { exportCsv?: boolean }) => {
      const qs = new URLSearchParams();
      qs.set("period", period);
      if (period === "custom" && fromDate && toDate) {
        qs.set("from", fromDate);
        qs.set("to", toDate);
      }
      qs.set("kind", kindFilter);
      qs.set("status", statusFilter);
      qs.set("source", sourceFilter);
      qs.set("sort", sortOrder);
      qs.set("page", String(page));
      if (search.trim()) qs.set("q", search.trim());
      if (extra?.exportCsv) qs.set("export", "csv");
      return qs.toString();
    },
    [period, fromDate, toDate, kindFilter, statusFilter, sourceFilter, sortOrder, page, search]
  );

  const loadFinance = useCallback(async () => {
    setLoadError(null);
    try {
      const res = await fetch(`/api/corporate/finance?${buildQueryString()}`);
      if (res.status === 401) {
        window.location.href = "/login?next=%2Fcorporate%2Ffinance";
        return;
      }
      if (res.status === 403) {
        const j = await res.json().catch(() => null);
        if (j?.mustChangePassword) {
          window.location.href = "/buat-password-baru";
          return;
        }
        setLoadError(
          j?.error || "Role Anda tidak memiliki akses ke Panel Keuangan perusahaan."
        );
        return;
      }
      if (!res.ok) {
        setLoadError("Gagal memuat data Panel Keuangan. Silakan coba lagi.");
        return;
      }
      const json = (await res.json().catch(() => null)) as FinancePayload | null;
      if (!json || !json.summary) {
        setLoadError("Respons data Panel Keuangan tidak valid.");
        return;
      }
      setData(json);
    } catch {
      setLoadError("Koneksi bermasalah saat memuat Panel Keuangan.");
    } finally {
      setLoading(false);
    }
  }, [buildQueryString]);

  useEffect(() => {
    void loadFinance();
  }, [loadFinance]);

  function handleReview(
    item: QueueItem,
    decision: "APPROVE" | "REJECT"
  ) {
    if (submittingId) return;
    const isDeposit = item.kind === "DEPOSIT";
    const endpoint = isDeposit
      ? `/api/deposits/${item.id}/review`
      : `/api/withdrawals/${item.id}/review`;
    const isFirstStep = Boolean(
      !isDeposit && item.requiresSecondApproval && !item.firstCheckedById
    );
    const isSecondStep = Boolean(
      !isDeposit && item.requiresSecondApproval && item.firstCheckedById
    );

    setConfirmState({
      open: true,
      title:
        decision === "APPROVE"
          ? isDeposit
            ? `Setujui Deposit @${item.username}?`
            : isFirstStep
            ? `Periksa & Tandai WD Besar @${item.username}?`
            : isSecondStep
            ? `Setujui Final WD @${item.username}?`
            : `Setujui Penarikan Dana @${item.username}?`
          : isDeposit
          ? `Tolak Deposit @${item.username}?`
          : `Tolak Penarikan Dana @${item.username}?`,
      description:
        decision === "APPROVE"
          ? isDeposit
            ? `Nominal ${rp(item.grossAmount)}. Akun akan masuk antrean FIFO dan menerima bonus/eBook sesuai tahap.`
            : isFirstStep
            ? `WD sebesar ${rp(item.grossAmount)} wajib dua pemeriksa berbeda. Langkah ini baru mencatat pemeriksaan pertama; saldo belum berubah.`
            : isSecondStep
            ? `Pemeriksa pertama: @${item.firstCheckedByUsername || "admin"}. Pastikan nominal bersih ${rp(item.netAmount)} (${item.maskedBankLabel || "rekening terkunci"}) sudah ditransfer sebelum menyetujui final.`
            : `Nominal bersih ${rp(item.netAmount)} (${item.maskedBankLabel || "rekening terkunci"}). Pastikan transfer keluar telah diproses.`
          : `Pengajuan ${isDeposit ? "deposit" : "WD"} sebesar ${rp(item.grossAmount)} akan ditolak dengan alasan tertulis untuk member.`,
      confirmLabel:
        decision === "APPROVE"
          ? isFirstStep
            ? "Ya, Periksa & Tandai"
            : isSecondStep
            ? "Ya, Setujui Final"
            : "Ya, Setujui"
          : "Ya, Tolak",
      variant: decision === "APPROVE" ? "primary" : "danger",
      requireNote: decision === "REJECT",
      noteLabel: "Alasan penolakan (wajib)",
      notePlaceholder: "Misal: Bukti transfer tidak terbaca / nominal tidak sesuai kode unik...",
      onConfirm: async (note) => {
        setConfirmState(null);
        setSubmittingId(item.id);
        try {
          const res = await fetch(endpoint, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              action: decision === "APPROVE" ? "APPROVED" : "REJECTED",
              rejectReason: decision === "REJECT" ? note : undefined,
            }),
          });
          const body = (await res.json().catch(() => ({}))) as {
            error?: string;
            status?: string;
          };
          if (!res.ok) {
            notify(
              normalizeUserErrorMessage(
                body.error,
                `Gagal memproses verifikasi ${isDeposit ? "deposit" : "WD"}.`
              ),
              "error"
            );
            return;
          }
          notify(
            decision === "APPROVE"
              ? body.status === "FIRST_CHECKED"
                ? `Pemeriksaan pertama WD @${item.username} dicatat. Menunggu persetujuan kedua dari admin lain.`
                : `${isDeposit ? "Deposit" : "WD"} @${item.username} (${rp(item.grossAmount)}) berhasil disetujui.`
              : `${isDeposit ? "Deposit" : "WD"} @${item.username} ditolak.`,
            "success"
          );
          await loadFinance();
        } catch {
          notify("Koneksi terputus saat memproses verifikasi.", "error");
        } finally {
          setSubmittingId(null);
        }
      },
    });
  }

  if (loading) {
    return (
      <AppShell activeSection="finance" breadcrumb="Panel Keuangan">
        <div className="space-y-4">
          <SkeletonCard />
          <SkeletonCard />
        </div>
      </AppShell>
    );
  }

  if (loadError || !data) {
    return (
      <AppShell activeSection="finance" breadcrumb="Panel Keuangan">
        <StatusBanner
          tone="error"
          title="Panel Keuangan Tidak Dapat Dimuat"
          description={loadError || "Data tidak tersedia."}
          action={
            <div className="flex flex-wrap gap-2">
              <Button size="sm" onClick={() => void loadFinance()}>
                <RefreshCw className="w-4 h-4" />
                Coba Lagi
              </Button>
              <Link
                href="/corporate"
                className="inline-flex items-center justify-center min-h-[44px] px-4 rounded-xl border border-zinc-200 bg-white text-xs font-semibold text-zinc-800"
              >
                Kembali ke Panel Korporat
              </Link>
            </div>
          }
        />
      </AppShell>
    );
  }

  const isDeveloper = data.role === "DEVELOPER";
  const maxDailyVal = Math.max(
    1,
    ...data.dailyFlow.map((d) => Math.max(d.inflow, d.outflow))
  );

  return (
    <AppShell role={data.role} activeSection="finance" breadcrumb="Panel Keuangan">
      <div className="space-y-5 animate-bottom-up">
        <ActionToast
          message={toastMsg || null}
          type={toastType}
          onDone={() => setToastMsg("")}
        />

        {/* HEADER */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
          <div className="space-y-1.5">
            <Link
              href="/corporate"
              className="inline-flex items-center gap-1.5 min-h-[44px] text-xs font-semibold text-zinc-600 hover:text-zinc-900"
            >
              <ArrowLeft className="w-4 h-4" />
              Kembali ke Panel Korporat
            </Link>
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#991B1B]">
              PANEL KEUANGAN PERUSAHAAN
            </div>
            <h1 className="font-heading text-2xl md:text-3xl font-extrabold text-zinc-900">
              Arus Kas, Antrean &amp; Rekonsiliasi
            </h1>
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="tahap">{formatRoleLabel(data.role)}</Badge>
              <span className="text-xs text-zinc-500">
                Periode aktif: <strong>{data.periodLabel}</strong>
              </span>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="secondary"
              onClick={() => void loadFinance()}
            >
              <RefreshCw className="w-4 h-4" />
              Segarkan
            </Button>
            <a
              href={`/api/corporate/finance?${buildQueryString({ exportCsv: true })}`}
              className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-semibold transition"
            >
              <Download className="w-4 h-4" />
              Ekspor CSV
            </a>
          </div>
        </div>

        {/* FILTER PERIODE */}
        <Card padding="md" className="space-y-3">
          <div className="flex flex-wrap gap-2">
            {(
              [
                { id: "today", label: "Hari Ini" },
                { id: "7d", label: "7 Hari" },
                { id: "30d", label: "30 Hari" },
                { id: "all", label: "Semua" },
                { id: "custom", label: "Rentang Tanggal" },
              ] as const
            ).map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  setPeriod(p.id);
                  setPage(1);
                }}
                className={`min-h-[44px] px-3.5 rounded-xl text-xs font-semibold border transition ${
                  period === p.id
                    ? "bg-[#DC2626] text-white border-[#DC2626]"
                    : "bg-white text-zinc-700 border-[#E5E7EB] hover:bg-zinc-50"
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          {period === "custom" && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-w-md">
              <input
                type="date"
                aria-label="Tanggal mulai"
                value={fromDate}
                onChange={(e) => {
                  setFromDate(e.target.value);
                  setPage(1);
                }}
                className={inputBaseClass}
              />
              <input
                type="date"
                aria-label="Tanggal akhir"
                value={toDate}
                onChange={(e) => {
                  setToDate(e.target.value);
                  setPage(1);
                }}
                className={inputBaseClass}
              />
            </div>
          )}
        </Card>

        {/* RINGKASAN PERIODE */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <DarkCard padding="md" className="space-y-1">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#EF4444]">
              ARUS MASUK ({data.periodLabel})
            </div>
            <div className="text-2xl font-extrabold font-mono tabular-nums text-white">
              <MoneyText amount={data.summary.periodInflow} />
            </div>
            <p className="text-[11px] text-zinc-400">
              {data.role === "COMPANY_MAIN"
                ? `${data.summary.depositApprovedCount} deposit pokok disetujui + bagian fee WD perusahaan (${rp(data.summary.companyWdFeeShare)})`
                : `${data.summary.depositApprovedCount} deposit disetujui (termasuk aktivasi, bank, & kode unik)`}
            </p>
          </DarkCard>

          <StatCard
            label="Arus Keluar WD Bersih"
            value={<MoneyText amount={data.summary.periodOutflow} />}
            subtitle={`${data.summary.wdApprovedCount} WD disetujui (fee ${rp(data.summary.wdApprovedFee)})`}
          />

          <StatCard
            label="Arus Kas Bersih Periode"
            value={<MoneyText amount={data.summary.periodNetCashflow} />}
            subtitle="Arus masuk dikurangi WD bersih keluar (bukan laba/rugi & bukan saldo kas)"
          />

          <StatCard
            label="Kewajiban Antrean Pending"
            value={
              <MoneyText
                amount={
                  data.summary.depositPendingAmount +
                  data.summary.wdRequestedAmount
                }
              />
            }
            subtitle={`${data.summary.depositPendingCount} deposit · ${data.summary.wdRequestedCount} WD menunggu`}
          />
        </div>

        {/* KHUSUS DEVELOPER: RINCIAN AKTIVASI, KODE UNIK & SALDO PENGEMBANG */}
        {isDeveloper && (
          <Card padding="md" className="grid grid-cols-2 md:grid-cols-4 gap-3 bg-[#FAFAFA]">
            <div>
              <div className="text-[11px] text-zinc-500">Dana Aktivasi (Konsultan)</div>
              <div className="font-mono font-bold text-sm text-zinc-900 mt-0.5">
                <MoneyText amount={data.summary.depositActivationTotal ?? 0} />
              </div>
            </div>
            <div>
              <div className="text-[11px] text-zinc-500">Dana Kode Unik</div>
              <div className="font-mono font-bold text-sm text-zinc-900 mt-0.5">
                <MoneyText amount={data.summary.depositUniqueCodeTotal ?? 0} />
              </div>
            </div>
            <div>
              <div className="text-[11px] text-zinc-500">Bagian 20% Fee WD</div>
              <div className="font-mono font-bold text-sm text-zinc-900 mt-0.5">
                <MoneyText amount={data.summary.developerWdFeeShare ?? 0} />
              </div>
            </div>
            <div>
              <div className="text-[11px] text-zinc-500">Saldo Pengembang Saat Ini</div>
              <div className="font-mono font-bold text-sm text-[#991B1B] mt-0.5">
                <MoneyText amount={data.summary.developerWalletBalance ?? 0} />
              </div>
            </div>
          </Card>
        )}

        {/* INDIKATOR PERINGATAN DINI KAS & KEWAJIBAN */}
        {data.cashHealth && (() => {
          const ch = data.cashHealth;
          const badgeTone =
            ch.coverageLevel === "AMAN"
              ? "aktif"
              : ch.coverageLevel === "KRITIS"
              ? "ditolak"
              : "menunggu";
          return (
            <Card padding="lg" className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-heading text-base md:text-lg font-bold text-zinc-900">
                    Indikator Peringatan Dini Kas &amp; Kewajiban FIFO
                  </h2>
                  <p className="text-xs text-zinc-600">
                    Perbandingan kas bank riil terhadap kewajiban siap WD (Aman &ge; 1,15x,
                    Waspada 1,05x–&lt;1,15x, Kritis &lt; 1,05x).
                  </p>
                </div>
                <Badge tone={badgeTone}>
                  Status Kas: {ch.coverageStatusLabel} ({ch.coverageRatioLabel})
                </Badge>
              </div>

              {(ch.coverageLevel === "KRITIS" || ch.isSnapshotStale || ch.promoQueue.isWarning) && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 space-y-1">
                  {ch.coverageLevel === "KRITIS" && (
                    <div className="font-bold text-[#DC2626]">
                      Peringatan Kritis: Rasio kas bank riil di bawah 1,05x kewajiban siap WD. Hentikan penarikan kas perusahaan/dividen dan tunda batch promosi baru.
                    </div>
                  )}
                  {ch.isSnapshotStale && (
                    <div>
                      Snapshot kas bank riil: <span className="font-semibold">{ch.snapshotFreshnessLabel}</span>.
                    </div>
                  )}
                  {ch.promoQueue.isWarning && (
                    <div>
                      Porsi posisi promosi Tahap 1 mencapai {ch.promoQueue.sharePct}% ({ch.promoQueue.promoOpenSlots}/{ch.promoQueue.totalOpenSlots} posisi terbuka). Beri jeda batch promosi agar antrean organik seimbang.
                    </div>
                  )}
                </div>
              )}

              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                <div className="rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] p-3.5">
                  <div className="text-zinc-500">Kas Bank Riil (Snapshot)</div>
                  <div className="font-mono font-bold text-base text-zinc-900 mt-1">
                    {ch.realBankCash !== null ? rp(ch.realBankCash) : "Belum diisi"}
                  </div>
                  <div className="text-[11px] text-zinc-500 mt-0.5">
                    {ch.snapshotFreshnessLabel}
                    {ch.snapshotUpdatedBy ? ` • @${ch.snapshotUpdatedBy}` : ""}
                  </div>
                </div>

                <div className="rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] p-3.5">
                  <div className="text-zinc-500">Kewajiban Siap WD</div>
                  <div className="font-mono font-bold text-base text-zinc-900 mt-1">
                    {rp(ch.withdrawableLiability)}
                  </div>
                  <div className="text-[11px] text-zinc-500 mt-0.5">
                    {data.role === "COMPANY_MAIN"
                      ? "Saldo member & konsultan + WD pending"
                      : "Termasuk Saldo Pengembang & WD pending"}
                  </div>
                </div>

                <div className="rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] p-3.5">
                  <div className="text-zinc-500">Porsi Promosi Tahap 1</div>
                  <div className="font-mono font-bold text-base text-zinc-900 mt-1">
                    {ch.promoQueue.sharePct}% ({ch.promoQueue.promoOpenSlots}/{ch.promoQueue.totalOpenSlots})
                  </div>
                  <div className="text-[11px] text-zinc-500 mt-0.5">
                    {ch.promoQueue.statusLabel}
                  </div>
                </div>

                <div className="rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] p-3.5">
                  <div className="text-zinc-500">Rekonsiliasi Wallet-Ledger</div>
                  <div className="font-mono font-bold text-base text-zinc-900 mt-1">
                    {data.reconciliation.statusLabel}
                  </div>
                  <div className="text-[11px] text-zinc-500 mt-0.5">
                    {isDeveloper
                      ? `Selisih: ${rp(data.reconciliation.walletVsLedgerDiff ?? 0)}`
                      : `Selisih WD: ${rp(data.reconciliation.wdMathDiff)}`}
                  </div>
                </div>
              </div>

              {ch.canEditSnapshot && (
                <form
                  onSubmit={handleSaveSnapshot}
                  className="rounded-xl border border-[#E5E7EB] bg-zinc-50 p-3.5 flex flex-col sm:flex-row sm:items-end gap-3"
                >
                  <div className="flex-1 space-y-1">
                    <label
                      htmlFor="real-bank-cash-input"
                      className="block text-xs font-semibold text-zinc-800"
                    >
                      Perbarui Snapshot Kas Bank Riil (Rp) — tanpa mengubah ledger
                    </label>
                    <input
                      id="real-bank-cash-input"
                      type="text"
                      inputMode="numeric"
                      placeholder="Contoh: 150000000"
                      value={snapshotAmountInput}
                      onChange={(e) => setSnapshotAmountInput(e.target.value)}
                      className={`${inputBaseClass} min-h-[44px] w-full`}
                    />
                  </div>
                  <div className="flex-1 space-y-1">
                    <label
                      htmlFor="real-bank-cash-note"
                      className="block text-xs font-semibold text-zinc-800"
                    >
                      Catatan Cek Mutasi (opsional)
                    </label>
                    <input
                      id="real-bank-cash-note"
                      type="text"
                      placeholder="Misal: Cek saldo rekening BCA pagi"
                      value={snapshotNoteInput}
                      onChange={(e) => setSnapshotNoteInput(e.target.value)}
                      className={`${inputBaseClass} min-h-[44px] w-full`}
                    />
                  </div>
                  <Button
                    type="submit"
                    disabled={savingSnapshot}
                    loading={savingSnapshot}
                  >
                    Simpan Snapshot Kas
                  </Button>
                </form>
              )}
            </Card>
          );
        })()}

        {/* REKONSILIASI & UMUR ANTREAN */}
        <div className="grid lg:grid-cols-2 gap-4">
          <Card padding="lg" className="space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Scale className="w-5 h-5 text-[#991B1B]" />
                <h2 className="font-heading text-base md:text-lg font-bold text-zinc-900">
                  Rekonsiliasi Keuangan
                </h2>
              </div>
              <Badge tone={data.reconciliation.isBalanced ? "aktif" : "ditolak"}>
                {data.reconciliation.statusLabel}
              </Badge>
            </div>

            <div className="space-y-2 text-xs">
              <div className="flex items-center justify-between py-2 border-b border-zinc-100">
                <span className="text-zinc-600">
                  Selisih komponen WD (Kotor - Fee - Bersih)
                </span>
                <span className="font-mono font-bold text-zinc-900">
                  {rp(data.reconciliation.wdMathDiff)}
                </span>
              </div>
              {isDeveloper && (
                <>
                  <div className="flex items-center justify-between py-2 border-b border-zinc-100">
                    <span className="text-zinc-600">
                      Selisih komponen Deposit (Total - Perusahaan - Aktivasi - Kode Unik)
                    </span>
                    <span className="font-mono font-bold text-zinc-900">
                      {rp(data.reconciliation.depositComponentDiff ?? 0)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between py-2 border-b border-zinc-100">
                    <span className="text-zinc-600">
                      Selisih Saldo Wallet vs Ledger Bersih
                    </span>
                    <span className="font-mono font-bold text-zinc-900">
                      {rp(data.reconciliation.walletVsLedgerDiff ?? 0)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between py-1">
                    <span className="text-zinc-600">Akun bersaldo negatif</span>
                    <span className="font-mono font-bold text-zinc-900">
                      {data.reconciliation.negativeWalletCount ?? 0} akun
                    </span>
                  </div>
                </>
              )}
            </div>
          </Card>

          {/* UMUR ANTREAN + GRAFIK ARUS HARIAN RINGAN */}
          <Card padding="lg" className="space-y-4">
            <div>
              <h2 className="font-heading text-base md:text-lg font-bold text-zinc-900">
                Prioritas Umur Antrean Pending
              </h2>
              <div className="grid grid-cols-4 gap-2 mt-2.5 text-center">
                <div className="rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] p-2.5">
                  <div className="text-[11px] text-zinc-500">&lt; 1 jam</div>
                  <div className="font-mono font-bold text-base text-zinc-900">
                    {data.ageBuckets.lt1h}
                  </div>
                </div>
                <div className="rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] p-2.5">
                  <div className="text-[11px] text-zinc-500">1–6 jam</div>
                  <div className="font-mono font-bold text-base text-zinc-900">
                    {data.ageBuckets["1to6h"]}
                  </div>
                </div>
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-2.5">
                  <div className="text-[11px] text-amber-800">6–24 jam</div>
                  <div className="font-mono font-bold text-base text-amber-900">
                    {data.ageBuckets["6to24h"]}
                  </div>
                </div>
                <div className="rounded-xl border border-red-200 bg-red-50 p-2.5">
                  <div className="text-[11px] text-[#991B1B]">&gt; 24 jam</div>
                  <div className="font-mono font-bold text-base text-[#DC2626]">
                    {data.ageBuckets.gt24h}
                  </div>
                </div>
              </div>
            </div>

            <div className="pt-2 border-t border-zinc-100 space-y-2">
              <div className="text-xs font-bold text-zinc-800">
                Arus Masuk vs Keluar Harian (Maks. 14 Hari Terakhir)
              </div>
              {data.dailyFlow.length === 0 ? (
                <p className="text-xs text-zinc-500">
                  Belum ada transaksi disetujui pada periode ini.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {data.dailyFlow.map((d) => (
                    <div key={d.date} className="text-[11px] space-y-1">
                      <div className="flex justify-between text-zinc-600 tabular-nums">
                        <span>{d.date}</span>
                        <span className="font-mono">
                          +{rp(d.inflow)} / -{rp(d.outflow)}
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-zinc-100 overflow-hidden flex gap-0.5">
                        <div
                          className="bg-emerald-600 h-full"
                          style={{
                            width: `${Math.round((d.inflow / maxDailyVal) * 50)}%`,
                          }}
                        />
                        <div
                          className="bg-[#DC2626] h-full"
                          style={{
                            width: `${Math.round((d.outflow / maxDailyVal) * 50)}%`,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </Card>
        </div>

        {/* PENGECUALIAN KEUANGAN */}
        <Card padding="lg" className="space-y-3">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-[#991B1B]" />
            <h2 className="font-heading text-base md:text-lg font-bold text-zinc-900">
              Pengecualian &amp; Pemeriksaan Ekstra
            </h2>
          </div>
          {data.exceptions.length === 0 ? (
            <div className="flex items-center gap-2 text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl p-3">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>
                Tidak ada antrean menua &gt; 24 jam maupun selisih rekonsiliasi
                pada saat ini.
              </span>
            </div>
          ) : (
            <div className="grid md:grid-cols-2 gap-3">
              {data.exceptions.map((ex) => (
                <div
                  key={ex.id}
                  className={`rounded-xl border p-3.5 space-y-1 text-xs ${
                    ex.severity === "high"
                      ? "border-red-200 bg-red-50 text-red-950"
                      : "border-amber-200 bg-amber-50 text-amber-950"
                  }`}
                >
                  <div className="font-bold">{ex.title}</div>
                  <p className="opacity-90 leading-relaxed">{ex.description}</p>
                  <div className="text-[11px] font-semibold pt-1">
                    Langkah berikutnya: {ex.nextStep}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        {/* ANTREAN & RIWAYAT TRANSAKSI */}
        <Card padding="lg" className="space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
            <div>
              <h2 className="font-heading text-lg font-bold text-zinc-900">
                Daftar Transaksi &amp; Antrean ({data.queues.totalItems})
              </h2>
              <p className="text-xs text-zinc-500">
                Default terlama dulu agar antrean paling lama segera tertangani.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
            <div className="relative lg:col-span-2">
              <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                aria-label="Cari nama, username, atau kota"
                placeholder="Cari nama, username, atau kota..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                className={`${inputBaseClass} pl-10`}
              />
            </div>
            <select
              aria-label="Filter jenis transaksi"
              value={kindFilter}
              onChange={(e) => {
                setKindFilter(e.target.value);
                setPage(1);
              }}
              className={inputBaseClass}
            >
              <option value="ALL">Semua Jenis</option>
              <option value="DEPOSIT">Deposit</option>
              <option value="WITHDRAWAL">Penarikan (WD)</option>
            </select>
            <select
              aria-label="Filter status transaksi"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className={inputBaseClass}
            >
              <option value="PENDING">Menunggu</option>
              <option value="APPROVED">Disetujui</option>
              <option value="REJECTED">Ditolak</option>
              <option value="ALL">Semua Status</option>
            </select>
            <select
              aria-label="Urutan antrean"
              value={sortOrder}
              onChange={(e) => {
                setSortOrder(e.target.value === "newest" ? "newest" : "oldest");
                setPage(1);
              }}
              className={inputBaseClass}
            >
              <option value="oldest">Terlama Dulu (Prioritas)</option>
              <option value="newest">Terbaru Dulu</option>
            </select>
          </div>

          {data.queues.items.length === 0 ? (
            <EmptyState
              title="Tidak ada transaksi pada filter ini"
              description="Ubah filter status, jenis, atau rentang periode untuk melihat transaksi lainnya."
            />
          ) : (
            <div className="space-y-3">
              {data.queues.items.map((item) => {
                const isDep = item.kind === "DEPOSIT";
                const srcLabel = isDep
                  ? item.sourceOrMethod === "QRIS"
                    ? "QRIS"
                    : "Transfer Bank"
                  : formatWithdrawalSourceLabel(item.sourceOrMethod);
                return (
                  <div
                    key={`${item.kind}-${item.id}`}
                    className="rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge tone={isDep ? "tahap" : "netral"}>
                            {isDep ? "Deposit" : "Penarikan (WD)"}
                          </Badge>
                          <Badge
                            tone={
                              item.status === "APPROVED"
                                ? "aktif"
                                : item.status === "REJECTED"
                                ? "ditolak"
                                : "menunggu"
                            }
                          >
                            {item.status === "APPROVED"
                              ? "Disetujui"
                              : item.status === "REJECTED"
                              ? "Ditolak"
                              : "Menunggu"}
                          </Badge>
                          <Badge tone={item.isStale ? "ditolak" : "netral"}>
                            Umur: {item.ageLabel}
                          </Badge>
                          {item.isLargeAmount && (
                            <Badge tone="menunggu">Nominal Besar</Badge>
                          )}
                          {item.hasCooldownActive && (
                            <Badge tone="ditolak">Masa Tunggu Rekening 24 Jam</Badge>
                          )}
                          {item.riskSignals?.map((sig) => (
                            <Badge
                              key={sig.key}
                              tone={sig.tone === "danger" ? "ditolak" : "menunggu"}
                            >
                              {sig.label}
                            </Badge>
                          ))}
                        </div>
                        {!isDep && item.firstCheckedById && (
                          <div className="text-[11px] text-amber-700 font-medium mt-1">
                            Pemeriksa 1: @{item.firstCheckedByUsername || "admin"} · Menunggu persetujuan kedua
                          </div>
                        )}
                        <div className="font-heading font-bold text-sm text-zinc-900 mt-1.5">
                          {item.fullName}{" "}
                          <span className="font-normal text-zinc-500">
                            (@{item.username} · {item.city})
                          </span>
                        </div>
                        <div className="text-xs text-zinc-500 mt-0.5">
                          {srcLabel}
                          {item.provider ? ` · ${formatGatewayProviderLabel(item.provider)}` : ""}
                          {item.maskedBankLabel ? ` · ${item.maskedBankLabel}` : ""} ·{" "}
                          {formatDateTimeId(item.createdAt)}
                        </div>
                      </div>

                      <div className="text-right font-mono">
                        <div className="text-base font-extrabold text-zinc-900">
                          {rp(item.grossAmount)}
                        </div>
                        {!isDep && (
                          <div className="text-[11px] text-zinc-500">
                            Fee {rp(item.feeAmount)} · Bersih {rp(item.netAmount)}
                          </div>
                        )}
                      </div>
                    </div>

                    {item.rejectReason && (
                      <div className="text-xs text-[#991B1B] bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                        Alasan penolakan: {item.rejectReason}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2">
                      {isDep && item.proofImageUrl && (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => setProofPreviewUrl(item.proofImageUrl || null)}
                        >
                          Lihat Bukti Transfer
                        </Button>
                      )}
                      {data.canApprove && item.status === "PENDING" && (
                        <>
                          {(() => {
                            const blockedSameChecker = Boolean(
                              !isDep &&
                                item.requiresSecondApproval &&
                                item.firstCheckedById &&
                                data.currentActorId &&
                                item.firstCheckedById === data.currentActorId
                            );
                            const approveLabel =
                              !isDep && item.requiresSecondApproval
                                ? item.firstCheckedById
                                  ? "Setujui Final"
                                  : "Periksa & Tandai"
                                : "Setujui";
                            return (
                              <>
                                <Button
                                  size="sm"
                                  disabled={submittingId === item.id || blockedSameChecker}
                                  onClick={() => handleReview(item, "APPROVE")}
                                >
                                  {approveLabel}
                                </Button>
                                <Button
                                  size="sm"
                                  variant="danger"
                                  disabled={submittingId === item.id}
                                  onClick={() => handleReview(item, "REJECT")}
                                >
                                  Tolak
                                </Button>
                                {blockedSameChecker && (
                                  <span className="text-[11px] text-amber-700">
                                    Anda pemeriksa pertama; persetujuan final harus oleh admin lain.
                                  </span>
                                )}
                              </>
                            );
                          })()}
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {data.queues.totalPages > 1 && (
            <MiniPager
              page={data.queues.page}
              totalItems={data.queues.totalItems}
              pageSize={20}
              onChange={setPage}
            />
          )}
        </Card>
      </div>

      {proofPreviewUrl && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Pratinjau bukti transfer"
          className="fixed inset-0 z-[70] bg-black/75 flex items-center justify-center p-4"
          onClick={() => setProofPreviewUrl(null)}
        >
          <div
            className="bg-white rounded-2xl p-4 max-w-lg w-full space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <span className="font-heading font-bold text-sm text-zinc-900">
                Bukti Transfer Deposit
              </span>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => setProofPreviewUrl(null)}
              >
                Tutup
              </Button>
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={proofPreviewUrl}
              alt="Bukti transfer member"
              className="w-full max-h-[70vh] object-contain rounded-xl border border-zinc-200"
            />
          </div>
        </div>
      )}

      {confirmState && (
        <ConfirmDialog
          open={confirmState.open}
          title={confirmState.title}
          description={confirmState.description}
          confirmLabel={confirmState.confirmLabel}
          variant={confirmState.variant}
          requireNote={confirmState.requireNote}
          noteLabel={confirmState.noteLabel}
          notePlaceholder={confirmState.notePlaceholder}
          onConfirm={(note) => confirmState.onConfirm(note)}
          onCancel={() => setConfirmState(null)}
        />
      )}
    </AppShell>
  );
}
