"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { ActionToast } from "@/components/ActionToast";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, DarkCard } from "@/components/ui/Card";
import { SkeletonCard } from "@/components/ui/SkeletonCard";
import { normalizeUserErrorMessage } from "@/lib/error-messages";
import {
  formatCycleStatusLabel,
  formatLedgerBucketLabel,
  formatRoleLabel,
} from "@/lib/ui-labels";

function rp(n: number): string {
  return `Rp${Math.round(n).toLocaleString("id-ID")}`;
}

interface BudgetContext {
  companyGrossInflow: number;
  companyWdFeeIncome: number;
  totalWdApproved: number;
  companyFreeCash: number;
  wdReserve: number;
  freeCashAfterReserve: number;
  budgetLimit10Pct: number;
  activePromoUsed: number;
  remainingBudget: number;
  depositBankFee: number;
  perAccountCost: number;
  maxRecommendedAccounts: number;
  requestedCount: number;
  requestedEstimatedCost: number;
  withinBudget: boolean;
}

interface PromoSubBatchRow {
  id: string;
  code: string;
  subBatchIndex: number;
  accountCount: number;
  processedCount: number;
  totalEstimatedCost: number;
  totalActualCost: number;
  status: string;
  workerStatus: string;
  workerStatusLabel: string;
  failureReason: string | null;
  activatedAt: string | null;
}

interface PromoBatchRow {
  id: string;
  code: string;
  kind: "NEW" | "REACTIVATION";
  accountCount: number;
  processedCount: number;
  subBatchTotal: number;
  perAccountCost: number;
  totalEstimatedCost: number;
  totalActualCost: number;
  status: string;
  statusLabel: string;
  workerStatus: string;
  workerStatusLabel: string;
  failureReason: string | null;
  requiresSecondApproval: boolean;
  firstCheckedById: string | null;
  creatorUsername: string;
  approvedByUsername: string | null;
  withdrawableTotal: number;
  createdAt: string;
  activatedAt: string | null;
  subBatches: PromoSubBatchRow[];
}

interface PendingSecondWdRow {
  id: string;
  promoBatchId: string | null;
  grossAmount: number;
  feeAmount: number;
  bankFee: number;
  netAmount: number;
  maskedBankLabel: string;
  firstCheckedById: string | null;
  creatorUsername: string;
  createdAt: string;
}

interface PromoAccountRow {
  id: string;
  username: string;
  fullName: string;
  city: string;
  promoBatchId: string | null;
  createdAt: string;
  wallet: {
    referralBalance: number;
    cycleWithdrawableBalance: number;
    totalWithdrawn: number;
  } | null;
  latestCycle: {
    cycleNumber: number;
    status: string;
    stage1LeftFilled: number;
    stage2LeftFilled: number;
    stage3LeftFilled: number;
  } | null;
}

interface InspectedAccount {
  id: string;
  username: string;
  fullName: string;
  city: string;
  promoBatchId: string | null;
  createdAt: string;
  maskedBank: string;
  wallet: {
    referralBalance: number;
    cycleWithdrawableBalance: number;
    totalWithdrawn: number;
  } | null;
  cycles: Array<{
    cycleNumber: number;
    status: string;
    stage1LeftFilled: number;
    stage2LeftFilled: number;
    stage3LeftFilled: number;
  }>;
  ledgerTransactions: Array<{
    id: string;
    type: string;
    bucket: string;
    amount: number;
    description: string;
    createdAt: string;
  }>;
}

export default function CorporatePromoPage() {
  const [role, setRole] = useState<string>("DEVELOPER");
  const [actorId, setActorId] = useState<string>("");
  const [budget, setBudget] = useState<BudgetContext | null>(null);
  const [batches, setBatches] = useState<PromoBatchRow[]>([]);
  const [pendingSecondWds, setPendingSecondWds] = useState<PendingSecondWdRow[]>([]);
  const [accounts, setAccounts] = useState<PromoAccountRow[]>([]);
  const [totalAccounts, setTotalAccounts] = useState(0);
  const [nextCursor, setNextCursor] = useState<number | null>(null);
  const [reactivableCount, setReactivableCount] = useState(0);
  const [fifoDominance, setFifoDominance] = useState<{
    totalStage1OpenSlots: number;
    promoStage1OpenSlots: number;
    promoSharePct: number;
  } | null>(null);

  const [accountCountInput, setAccountCountInput] = useState<number>(5);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [inspected, setInspected] = useState<InspectedAccount | null>(null);
  const [toast, setToast] = useState<{
    message: string;
    tone: "success" | "error";
  } | null>(null);

  const fetchPromoData = useCallback(
    async (opts?: {
      append?: boolean;
      cursor?: number;
      countOverride?: number;
      summaryOnly?: boolean;
    }) => {
      try {
        setLoadError(null);
        const count = opts?.countOverride ?? accountCountInput;
        const params = new URLSearchParams({
          requestedCount: String(count),
          ...(opts?.summaryOnly ? { summaryOnly: "1" } : {}),
          q: searchQuery,
          status: statusFilter,
          cursor: String(opts?.cursor ?? 0),
        });
        const res = await fetch(`/api/corporate/promo?${params.toString()}`, {
          cache: "no-store",
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(
            normalizeUserErrorMessage(data.error, "Gagal memuat data Member Promosi.")
          );
        }
        setRole(data.role);
        setActorId(data.actorId ?? "");
        if (data.budgetContext !== undefined) {
          setBudget(data.budgetContext);
        }
        setBatches(data.batches ?? []);
        setPendingSecondWds(data.pendingSecondWds ?? []);
        if (!opts?.summaryOnly) {
          setTotalAccounts(data.totalAccounts ?? 0);
          setNextCursor(data.nextCursor ?? null);
          setReactivableCount(data.reactivableCount ?? 0);
          setFifoDominance(data.fifoDominance ?? null);
          if (opts?.append) {
            setAccounts((prev) => [...prev, ...(data.accounts ?? [])]);
          } else {
            setAccounts(data.accounts ?? []);
          }
        }
      } catch (err) {
        setLoadError(
          normalizeUserErrorMessage(err, "Gagal memuat halaman Member Promosi.")
        );
      } finally {
        setLoading(false);
      }
    },
    [accountCountInput, searchQuery, statusFilter]
  );

  useEffect(() => {
    void fetchPromoData();
  }, [fetchPromoData]);

  // Polling ringan summaryOnly hanya saat tab terlihat dan ada program dalam antrean/berjalan
  useEffect(() => {
    const hasActiveJob = batches.some(
      (b) =>
        b.status === "ACTIVE" &&
        (b.workerStatus === "QUEUED" || b.workerStatus === "RUNNING")
    );
    if (!hasActiveJob) return;

    let timer: ReturnType<typeof setInterval> | null = null;
    const syncTimer = () => {
      if (timer) {
        clearInterval(timer);
        timer = null;
      }
      if (document.visibilityState === "visible") {
        timer = setInterval(() => {
          void fetchPromoData({ summaryOnly: true });
        }, 2500);
      }
    };

    syncTimer();
    document.addEventListener("visibilitychange", syncTimer);
    return () => {
      if (timer) clearInterval(timer);
      document.removeEventListener("visibilitychange", syncTimer);
    };
  }, [batches, fetchPromoData]);

  const handleSimulateCount = async (count: number) => {
    const safe = Math.min(200, Math.max(1, Math.floor(count || 1)));
    setAccountCountInput(safe);
    try {
      const res = await fetch("/api/corporate/promo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "SIMULATE", accountCount: safe }),
      });
      const data = await res.json();
      if (res.ok && data.budgetContext) {
        setBudget(data.budgetContext);
      }
    } catch {
      // Abaikan error simulasi ringan
    }
  };

  const handleCreateBatch = async () => {
    if (!budget?.withinBudget) return;
    setBusyKey("CREATE_BATCH");
    try {
      const res = await fetch("/api/corporate/promo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "CREATE_BATCH",
          accountCount: accountCountInput,
          idempotencyKey: `promo-batch-${Date.now()}-${Math.random()
            .toString(36)
            .slice(2, 8)}`,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(
          normalizeUserErrorMessage(data.error, "Gagal membuat batch promosi.")
        );
      }
      setToast({
        message:
          data.batch?.status === "PENDING_SECOND_APPROVAL"
            ? `Batch ${data.batch.code} dibuat dan menunggu persetujuan kedua (nominal >= Rp2.000.000).`
            : `Batch ${data.batch.code} berhasil dibuat dan ${data.batch.accountCount} akun aktif di antrean.`,
        tone: "success",
      });
      await fetchPromoData();
    } catch (err) {
      setToast({
        message: normalizeUserErrorMessage(err, "Gagal membuat batch promosi."),
        tone: "error",
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleSecondApproveBatch = async (batchId: string) => {
    setBusyKey(`APPROVE_BATCH_${batchId}`);
    try {
      const res = await fetch("/api/corporate/promo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "APPROVE_BATCH_SECOND", batchId }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(
          normalizeUserErrorMessage(data.error, "Gagal menyetujui batch promosi.")
        );
      }
      setToast({
        message: `Batch ${data.batch?.code ?? ""} berhasil disetujui dan diaktifkan.`,
        tone: "success",
      });
      await fetchPromoData();
    } catch (err) {
      setToast({
        message: normalizeUserErrorMessage(err, "Gagal menyetujui batch promosi."),
        tone: "error",
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleReactivateBatch = async () => {
    setBusyKey("REACTIVATE_BATCH");
    try {
      const res = await fetch("/api/corporate/promo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "CREATE_REACTIVATION_BATCH",
          idempotencyKey: `promo-react-${Date.now()}-${Math.random()
            .toString(36)
            .slice(2, 8)}`,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(
          normalizeUserErrorMessage(data.error, "Gagal menjalankan batch reaktivasi.")
        );
      }
      setToast({
        message: `Batch reaktivasi ${data.batch?.code ?? ""} aktif untuk ${data.batch?.accountCount ?? 0} akun.`,
        tone: "success",
      });
      await fetchPromoData();
    } catch (err) {
      setToast({
        message: normalizeUserErrorMessage(err, "Gagal menjalankan reaktivasi batch."),
        tone: "error",
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleRetryActivation = async (batch: PromoBatchRow) => {
    setBusyKey(`RETRY_BATCH_${batch.id}`);
    try {
      const res = await fetch("/api/corporate/promo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "RETRY_ACTIVATION", batchId: batch.id }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(
          normalizeUserErrorMessage(data.error, "Gagal melanjutkan aktivasi batch.")
        );
      }
      setToast({
        message: `Aktivasi batch ${batch.code} berhasil diselesaikan.`,
        tone: "success",
      });
      await fetchPromoData();
    } catch (err) {
      setToast({
        message: normalizeUserErrorMessage(err, "Gagal melanjutkan aktivasi batch."),
        tone: "error",
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleCancelProgram = async (batch: PromoBatchRow) => {
    setBusyKey(`CANCEL_BATCH_${batch.id}`);
    try {
      const res = await fetch("/api/corporate/promo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "CANCEL_PROGRAM", batchId: batch.id }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(
          normalizeUserErrorMessage(data.error, "Gagal membatalkan program promosi.")
        );
      }
      setToast({
        message: `Program ${batch.code} dibatalkan dan sisa anggaran tereservasi dilepas.`,
        tone: "success",
      });
      await fetchPromoData();
    } catch (err) {
      setToast({
        message: normalizeUserErrorMessage(err, "Gagal membatalkan program promosi."),
        tone: "error",
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleWithdrawBatch = async (batch: PromoBatchRow) => {
    setBusyKey(`WD_BATCH_${batch.id}`);
    try {
      const res = await fetch("/api/corporate/promo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "WITHDRAW_BATCH",
          batchId: batch.id,
          idempotencyKey: `promo-wd-${batch.id}-${Date.now()}`,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(
          normalizeUserErrorMessage(data.error, "Gagal menarik hasil batch promosi.")
        );
      }
      setToast({
        message: data.requiresSecondApproval
          ? `Pengajuan WD batch ${batch.code} (Rp${Number(
              data.withdrawal?.grossAmount ?? 0
            ).toLocaleString("id-ID")}) menunggu persetujuan kedua.`
          : `WD batch ${batch.code} selesai: bersih Rp${Number(
              data.withdrawal?.netAmount ?? 0
            ).toLocaleString("id-ID")} dikreditkan ke Saldo Pengembang.`,
        tone: "success",
      });
      await fetchPromoData();
    } catch (err) {
      setToast({
        message: normalizeUserErrorMessage(err, "Gagal menarik hasil batch."),
        tone: "error",
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleSecondApproveWd = async (withdrawalId: string) => {
    setBusyKey(`APPROVE_WD_${withdrawalId}`);
    try {
      const res = await fetch("/api/corporate/promo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "APPROVE_WD_SECOND", withdrawalId }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(
          normalizeUserErrorMessage(data.error, "Gagal menyetujui WD batch promosi.")
        );
      }
      setToast({
        message: `WD batch promosi disetujui. Bersih Rp${Number(
          data.withdrawal?.netAmount ?? 0
        ).toLocaleString("id-ID")} masuk Saldo Pengembang.`,
        tone: "success",
      });
      await fetchPromoData();
    } catch (err) {
      setToast({
        message: normalizeUserErrorMessage(err, "Gagal menyetujui WD batch promosi."),
        tone: "error",
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleInspectAccount = async (userId: string) => {
    setBusyKey(`INSPECT_${userId}`);
    try {
      const res = await fetch("/api/corporate/promo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "INSPECT_ACCOUNT", userId }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(
          normalizeUserErrorMessage(data.error, "Gagal memeriksa akun promosi.")
        );
      }
      setInspected(data.account);
    } catch (err) {
      setToast({
        message: normalizeUserErrorMessage(err, "Gagal memuat detail akun promosi."),
        tone: "error",
      });
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <AppShell role={role} activeSection="corporate" breadcrumb="Member Promosi Perusahaan">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold text-zinc-900 tracking-tight">
              Member Promosi Perusahaan
            </h1>
            <p className="text-sm text-zinc-600 mt-1">
              Simulasi anggaran maksimal 10% kas bebas, pembuatan batch akun
              promosi, pemantauan antrean FIFO, dan penarikan hasil per batch.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="tahap">{formatRoleLabel(role)}</Badge>
            <Link
              href="/corporate"
              className="inline-flex items-center min-h-[44px] px-4 py-2 rounded-xl border border-[#E5E7EB] bg-white text-xs font-semibold text-zinc-800 hover:bg-zinc-50 transition"
            >
              Kembali ke Panel Korporat
            </Link>
          </div>
        </div>

        {loading ? (
          <div className="space-y-4">
            <SkeletonCard />
            <SkeletonCard />
          </div>
        ) : loadError ? (
          <Card padding="lg" className="space-y-3 border-red-200 bg-red-50/40">
            <div className="text-sm font-bold text-red-700">{loadError}</div>
            <Button onClick={() => fetchPromoData()}>Coba Lagi</Button>
          </Card>
        ) : (
          <>
            {/* KARTU ANGGARAN & SIMULATOR (KHUSUS DEVELOPER) */}
            {budget && (
              <DarkCard padding="lg" className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-[11px] font-bold uppercase tracking-wider text-amber-400">
                      SIMULATOR & BATAS ANGGARAN 10% KAS BEBAS
                    </div>
                    <div className="text-xs text-zinc-300 mt-0.5">
                      Kas bebas perusahaan setelah cadangan WD menentukan batas
                      maksimum kumulatif program promosi.
                    </div>
                  </div>
                  <Badge tone={budget.withinBudget ? "aktif" : "ditolak"}>
                    {budget.withinBudget ? "Dalam Batas Aman" : "Melebihi Batas 10%"}
                  </Badge>
                </div>

                <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="rounded-xl bg-zinc-900/90 border border-zinc-800 p-3.5">
                    <div className="text-xs text-zinc-300">
                      Kas Bebas Setelah Cadangan
                    </div>
                    <div className="font-mono text-lg font-extrabold text-white mt-1 tabular-nums">
                      {rp(budget.freeCashAfterReserve)}
                    </div>
                    <div className="text-[11px] text-zinc-400 mt-0.5">
                      Cadangan WD: {rp(budget.wdReserve)}
                    </div>
                  </div>
                  <div className="rounded-xl bg-zinc-900/90 border border-zinc-800 p-3.5">
                    <div className="text-xs text-zinc-300">
                      Batas Maksimum 10%
                    </div>
                    <div className="font-mono text-lg font-extrabold text-amber-300 mt-1 tabular-nums">
                      {rp(budget.budgetLimit10Pct)}
                    </div>
                    <div className="text-[11px] text-zinc-400 mt-0.5">
                      Terpakai: {rp(budget.activePromoUsed)}
                    </div>
                  </div>
                  <div className="rounded-xl bg-zinc-900/90 border border-zinc-800 p-3.5">
                    <div className="text-xs text-zinc-300">
                      Sisa Anggaran Promosi
                    </div>
                    <div className="font-mono text-lg font-extrabold text-emerald-400 mt-1 tabular-nums">
                      {rp(budget.remainingBudget)}
                    </div>
                    <div className="text-[11px] text-zinc-400 mt-0.5">
                      Maks saran: {budget.maxRecommendedAccounts} akun
                    </div>
                  </div>
                  <div className="rounded-xl bg-zinc-900/90 border border-zinc-800 p-3.5">
                    <div className="text-xs text-zinc-300">
                      Estimasi Biaya Batch
                    </div>
                    <div className="font-mono text-lg font-extrabold text-white mt-1 tabular-nums">
                      {rp(budget.requestedEstimatedCost)}
                    </div>
                    <div className="text-[11px] text-zinc-400 mt-0.5">
                      {rp(budget.perAccountCost)} / akun (estimasi)
                    </div>
                  </div>
                </div>

                {role === "DEVELOPER" && (
                  <div className="rounded-xl bg-zinc-900/90 border border-zinc-800 p-4 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
                    <div className="space-y-2 flex-1">
                      <label
                        htmlFor="promo-account-count"
                        className="block text-xs font-semibold text-zinc-200"
                      >
                        Total akun program promosi baru (1–200, otomatis dipecah per 25 akun)
                      </label>
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          id="promo-account-count"
                          type="number"
                          min={1}
                          max={200}
                          value={accountCountInput}
                          onChange={(e) =>
                            void handleSimulateCount(Number(e.target.value))
                          }
                          className="w-28 min-h-[44px] px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-700 text-white font-mono text-sm"
                        />
                        {[1, 5, 25, 50, 100].map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => void handleSimulateCount(preset)}
                            className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-semibold border transition ${
                              accountCountInput === preset
                                ? "bg-amber-500 text-zinc-950 border-amber-400"
                                : "bg-zinc-950 text-zinc-200 border-zinc-700 hover:bg-zinc-800"
                            }`}
                          >
                            {preset} akun
                          </button>
                        ))}
                      </div>
                        {accountCountInput > 25 && (
                        <p className="text-xs text-sky-300">
                          Program akan dipecah otomatis menjadi{" "}
                          {Math.ceil(accountCountInput / 25)} sub-batch (maks. 25
                          akun per sub-batch) dan diproses berurutan oleh worker.
                        </p>
                      )}
                      {budget.requestedEstimatedCost >= 2_000_000 && (
                        <p className="text-xs text-amber-300">
                          Nominal batch Rp2.000.000 ke atas memerlukan
                          persetujuan kedua dari admin/pengembang lain sebelum
                          diaktifkan.
                        </p>
                      )}
                      {fifoDominance && fifoDominance.promoSharePct >= 30 && (
                        <p className="text-xs text-amber-200">
                          Peringatan antrean FIFO: Posisi promosi saat ini
                          mengisi {fifoDominance.promoSharePct}% slot Tahap 1
                          yang belum penuh ({fifoDominance.promoStage1OpenSlots}{" "}
                          dari {fifoDominance.totalStage1OpenSlots} slot).
                          Pertimbangkan jeda agar antrean member organik tetap
                          seimbang.
                        </p>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        onClick={handleCreateBatch}
                        disabled={!budget.withinBudget || busyKey === "CREATE_BATCH"}
                        loading={busyKey === "CREATE_BATCH"}
                      >
                        Buat & Aktifkan Batch ({accountCountInput} Akun)
                      </Button>
                    </div>
                  </div>
                )}
              </DarkCard>
            )}

            {/* ANTREAN PERSETUJUAN KEDUA (MAKER-CHECKER) */}
            {(batches.some((b) => b.status === "PENDING_SECOND_APPROVAL") ||
              pendingSecondWds.length > 0) && (
              <Card padding="lg" className="space-y-4 border-amber-300 bg-amber-50/40">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-bold text-zinc-900">
                      Menunggu Persetujuan Kedua (Maker-Checker)
                    </h2>
                    <p className="text-xs text-zinc-600">
                      Transaksi bernilai Rp2.000.000 ke atas wajib disetujui oleh
                      admin atau pengembang yang berbeda.
                    </p>
                  </div>
                </div>

                <div className="space-y-2.5">
                  {batches
                    .filter((b) => b.status === "PENDING_SECOND_APPROVAL")
                    .map((b) => {
                      const canApprove =
                        b.firstCheckedById !== actorId;
                      return (
                        <div
                          key={b.id}
                          className="rounded-xl border border-amber-200 bg-white p-3.5 flex flex-wrap items-center justify-between gap-3"
                        >
                          <div>
                            <div className="text-sm font-bold text-zinc-900">
                              Aktivasi Batch {b.code} ({b.accountCount} akun)
                            </div>
                            <div className="text-xs text-zinc-600">
                              Estimasi: {rp(b.totalEstimatedCost)} • Dibuat oleh @
                              {b.creatorUsername}
                            </div>
                          </div>
                          <Button
                            onClick={() => handleSecondApproveBatch(b.id)}
                            disabled={!canApprove || busyKey === `APPROVE_BATCH_${b.id}`}
                            loading={busyKey === `APPROVE_BATCH_${b.id}`}
                          >
                            {canApprove
                              ? "Setujui & Aktifkan"
                              : "Menunggu Pemeriksa Lain"}
                          </Button>
                        </div>
                      );
                    })}

                  {pendingSecondWds.map((w) => {
                    const canApprove = w.firstCheckedById !== actorId;
                    return (
                      <div
                        key={w.id}
                        className="rounded-xl border border-amber-200 bg-white p-3.5 flex flex-wrap items-center justify-between gap-3"
                      >
                        <div>
                          <div className="text-sm font-bold text-zinc-900">
                            WD Batch Promosi • Kotor {rp(w.grossAmount)} → Bersih{" "}
                            {rp(w.netAmount)}
                          </div>
                          <div className="text-xs text-zinc-600">
                            Tujuan: {w.maskedBankLabel} • Diajukan oleh @
                            {w.creatorUsername}
                          </div>
                        </div>
                        <Button
                          onClick={() => handleSecondApproveWd(w.id)}
                          disabled={!canApprove || busyKey === `APPROVE_WD_${w.id}`}
                          loading={busyKey === `APPROVE_WD_${w.id}`}
                        >
                          {canApprove
                            ? "Setujui WD Batch"
                            : "Menunggu Pemeriksa Lain"}
                        </Button>
                      </div>
                    );
                  })}
                </div>
              </Card>
            )}

            {/* REAKTIVASI & DAFTAR BATCH (ADMIN_MEMBER: READ-ONLY PROGRES) */}
            {(role === "DEVELOPER" || role === "ADMIN_MEMBER") && (
              <Card padding="lg" className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-bold text-zinc-900">
                      Riwayat & Progres Program Promosi
                    </h2>
                    <p className="text-xs text-zinc-600">
                      {role === "DEVELOPER"
                        ? "Penarikan hasil per batch memotong biaya admin 10% dan biaya bank WD, lalu mengkreditkan bersih ke Saldo Pengembang."
                        : "Tampilan pantauan progres sub-batch (hanya baca). Pembuatan dan penarikan batch hanya dilakukan oleh Pengembang Sistem."}
                    </p>
                  </div>
                  {role === "DEVELOPER" && reactivableCount > 0 && (
                    <Button
                      variant="secondary"
                      onClick={handleReactivateBatch}
                      disabled={busyKey === "REACTIVATE_BATCH"}
                      loading={busyKey === "REACTIVATE_BATCH"}
                    >
                      Reaktivasi Batch ({reactivableCount} Akun Siap Siklus Baru)
                    </Button>
                  )}
                </div>

                {batches.length === 0 ? (
                  <div className="text-sm text-zinc-500 py-4 text-center">
                    Belum ada batch promosi yang dibuat.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {batches.map((b) => {
                      const doneSubs = b.subBatches.filter(
                        (s) => s.workerStatus === "DONE"
                      ).length;
                      const canRetry =
                        b.status === "ACTIVE" &&
                        (b.workerStatus === "FAILED" || !b.activatedAt);
                      const canCancel =
                        b.status === "PENDING_SECOND_APPROVAL" ||
                        (b.status === "ACTIVE" && b.workerStatus !== "DONE");
                      return (
                        <div
                          key={b.id}
                          className="rounded-xl border border-[#E5E7EB] p-3.5 space-y-2.5"
                        >
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div className="space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-mono text-sm font-bold text-zinc-900">
                                  {b.code}
                                </span>
                                <Badge
                                  tone={
                                    b.workerStatus === "DONE"
                                      ? "aktif"
                                      : b.workerStatus === "FAILED"
                                      ? "ditolak"
                                      : b.status === "CANCELLED"
                                      ? "netral"
                                      : "menunggu"
                                  }
                                >
                                  {b.workerStatusLabel}
                                </Badge>
                                <Badge tone="netral">
                                  {b.kind === "REACTIVATION"
                                    ? "Reaktivasi"
                                    : "Batch Baru"}
                                </Badge>
                                {b.subBatchTotal > 1 && (
                                  <Badge tone="info">
                                    {doneSubs}/{b.subBatchTotal} sub-batch
                                  </Badge>
                                )}
                              </div>
                              <div className="text-xs text-zinc-600">
                                Progres:{" "}
                                <span className="font-mono font-bold text-zinc-900">
                                  {b.processedCount}/{b.accountCount}
                                </span>{" "}
                                akun • Biaya aktual{" "}
                                {rp(b.totalActualCost || b.totalEstimatedCost)}
                                {role === "DEVELOPER" && (
                                  <>
                                    {" "}
                                    • Saldo siap WD:{" "}
                                    <span className="font-mono font-bold text-zinc-900">
                                      {rp(b.withdrawableTotal)}
                                    </span>
                                  </>
                                )}
                              </div>
                              {b.failureReason && (
                                <div className="text-xs text-red-700 font-medium">
                                  Kendala: {b.failureReason}
                                </div>
                              )}
                            </div>
                            {role === "DEVELOPER" && (
                              <div className="flex flex-wrap items-center gap-2">
                                {canRetry && (
                                  <Button
                                    variant="secondary"
                                    onClick={() => handleRetryActivation(b)}
                                    disabled={busyKey === `RETRY_BATCH_${b.id}`}
                                    loading={busyKey === `RETRY_BATCH_${b.id}`}
                                  >
                                    Lanjutkan / Coba Ulang
                                  </Button>
                                )}
                                {canCancel && (
                                  <Button
                                    variant="secondary"
                                    onClick={() => handleCancelProgram(b)}
                                    disabled={busyKey === `CANCEL_BATCH_${b.id}`}
                                    loading={busyKey === `CANCEL_BATCH_${b.id}`}
                                  >
                                    Batalkan Sisa
                                  </Button>
                                )}
                                <Button
                                  variant="secondary"
                                  onClick={() => handleWithdrawBatch(b)}
                                  disabled={
                                    b.status !== "ACTIVE" ||
                                    b.withdrawableTotal < 10_000 ||
                                    busyKey === `WD_BATCH_${b.id}`
                                  }
                                  loading={busyKey === `WD_BATCH_${b.id}`}
                                >
                                  Tarik Hasil Batch
                                </Button>
                              </div>
                            )}
                          </div>

                          {b.subBatches.length > 1 && (
                            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2 pt-1">
                              {b.subBatches.map((sb) => (
                                <div
                                  key={sb.id}
                                  className="rounded-lg bg-zinc-50 border border-zinc-200 px-2.5 py-2 text-[11px] flex items-center justify-between gap-2"
                                >
                                  <span className="font-mono font-semibold text-zinc-800">
                                    #{sb.subBatchIndex} ({sb.processedCount}/
                                    {sb.accountCount})
                                  </span>
                                  <span className="text-zinc-600">
                                    {sb.workerStatusLabel}
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </Card>
            )}

            {/* DIREKTORI AKUN PROMOSI */}
            {role === "DEVELOPER" && (
              <Card padding="lg" className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-bold text-zinc-900">
                      Pemantauan Akun Promosi ({totalAccounts})
                    </h2>
                    <p className="text-xs text-zinc-600">
                      Pemeriksaan detail akun dicatat ke audit log untuk menjaga
                      transparansi internal.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="search"
                      aria-label="Cari nama, username, atau kota akun promosi"
                      placeholder="Cari nama, username, kota..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="min-h-[44px] px-3 py-2 rounded-xl border border-[#E5E7EB] text-sm w-full sm:w-56"
                    />
                    <select
                      aria-label="Filter status siklus akun promosi"
                      value={statusFilter}
                      onChange={(e) => setStatusFilter(e.target.value)}
                      className="min-h-[44px] px-3 py-2 rounded-xl border border-[#E5E7EB] text-sm bg-white"
                    >
                      <option value="ALL">Semua Status Siklus</option>
                      <option value="STAGE_1_ACTIVE">Siklus Tahap 1 Aktif</option>
                      <option value="STAGE_2_ACTIVE">Siklus Tahap 2 Aktif</option>
                      <option value="STAGE_3_ACTIVE">Siklus Tahap 3 Aktif</option>
                      <option value="RESET_AWAITING_DEPOSIT">
                        Menunggu Deposit Siklus Baru
                      </option>
                    </select>
                  </div>
                </div>

                {accounts.length === 0 ? (
                  <div className="text-sm text-zinc-500 py-4 text-center">
                    Tidak ada akun promosi yang cocok dengan filter.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {accounts.map((acc) => {
                      const readyBalance =
                        (acc.wallet?.referralBalance ?? 0) +
                        (acc.wallet?.cycleWithdrawableBalance ?? 0);
                      return (
                        <div
                          key={acc.id}
                          className="rounded-xl border border-[#E5E7EB] p-3.5 flex flex-wrap items-center justify-between gap-3"
                        >
                          <div className="space-y-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-bold text-zinc-900">
                                {acc.fullName}
                              </span>
                              <span className="text-xs text-zinc-500">
                                @{acc.username} • {acc.city}
                              </span>
                              <Badge tone="menunggu">Promosi Perusahaan</Badge>
                            </div>
                            <div className="text-xs text-zinc-600">
                              {acc.latestCycle
                                ? `Siklus #${acc.latestCycle.cycleNumber} (${formatCycleStatusLabel(
                                    acc.latestCycle.status
                                  )})`
                                : "Belum ada siklus"}{" "}
                              • Siap WD:{" "}
                              <span className="font-mono font-bold text-zinc-900">
                                {rp(readyBalance)}
                              </span>
                            </div>
                          </div>
                          <Button
                            variant="secondary"
                            onClick={() => handleInspectAccount(acc.id)}
                            loading={busyKey === `INSPECT_${acc.id}`}
                          >
                            Periksa
                          </Button>
                        </div>
                      );
                    })}
                    {nextCursor !== null && (
                      <div className="pt-2 text-center">
                        <Button
                          variant="secondary"
                          onClick={() =>
                            fetchPromoData({ append: true, cursor: nextCursor })
                          }
                        >
                          Muat Lebih Banyak
                        </Button>
                      </div>
                    )}
                  </div>
                )}
              </Card>
            )}
          </>
        )}
      </div>

      {/* MODAL INSPEKSI AKUN PROMOSI */}
      {inspected && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Detail Akun Promosi"
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-2xl max-w-lg w-full max-h-[85vh] overflow-y-auto p-5 space-y-4 shadow-xl">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-zinc-900">
                  {inspected.fullName}
                </h3>
                <p className="text-xs text-zinc-600">
                  @{inspected.username} • {inspected.city} • {inspected.maskedBank}
                </p>
              </div>
              <Button variant="secondary" onClick={() => setInspected(null)}>
                Tutup
              </Button>
            </div>
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-zinc-50 border border-zinc-200 p-2.5">
                <div className="text-[11px] text-zinc-500">Referral</div>
                <div className="font-mono text-sm font-bold text-zinc-900">
                  {rp(inspected.wallet?.referralBalance ?? 0)}
                </div>
              </div>
              <div className="rounded-xl bg-zinc-50 border border-zinc-200 p-2.5">
                <div className="text-[11px] text-zinc-500">Siklus</div>
                <div className="font-mono text-sm font-bold text-zinc-900">
                  {rp(inspected.wallet?.cycleWithdrawableBalance ?? 0)}
                </div>
              </div>
              <div className="rounded-xl bg-zinc-50 border border-zinc-200 p-2.5">
                <div className="text-[11px] text-zinc-500">Sudah WD</div>
                <div className="font-mono text-sm font-bold text-zinc-900">
                  {rp(inspected.wallet?.totalWithdrawn ?? 0)}
                </div>
              </div>
            </div>
            <div className="space-y-1.5">
              <div className="text-xs font-bold text-zinc-700">
                Riwayat Ledger Terakhir
              </div>
              {inspected.ledgerTransactions.length === 0 ? (
                <div className="text-xs text-zinc-500">Belum ada transaksi.</div>
              ) : (
                <div className="space-y-1.5">
                  {inspected.ledgerTransactions.map((l) => (
                    <div
                      key={l.id}
                      className="rounded-lg border border-zinc-200 p-2 text-xs flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-zinc-900 truncate">
                          {l.description}
                        </div>
                        <div className="text-[11px] text-zinc-500">
                          {formatLedgerBucketLabel(l.bucket)}
                        </div>
                      </div>
                      <span
                        className={`font-mono font-bold shrink-0 ${
                          l.amount >= 0 ? "text-emerald-700" : "text-red-700"
                        }`}
                      >
                        {l.amount >= 0 ? `+${rp(l.amount)}` : rp(l.amount)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {toast && (
        <ActionToast
          message={toast.message}
          type={toast.tone}
          onDone={() => setToast(null)}
        />
      )}
    </AppShell>
  );
}
