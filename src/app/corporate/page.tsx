"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, Lock, Snowflake, Unlock } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import {
  AdminResetPasswordModal,
  AdminUnlockBankModal,
  type CorporateMemberRow,
} from "@/components/AdminHelpModals";
import { isBankCooldownActive } from "@/lib/admin-assistance";
import { ActionToast } from "@/components/ActionToast";
import { MiniPager } from "@/components/MiniPager";
import { Card, DarkCard, StatCard } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { MoneyText } from "@/components/ui/MoneyText";
import { EmptyState } from "@/components/ui/EmptyState";
import { SkeletonCard } from "@/components/ui/SkeletonCard";
import { StatusBanner } from "@/components/ui/StatusBanner";
import { inputBaseClass } from "@/components/ui/FormField";
import { formatCycleStatusId } from "@/lib/dashboard-helpers";
import {
  formatCycleStatusLabel,
  formatGatewayStatusLabel,
  formatPaymentMethodLabel,
  formatRoleLabel,
  formatWithdrawalSourceLabel,
} from "@/lib/ui-labels";
import {
  CRITICAL_CONFIRM_WORD,
  formatControlActionLabel,
  formatControlStatusLabel,
  formatControlSuccessToast,
  formatMemberControlSuccessToast,
  getCriticalControlMeta,
  getMemberControlMeta,
  type CriticalImpactDetails,
  type GlobalFreezeKey,
} from "@/lib/critical-controls";
import {
  normalizeUserErrorMessage,
  SETTING_KEY_LABELS,
} from "@/lib/error-messages";

const rp = (n: number) => `Rp${Math.round(n).toLocaleString("id-ID")}`;

export default function CorporatePortalPage() {
  const [overview, setOverview] = useState<Record<string, unknown> | null>(null);
  const [deposits, setDeposits] = useState<
    Array<{
      id: string;
      cycleNumber?: number;
      uniqueCode?: number;
      paymentMethod?: string;
      totalAmount: number;
      status: string;
      proofImageUrl: string;
      createdAt?: string;
      riskSignals?: Array<{ key: string; label: string; tone: "warning" | "danger" }>;
      user: { username: string; fullName: string; city: string };
    }>
  >([]);
  const [withdrawals, setWithdrawals] = useState<
    Array<{
      id: string;
      sourceType: string;
      grossAmount: number;
      netAmount: number;
      maskedBankLabel?: string;
      status: string;
      requiresSecondApproval?: boolean;
      firstCheckedById?: string | null;
      firstCheckedAt?: string | null;
      firstCheckedByUsername?: string | null;
      riskSignals?: Array<{ key: string; label: string; tone: "warning" | "danger" }>;
      user: { username: string; fullName: string };
    }>
  >([]);
  const [members, setMembers] = useState<CorporateMemberRow[]>([]);
  const [resetTarget, setResetTarget] = useState<CorporateMemberRow | null>(null);
  const [unlockTarget, setUnlockTarget] = useState<CorporateMemberRow | null>(null);
  const [memberTotal, setMemberTotal] = useState(0);
  const [memberNextCursor, setMemberNextCursor] = useState<number | null>(null);
  const [memberFilterCity, setMemberFilterCity] = useState("ALL");
  const [memberFilterStatus, setMemberFilterStatus] = useState("ALL");
  const [memberSearch, setMemberSearch] = useState("");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [tickets, setTickets] = useState<
    Array<{
      id: string;
      subject: string;
      status: string;
      adminUnreadCount?: number;
      resolutionNote: string | null;
      resolvedAt: string | null;
      createdAt?: string;
      updatedAt?: string;
      user: { username: string; fullName: string; city: string };
      resolvedBy: { username: string } | null;
    }>
  >([]);
  const [companyPayForm, setCompanyPayForm] = useState({
    bankName: "",
    accountNumber: "",
    accountHolder: "",
    qrisMerchant: "",
    qrisImageUrl: "" as string | null,
    isLocked: false,
    lockNow: false,
  });
  const [qrisUploadFile, setQrisUploadFile] = useState<File | null>(null);
  const [isFreezeEditMode, setIsFreezeEditMode] = useState(false);
  const [controlSubmittingKey, setControlSubmittingKey] = useState<string | null>(null);
  const [isPaymentEditMode, setIsPaymentEditMode] = useState(false);
  const [isDevConfigEditMode, setIsDevConfigEditMode] = useState(false);
  const [devConfigForm, setDevConfigForm] = useState({
    APP_NAME: "ARUNIKA",
    WD_FEE_PERCENT: "10",
    WD_COMPANY_SHARE_PERCENT: "80",
    WD_DEVELOPER_SHARE_PERCENT: "20",
    DEPOSIT_BANK_FEE: "5000",
    WD_BANK_FEE: "5000",
    GATEWAY_QRIS_ENABLED: "true",
    GATEWAY_VA_ENABLED: "true",
    GATEWAY_DISBURSEMENT_ENABLED: "true",
  });
  const [feedback, setFeedback] = useState("");
  const [feedbackType, setFeedbackType] = useState<"success" | "error">("success");
  const [depPage, setDepPage] = useState(1);
  const [wdPage, setWdPage] = useState(1);
  const [memberPage, setMemberPage] = useState(1);
  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    title: string;
    description: string;
    confirmLabel?: string;
    variant?: "danger" | "primary";
    requireNote?: boolean;
    noteLabel?: string;
    notePlaceholder?: string;
    impactDetails?: CriticalImpactDetails;
    requireConfirmWord?: string;
    onConfirm: (note: string, confirmWord?: string) => Promise<void> | void;
  } | null>(null);
  const [loading, setLoading] = useState(true);

  const notify = (message: string, type: "success" | "error" = "success") => {
    setFeedbackType(type);
    setFeedback(message);
  };

  async function loadAll() {
    setLoadError(null);
    try {
      const ovRes = await fetch("/api/corporate/overview");
      if (ovRes.status === 401 || ovRes.status === 403) {
        window.location.href = "/login";
        return;
      }
      if (!ovRes.ok) {
        setLoadError("Gagal memuat ringkasan korporat. Silakan coba lagi.");
        return;
      }
      const ov = await ovRes.json().catch(() => null);
      if (!ov?.role) {
        setLoadError("Respons server korporat tidak valid.");
        return;
      }
      setOverview(ov);

      if (ov.role === "ADMIN_MEMBER" || ov.role === "DEVELOPER") {
        const [depRes, wdRes, memRes, tRes, payRes] = await Promise.all([
          fetch("/api/deposits"),
          fetch("/api/withdrawals"),
          fetch("/api/admin/members"),
          fetch("/api/tickets"),
          fetch("/api/company-payment"),
        ]);
        if (depRes.ok) setDeposits((await depRes.json()).deposits || []);
        if (wdRes.ok) setWithdrawals((await wdRes.json()).withdrawals || []);
        if (memRes.ok) {
          const memJson = await memRes.json();
          setMembers(memJson.members || []);
          setMemberTotal(memJson.totalMatching ?? (memJson.members?.length || 0));
          setMemberNextCursor(memJson.nextCursor ?? null);
        }
        if (tRes.ok) setTickets((await tRes.json()).tickets || []);
        if (ov.settings && Array.isArray(ov.settings)) {
          const sMap = new Map(
            (ov.settings as Array<{ key: string; value: string }>).map((s) => [
              s.key,
              s.value,
            ])
          );
          setDevConfigForm({
            APP_NAME: sMap.get("APP_NAME") || "ARUNIKA",
            WD_FEE_PERCENT: sMap.get("WD_FEE_PERCENT") || "10",
            WD_COMPANY_SHARE_PERCENT:
              sMap.get("WD_COMPANY_SHARE_PERCENT") || "80",
            WD_DEVELOPER_SHARE_PERCENT:
              sMap.get("WD_DEVELOPER_SHARE_PERCENT") || "20",
            DEPOSIT_BANK_FEE: sMap.get("DEPOSIT_BANK_FEE") || "5000",
            WD_BANK_FEE: sMap.get("WD_BANK_FEE") || "5000",
            GATEWAY_QRIS_ENABLED: sMap.get("GATEWAY_QRIS_ENABLED") || "true",
            GATEWAY_VA_ENABLED: sMap.get("GATEWAY_VA_ENABLED") || "true",
            GATEWAY_DISBURSEMENT_ENABLED:
              sMap.get("GATEWAY_DISBURSEMENT_ENABLED") || "true",
          });
        }
        if (payRes.ok) {
          const p = (await payRes.json()).payment;
          if (p) {
            setCompanyPayForm({
              bankName: p.bankName,
              accountNumber: p.accountNumber,
              accountHolder: p.accountHolder,
              qrisMerchant: p.qrisMerchant,
              qrisImageUrl: p.qrisImageUrl,
              isLocked: p.isLocked,
              lockNow: p.isLocked,
            });
          }
        }
      }
    } catch {
      setLoadError("Koneksi bermasalah saat memuat Panel Korporat.");
    } finally {
      setLoading(false);
    }
  }

  async function refreshQueues() {
    const [ovRes, depRes, wdRes] = await Promise.all([
      fetch("/api/corporate/overview"),
      fetch("/api/deposits"),
      fetch("/api/withdrawals"),
    ]);
    if (ovRes.ok) setOverview(await ovRes.json());
    if (depRes.ok) setDeposits((await depRes.json()).deposits || []);
    if (wdRes.ok) setWithdrawals((await wdRes.json()).withdrawals || []);
  }

  async function refreshMembersOnly() {
    const memRes = await fetch("/api/admin/members");
    if (memRes.ok) {
      const memJson = await memRes.json();
      setMembers(memJson.members || []);
      setMemberTotal(memJson.totalMatching ?? (memJson.members?.length || 0));
      setMemberNextCursor(memJson.nextCursor ?? null);
    }
  }

  async function loadMoreMembers() {
    if (memberNextCursor === null) return;
    const memRes = await fetch(`/api/admin/members?cursor=${memberNextCursor}`);
    if (memRes.ok) {
      const memJson = await memRes.json();
      setMembers((prev) => [...prev, ...(memJson.members || [])]);
      setMemberNextCursor(memJson.nextCursor ?? null);
    }
  }

  useEffect(() => {
    loadAll();
  }, []);

  async function handleReviewDeposit(
    id: string,
    action: "APPROVED" | "REJECTED"
  ) {
    const targetDep = deposits.find((item) => item.id === id);
    const depLabel = targetDep
      ? `@${targetDep.user.username} (${rp(targetDep.totalAmount)})`
      : "member ini";

    if (action === "REJECTED") {
      setConfirmState({
        open: true,
        title: "Tolak Deposit Member",
        description:
          "Deposit yang ditolak akan mengembalikan status ke member beserta alasannya.",
        confirmLabel: "Tolak Deposit",
        variant: "danger",
        requireNote: true,
        noteLabel: "Alasan Penolakan (wajib)",
        notePlaceholder: "Misal: Nominal transfer tidak sesuai kode unik...",
        onConfirm: async (reason) => {
          setConfirmState(null);
          const res = await fetch(`/api/deposits/${id}/review`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "REJECTED", rejectReason: reason }),
          });
          const d = (await res.json().catch(() => ({}))) as { error?: string };
          notify(
            res.ok
              ? `Deposit ${depLabel} ditolak dan alasan penolakan dikirim ke member.`
              : normalizeUserErrorMessage(
                  d.error,
                  `Gagal menolak deposit ${depLabel}. Muat ulang antrean lalu coba lagi.`
                ),
            res.ok ? "success" : "error"
          );
          void refreshQueues();
        },
      });
      return;
    }

    setConfirmState({
      open: true,
      title: "Setujui Deposit & Aktifkan Mitra",
      description:
        "Dana akan langsung didistribikan ke antrean FIFO Tahap 1, bonus referral, dan konsultan.",
      confirmLabel: "Setujui",
      variant: "primary",
      onConfirm: async () => {
        setConfirmState(null);
        const res = await fetch(`/api/deposits/${id}/review`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "APPROVED" }),
        });
        const d = (await res.json().catch(() => ({}))) as { error?: string };
        notify(
          res.ok
            ? `Deposit ${depLabel} disetujui dan mitra Tahap 1 diaktifkan.`
            : normalizeUserErrorMessage(
                d.error,
                `Gagal menyetujui deposit ${depLabel}. Muat ulang antrean lalu coba lagi.`
              ),
          res.ok ? "success" : "error"
        );
        void refreshQueues();
      },
    });
  }

  async function handleReviewWd(id: string, action: "APPROVED" | "REJECTED") {
    const targetWd = withdrawals.find((item) => item.id === id);
    const wdLabel = targetWd ? `@${targetWd.user.username}` : "member ini";

    if (action === "REJECTED") {
      setConfirmState({
        open: true,
        title: "Tolak Penarikan (WD)",
        description:
          "Saldo akan dikembalikan utuh ke dompet member setelah penolakan.",
        confirmLabel: "Tolak WD",
        variant: "danger",
        requireNote: true,
        noteLabel: "Alasan Penolakan WD (wajib)",
        notePlaceholder: "Misal: Rekening tujuan bermasalah...",
        onConfirm: async (reason) => {
          setConfirmState(null);
          const res = await fetch(`/api/withdrawals/${id}/review`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "REJECTED", rejectReason: reason }),
          });
          const d = (await res.json().catch(() => ({}))) as { error?: string };
          notify(
            res.ok
              ? `Penarikan dana ${wdLabel}${targetWd ? ` (${rp(targetWd.grossAmount)})` : ""} ditolak dan saldo dikembalikan utuh.`
              : normalizeUserErrorMessage(
                  d.error,
                  `Gagal menolak penarikan dana ${wdLabel}. Muat ulang antrean lalu coba lagi.`
                ),
            res.ok ? "success" : "error"
          );
          void refreshQueues();
        },
      });
      return;
    }

    const isSecondStep = Boolean(
      targetWd?.requiresSecondApproval && targetWd?.firstCheckedById
    );
    const isFirstStep = Boolean(
      targetWd?.requiresSecondApproval && !targetWd?.firstCheckedById
    );

    setConfirmState({
      open: true,
      title: isFirstStep
        ? "Periksa & Tandai WD Nominal Besar"
        : isSecondStep
        ? "Setujui Final Penarikan Dana (WD)"
        : "Setujui Penarikan Dana (WD)",
      description: isFirstStep
        ? `WD sebesar ${targetWd ? rp(targetWd.grossAmount) : "Rp2.000.000+"} wajib dua pemeriksa berbeda. Langkah ini baru mencatat pemeriksaan pertama; saldo dan status belum berubah.`
        : isSecondStep
        ? `Pemeriksa pertama: @${targetWd?.firstCheckedByUsername || "admin"}. Pastikan dana bersih sudah ditransfer sebelum menyetujui final.`
        : "Pastikan Anda telah mentransfer dana bersih ke rekening tertera sebelum menyetujui.",
      confirmLabel: isFirstStep
        ? "Periksa & Tandai"
        : isSecondStep
        ? "Setujui Final"
        : "Setujui",
      variant: "primary",
      onConfirm: async () => {
        setConfirmState(null);
        const res = await fetch(`/api/withdrawals/${id}/review`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "APPROVED" }),
        });
        const d = (await res.json().catch(() => ({}))) as {
          error?: string;
          status?: string;
        };
        notify(
          res.ok
            ? d.status === "FIRST_CHECKED"
              ? `Pemeriksaan pertama WD ${wdLabel} dicatat. Menunggu persetujuan kedua dari admin lain.`
              : `Penarikan dana ${wdLabel}${targetWd ? ` (bersih ${rp(targetWd.netAmount)})` : ""} berhasil disetujui.`
            : normalizeUserErrorMessage(
                d.error,
                `Gagal menyetujui penarikan dana ${wdLabel}. Muat ulang antrean lalu coba lagi.`
              ),
          res.ok ? "success" : "error"
        );
        void refreshQueues();
      },
    });
  }

  async function toggleFreeze(
    key: GlobalFreezeKey,
    currentVal: string,
    reason: string,
    confirmWord?: string
  ) {
    const nextVal = currentVal === "true" ? "false" : "true";
    const nextActive = nextVal === "true";
    setControlSubmittingKey(key);
    try {
      const res = await fetch("/api/admin/controls", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "TOGGLE_SETTING",
          key,
          value: nextVal,
          reason,
          ...(confirmWord ? { confirmWord } : {}),
        }),
      });
      const d = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        notify(
          normalizeUserErrorMessage(
            d.error,
            "Gagal memperbarui kontrol kritikal. Status sebelumnya tetap berlaku."
          ),
          "error"
        );
        return false;
      }
      await loadAll();
      setIsFreezeEditMode(false);
      notify(formatControlSuccessToast(key, nextActive));
      return true;
    } catch {
      notify(
        "Koneksi terputus saat memperbarui kontrol kritikal. Status sebelumnya tetap berlaku.",
        "error"
      );
      return false;
    } finally {
      setControlSubmittingKey(null);
    }
  }

  if (loading) {
    return (
      <AppShell activeSection="corporate">
        <div className="space-y-4">
          <SkeletonCard
            title="Memuat Panel Korporat"
            subtitle="Menyiapkan ringkasan operasional sesuai hak akses..."
            rows={4}
          />
          <SkeletonCard title="Memuat antrean verifikasi" rows={3} />
        </div>
      </AppShell>
    );
  }

  if (loadError || !overview) {
    return (
      <AppShell activeSection="corporate">
        <Card padding="lg" className="max-w-md mx-auto my-8 space-y-4">
          <StatusBanner
            tone="error"
            title="Gagal memuat Panel Korporat"
            description={loadError || "Data operasional tidak tersedia."}
          />
          <Button
            fullWidth
            onClick={() => {
              setLoading(true);
              void loadAll();
            }}
          >
            Coba lagi
          </Button>
        </Card>
      </AppShell>
    );
  }

  const role = String(overview.role || "");
  const settings =
    (overview.settings as Array<{ key: string; value: string }>) || [];
  const devMetrics = overview.developerMetrics as
    | {
        totalActivationFee: number;
        totalUniqueCode: number;
        developerWdFeeIncome?: number;
        developerBankFeeIncome?: number;
        wdDeveloperSharePercent?: number;
        totalDeveloperIncome?: number;
        developerAvailableBalance?: number;
        developerPendingWd?: number;
        developerWithdrawnTotal?: number;
      }
    | undefined;

  const statusBreakdown =
    (overview.cycleStatusBreakdown as Array<{
      status: string;
      count: number;
    }>) || [];
  const cityBreakdown =
    (overview.cityBreakdown as Array<{ city: string; count: number }>) || [];
  const activeFreezes =
    (overview.activeFreezes as Array<{
      key: string;
      label: string;
      since: string | null;
      actorUsername: string | null;
      reason: string | null;
    }>) || [];

  const activeCount = statusBreakdown
    .filter((s) => s.status.endsWith("_ACTIVE"))
    .reduce((acc, s) => acc + s.count, 0);
  const qualifiedCount = statusBreakdown
    .filter((s) => s.status.endsWith("_QUALIFIED"))
    .reduce((acc, s) => acc + s.count, 0);
  const unpaidCount = statusBreakdown
    .filter((s) => s.status === "REGISTERED_UNPAID")
    .reduce((acc, s) => acc + s.count, 0);
  const resetCount = statusBreakdown
    .filter((s) => s.status === "RESET_AWAITING_REJOIN")
    .reduce((acc, s) => acc + s.count, 0);

  const maxCityCount = Math.max(1, ...cityBreakdown.map((c) => c.count));

  const pendingDeposits = deposits.filter((d) => d.status === "PENDING");
  const pendingWithdrawals = withdrawals.filter((w) => w.status === "PENDING");
  const pendingDepTotal = pendingDeposits.reduce((s, d) => s + d.totalAmount, 0);
  const pendingWdTotal = pendingWithdrawals.reduce((s, w) => s + w.netAmount, 0);

  const uniqueCities = Array.from(new Set(members.map((m) => m.city))).filter(
    Boolean
  );
  const mSearchLow = memberSearch.trim().toLowerCase();
  const filteredMembers = members.filter((m) => {
    if (memberFilterCity !== "ALL" && m.city !== memberFilterCity) return false;
    if (memberFilterStatus === "FROZEN" && !m.isWdFrozen) return false;
    if (memberFilterStatus === "SUSPENDED" && !m.isSuspended) return false;
    if (
      memberFilterStatus === "AKTIF" &&
      (m.isWdFrozen || m.isSuspended)
    )
      return false;
    if (
      mSearchLow &&
      !m.fullName.toLowerCase().includes(mSearchLow) &&
      !m.username.toLowerCase().includes(mSearchLow) &&
      !m.city.toLowerCase().includes(mSearchLow)
    )
      return false;
    return true;
  });

  const roleSummary: Record<string, string> = {
    COMPANY_MAIN:
      "Dashboard eksekutif, sebaran kota, serta dana perusahaan.",
    ADMIN_MEMBER:
      "Verifikasi deposit dan penarikan dana, layanan chat, pembekuan darurat, dan pemeliharaan sistem.",
    CONSULTANT:
      "Akses saldo & riwayat dana aktivasi serta WD konsultan kapan saja.",
    DEVELOPER:
      "Akses penuh operasional, metrik pengembang, penangguhan akun, dan pengaturan sistem.",
  };

  return (
    <AppShell role={role} activeSection="corporate">
      <div className="space-y-5 animate-bottom-up">
        <ActionToast
          message={feedback || null}
          type={feedbackType}
          onDone={() => setFeedback("")}
        />

        {/* HEADER */}
        <div className="space-y-2">
          <div className="text-[11px] font-bold uppercase tracking-wider text-[#991B1B]">
            PANEL KORPORAT
          </div>
          <h1 className="font-heading text-2xl md:text-3xl font-extrabold text-zinc-900">
            Ringkasan operasional
          </h1>
          <p className="text-sm text-zinc-500">
            Pantau kinerja jaringan, arus dana perusahaan, verifikasi, dan
            kontrol sistem.
          </p>
          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            <Badge tone="tahap">{formatRoleLabel(role)}</Badge>
            <span className="text-xs text-zinc-500">
              Hak akses: {roleSummary[role] || "Operasional korporat"}
            </span>
            {(role === "COMPANY_MAIN" ||
              role === "ADMIN_MEMBER" ||
              role === "DEVELOPER") && (
              <>
                <Link
                  href="/corporate/finance"
                  className="inline-flex items-center min-h-[38px] px-3.5 py-1.5 rounded-xl bg-zinc-900 text-white text-xs font-semibold hover:bg-zinc-800 transition"
                >
                  Panel Keuangan
                </Link>
                <Link
                  href="/marketing"
                  className="inline-flex items-center min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#DC2626] text-white text-xs font-semibold hover:bg-[#991B1B] transition"
                >
                  Materi Presentasi
                </Link>
              </>
            )}
          </div>
          {(role === "ADMIN_MEMBER" || role === "DEVELOPER") && (
            <nav
              aria-label="Navigasi bagian panel korporat"
              className="flex flex-wrap gap-2 pt-2"
            >
              {[
                { label: "Ringkasan", href: "#corp-ringkasan" },
                { label: `Antrean (${pendingDeposits.length + pendingWithdrawals.length})`, href: "#corp-antrean" },
                { label: `Direktori (${members.length})`, href: "#corp-direktori" },
                { label: `Ruang Chat (${tickets.filter((t) => t.status !== "RESOLVED" && t.status !== "CLOSED").length})`, href: "#corp-tiket" },
                { label: "Kontrol Kritikal", href: "#corp-kontrol" },
              ].map((nav) => (
                <a
                  key={nav.href}
                  href={nav.href}
                  className="inline-flex items-center min-h-[38px] px-3.5 py-1.5 rounded-full bg-white border border-[#E5E7EB] hover:border-[#DC2626] text-xs font-semibold text-zinc-700 hover:text-[#991B1B] transition"
                >
                  {nav.label}
                </a>
              ))}
            </nav>
          )}
        </div>

        {/* BANNER PEMBEKUAN DARURAT AKTIF */}
        {activeFreezes.length > 0 && (
          <div
            role="alert"
            className="rounded-2xl border-2 border-[#DC2626] bg-red-50 p-4 space-y-2.5 shadow-sm"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[#991B1B] font-heading font-bold text-sm md:text-base">
                <AlertTriangle className="w-5 h-5 text-[#DC2626] shrink-0" />
                <span>Pembekuan Darurat Sedang Aktif ({activeFreezes.length})</span>
              </div>
              {(role === "ADMIN_MEMBER" || role === "DEVELOPER") && (
                <a
                  href="#corp-kontrol"
                  className="inline-flex items-center min-h-[36px] px-3 py-1.5 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-semibold transition"
                >
                  Kelola Kontrol Kritikal
                </a>
              )}
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              {activeFreezes.map((f) => (
                <div
                  key={f.key}
                  className="rounded-xl bg-white/90 border border-red-200 px-3 py-2 text-xs space-y-0.5"
                >
                  <div className="font-bold text-red-900">{f.label}</div>
                  <div className="text-zinc-600">
                    Sejak:{" "}
                    <span className="font-medium text-zinc-800">
                      {f.since
                        ? new Date(f.since).toLocaleString("id-ID", {
                            day: "2-digit",
                            month: "short",
                            year: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                          })
                        : "—"}
                    </span>
                    {f.actorUsername && (
                      <>
                        {" · "}Oleh:{" "}
                        <span className="font-medium text-zinc-800">
                          @{f.actorUsername}
                        </span>
                      </>
                    )}
                  </div>
                  <div className="text-zinc-700">
                    Alasan:{" "}
                    <span className="italic">
                      {f.reason || "Tercatat di log audit sistem."}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* CONSULTANT VIEW */}
        {role === "CONSULTANT" ? (
          <div className="space-y-4">
            <DarkCard padding="lg" className="space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#EF4444]">
                SALDO AKTIVASI KONSULTAN
              </div>
              <div className="font-mono text-3xl font-extrabold tabular-nums text-white">
                <MoneyText amount={Number(overview.consultantBalance || 0)} />
              </div>
              <p className="text-xs text-zinc-400">
                Dana aktivasi Rp50.000/member. Minimum WD Rp50.000 melalui menu
                Dompet &amp; WD.
              </p>
            </DarkCard>

            <Card padding="lg" className="space-y-3">
              <h2 className="font-heading text-lg font-bold text-zinc-900">
                Riwayat Pemasukan Aktivasi
              </h2>
              {(
                (overview.activationLedger as Array<{
                  id: string;
                  amount: number;
                  description: string;
                  createdAt: string;
                }>) || []
              ).length === 0 ? (
                <EmptyState
                  title="Belum ada pemasukan aktivasi"
                  description="Pemasukan Rp50.000 per aktivasi member akan tercatat di sini."
                />
              ) : (
                <div className="divide-y divide-zinc-100">
                  {(
                    (overview.activationLedger as Array<{
                      id: string;
                      amount: number;
                      description: string;
                      createdAt: string;
                    }>) || []
                  ).map((item) => (
                    <div
                      key={item.id}
                      className="py-2.5 flex items-center justify-between text-xs"
                    >
                      <span className="text-zinc-700">{item.description}</span>
                      <MoneyText
                        amount={item.amount}
                        signed
                        className="font-bold text-emerald-700"
                      />
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        ) : (
          <>
            {/* 4 KPI CARDS */}
            <div id="corp-ringkasan" className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 scroll-mt-20">
              <StatCard
                label="Total / Aktif"
                value={activeCount || String(overview.totalMembers ?? 0)}
                subtitle={`Total terdaftar: ${String(overview.totalMembers ?? 0)}`}
              />
              <StatCard
                label="Siap tahap"
                value={qualifiedCount}
                subtitle="Syarat tahap terpenuhi"
              />
              <StatCard
                label="Belum aktif"
                value={unpaidCount}
                subtitle="Termasuk belum bayar"
              />
              <StatCard
                label="Reset"
                value={resetCount}
                subtitle="Menunggu deposit ulang"
              />
            </div>

            {/* DARK FINANCIAL SUMMARY CARD */}
            <DarkCard padding="lg" className="space-y-4">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#EF4444]">
                DANA PERUSAHAAN
              </div>
              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="rounded-xl bg-zinc-900/90 border border-zinc-800 p-4">
                  <div className="text-xs text-zinc-400">
                    Dana masuk perusahaan
                  </div>
                  <div className="font-mono text-xl font-extrabold text-white mt-1 tabular-nums">
                    {rp(Number(overview.totalCompanyInflow ?? 0))}
                  </div>
                  <div className="text-[11px] text-zinc-500 mt-1">
                    Komponen pendaftaran
                  </div>
                </div>

                <div className="rounded-xl bg-zinc-900/90 border border-zinc-800 p-4">
                  <div className="text-xs text-zinc-400">
                    Income biaya WD (80%)
                  </div>
                  <div className="font-mono text-xl font-extrabold text-white mt-1 tabular-nums">
                    {rp(Number(overview.companyWdFeeIncome ?? 0))}
                  </div>
                  <div className="text-[11px] text-zinc-500 mt-1">
                    Bagian perusahaan dari fee 10%
                  </div>
                </div>

                <div className="rounded-xl bg-zinc-900/90 border border-zinc-800 p-4">
                  <div className="text-xs text-zinc-400">Sudah di-WD</div>
                  <div className="font-mono text-xl font-extrabold text-white mt-1 tabular-nums">
                    {rp(Number(overview.totalWdApproved ?? 0))}
                  </div>
                  <div className="text-[11px] text-zinc-500 mt-1">
                    Transfer selesai
                  </div>
                </div>

                <div className="rounded-xl bg-zinc-900/90 border border-zinc-800 p-4">
                  <div className="text-xs text-zinc-400">Sisa dana bersih</div>
                  <div className="font-mono text-xl font-extrabold text-[#EF4444] mt-1 tabular-nums">
                    {rp(Number(overview.netCompanyRemaining ?? 0))}
                  </div>
                  <div className="text-[11px] text-zinc-500 mt-1">
                    Dana masuk dikurangi WD selesai
                  </div>
                </div>
              </div>
            </DarkCard>

            {/* RINGKASAN CORONG KONVERSI (AGREGAT RINGAN) */}
            {Boolean(overview.funnelSummary) && (() => {
              const fn = overview.funnelSummary as {
                newRegistrations30d: number;
                unpaidStarterReaders: number;
                depositSubmissions30d: number;
                depositApproved30d: number;
                previewViews: number;
                previewCtaClicks: number;
                previewRegistrations: number;
                previewApprovedDeposits: number;
              };
              return (
                <Card padding="lg" className="space-y-4">
                  <div>
                    <div className="text-[11px] font-bold uppercase tracking-wider text-[#991B1B]">
                      CORONG KONVERSI &amp; PRATINJAU EBOOK
                    </div>
                    <h2 className="font-heading text-lg font-bold text-zinc-900 mt-1">
                      Pendaftaran hingga Aktivasi (30 Hari Terakhir)
                    </h2>
                  </div>
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                    <div className="rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] p-3.5">
                      <div className="text-xs text-zinc-500">Pendaftar baru</div>
                      <div className="font-heading font-bold text-xl text-zinc-900 mt-1 tabular-nums">
                        {fn.newRegistrations30d}
                      </div>
                    </div>
                    <div className="rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] p-3.5">
                      <div className="text-xs text-zinc-500">Pembaca starter non-aktif</div>
                      <div className="font-heading font-bold text-xl text-zinc-900 mt-1 tabular-nums">
                        {fn.unpaidStarterReaders}
                      </div>
                    </div>
                    <div className="rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] p-3.5">
                      <div className="text-xs text-zinc-500">Pengajuan deposit</div>
                      <div className="font-heading font-bold text-xl text-zinc-900 mt-1 tabular-nums">
                        {fn.depositSubmissions30d}
                      </div>
                    </div>
                    <div className="rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] p-3.5">
                      <div className="text-xs text-zinc-500">Deposit disetujui</div>
                      <div className="font-heading font-bold text-xl text-emerald-700 mt-1 tabular-nums">
                        {fn.depositApproved30d}
                      </div>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
                    <div className="rounded-xl border border-zinc-200 bg-white p-3 text-xs">
                      <div className="text-zinc-500">Pratinjau dilihat</div>
                      <div className="font-mono font-bold text-base text-zinc-900 mt-0.5 tabular-nums">
                        {fn.previewViews}
                      </div>
                    </div>
                    <div className="rounded-xl border border-zinc-200 bg-white p-3 text-xs">
                      <div className="text-zinc-500">Klik CTA pratinjau</div>
                      <div className="font-mono font-bold text-base text-zinc-900 mt-0.5 tabular-nums">
                        {fn.previewCtaClicks}
                      </div>
                    </div>
                    <div className="rounded-xl border border-zinc-200 bg-white p-3 text-xs">
                      <div className="text-zinc-500">Daftar dari pratinjau</div>
                      <div className="font-mono font-bold text-base text-[#991B1B] mt-0.5 tabular-nums">
                        {fn.previewRegistrations}
                      </div>
                    </div>
                    <div className="rounded-xl border border-zinc-200 bg-white p-3 text-xs">
                      <div className="text-zinc-500">Deposit aktif pratinjau</div>
                      <div className="font-mono font-bold text-base text-emerald-700 mt-0.5 tabular-nums">
                        {fn.previewApprovedDeposits}
                      </div>
                    </div>
                  </div>
                </Card>
              );
            })()}

            {/* DEVELOPER-ONLY METRICS (NEVER SENT TO COMPANY_MAIN) */}
            {devMetrics && (
              <Card padding="lg" className="space-y-4 border-zinc-300">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#991B1B]">
                    METRIK &amp; SALDO PENGEMBANG
                  </div>
                  <Link
                    href="/dashboard?tab=wallet"
                    className="inline-flex items-center min-h-[36px] px-3 py-1.5 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-semibold transition"
                  >
                    Tarik Saldo Pengembang
                  </Link>
                </div>
                <div className="grid grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
                  <div>
                    <div className="text-zinc-500">
                      Dana Aktivasi (Konsultan)
                    </div>
                    <div className="font-mono text-lg font-bold text-zinc-900 mt-0.5 tabular-nums">
                      {rp(devMetrics.totalActivationFee)}
                    </div>
                  </div>
                  <div>
                    <div className="text-zinc-500">
                      Total Historis Kode Unik (Ledger)
                    </div>
                    <div className="font-mono text-lg font-bold text-[#991B1B] mt-0.5 tabular-nums">
                      {rp(devMetrics.totalUniqueCode)}
                    </div>
                  </div>
                  <div>
                    <div className="text-zinc-500">
                      Total Historis Bagian Biaya WD ({devMetrics.wdDeveloperSharePercent ?? 20}% · Ledger)
                    </div>
                    <div className="font-mono text-lg font-bold text-emerald-700 mt-0.5 tabular-nums">
                      {rp(devMetrics.developerWdFeeIncome ?? 0)}
                    </div>
                  </div>
                  <div>
                    <div className="text-zinc-500">
                      Total Historis Biaya Bank (Ledger)
                    </div>
                    <div className="font-mono text-lg font-bold text-zinc-900 mt-0.5 tabular-nums">
                      {rp(devMetrics.developerBankFeeIncome ?? 0)}
                    </div>
                  </div>
                  <div className="rounded-xl bg-red-50/70 border border-red-200/80 p-3">
                    <div className="text-[#991B1B] font-semibold">
                      Saldo Pengembang Tersedia
                    </div>
                    <div className="font-mono text-lg font-extrabold text-zinc-900 mt-0.5 tabular-nums">
                      {rp(devMetrics.developerAvailableBalance ?? 0)}
                    </div>
                  </div>
                  <div className="rounded-xl bg-zinc-50 border border-zinc-200 p-3">
                    <div className="text-zinc-500">Sedang Diajukan (Pending)</div>
                    <div className="font-mono text-lg font-bold text-amber-700 mt-0.5 tabular-nums">
                      {rp(devMetrics.developerPendingWd ?? 0)}
                    </div>
                  </div>
                  <div className="rounded-xl bg-zinc-50 border border-zinc-200 p-3">
                    <div className="text-zinc-500">Sudah Ditarik</div>
                    <div className="font-mono text-lg font-bold text-zinc-900 mt-0.5 tabular-nums">
                      {rp(devMetrics.developerWithdrawnTotal ?? 0)}
                    </div>
                  </div>
                </div>
              </Card>
            )}

            {/* CHARTS: STATUS SIKLUS + SEBARAN KOTA */}
            <div className="grid md:grid-cols-2 gap-4">
              <Card padding="lg" className="space-y-4">
                <div>
                  <h2 className="font-heading text-lg font-bold text-zinc-900">
                    Status siklus member
                  </h2>
                  <p className="text-xs text-zinc-500">
                    Distribusi tahap &amp; status antrean aktif
                  </p>
                </div>
                {statusBreakdown.length === 0 ? (
                  <p className="text-xs text-zinc-500">
                    Belum ada data siklus.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {statusBreakdown.map((s) => (
                      <div
                        key={s.status}
                        className="flex items-center justify-between text-xs py-1.5 border-b border-zinc-100 last:border-0"
                      >
                        <span className="font-medium text-zinc-700">
                          {formatCycleStatusLabel(s.status)}
                        </span>
                        <span className="font-mono font-bold text-zinc-900">
                          {s.count}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </Card>

              <Card padding="lg" className="space-y-4">
                <h2 className="font-heading text-lg font-bold text-zinc-900">
                  Sebaran member per kota
                </h2>
                {cityBreakdown.length === 0 ? (
                  <p className="text-xs text-zinc-500">Belum ada data kota.</p>
                ) : (
                  <div className="space-y-3 max-h-56 overflow-y-auto pr-1">
                    {cityBreakdown.map((c) => {
                      const pct = Math.max(
                        8,
                        Math.round((c.count / maxCityCount) * 100)
                      );
                      return (
                        <div key={c.city} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-semibold text-zinc-800">
                              {c.city}
                            </span>
                            <span className="font-mono text-zinc-600">
                              {c.count}
                            </span>
                          </div>
                          <div className="w-full h-1.5 rounded-full bg-zinc-100 overflow-hidden">
                            <div
                              className="h-full bg-[#DC2626] rounded-full"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </Card>
            </div>

            {/* VERIFIKASI DEPOSIT & ANTREAN WD */}
            {(role === "ADMIN_MEMBER" || role === "DEVELOPER") && (
              <div id="corp-antrean" className="grid md:grid-cols-2 gap-4 scroll-mt-20">
                <Card padding="lg" className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h2 className="font-heading text-lg font-bold text-zinc-900">
                        Verifikasi deposit
                      </h2>
                      <div className="text-[11px] font-mono text-zinc-500 tabular-nums">
                        Total antrean: {rp(pendingDepTotal)}
                      </div>
                    </div>
                    <Badge tone="menunggu">
                      {pendingDeposits.length} Menunggu
                    </Badge>
                  </div>

                  {pendingDeposits.length === 0 ? (
                    <EmptyState
                      title="Tidak ada deposit menunggu"
                      description="Semua pengajuan deposit telah diperiksa."
                    />
                  ) : (
                    <div className="space-y-3">
                      {pendingDeposits
                        .slice((depPage - 1) * 5, depPage * 5)
                        .map((d) => (
                          <div
                            key={d.id}
                            className="p-3.5 rounded-xl bg-[#FAFAFA] border border-[#E5E7EB] space-y-3"
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="flex items-center gap-3 min-w-0">
                                <a
                                  href={d.proofImageUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="w-12 h-12 rounded-lg border border-[#E5E7EB] bg-white overflow-hidden shrink-0 flex items-center justify-center text-[10px] font-bold text-zinc-500"
                                >
                                  <img
                                    src={d.proofImageUrl}
                                    alt={`Bukti ${d.user.username}`}
                                    className="w-full h-full object-cover"
                                  />
                                </a>
                                <div className="min-w-0">
                                  <div className="font-semibold text-sm text-zinc-900 truncate">
                                    {d.user.fullName}
                                  </div>
                                  <div className="text-xs text-zinc-500 truncate">
                                    @{d.user.username} · {d.user.city}
                                  </div>
                                  <div className="text-[11px] text-zinc-500 font-mono mt-0.5">
                                    Siklus #{d.cycleNumber ?? 1} ·{" "}
                                    {formatPaymentMethodLabel(d.paymentMethod)}
                                    {d.uniqueCode ? ` · Kode ${d.uniqueCode}` : ""}
                                  </div>
                                  {d.riskSignals && d.riskSignals.length > 0 && (
                                    <div className="flex flex-wrap gap-1 mt-1.5">
                                      {d.riskSignals.map((sig) => (
                                        <Badge
                                          key={sig.key}
                                          tone={sig.tone === "danger" ? "ditolak" : "menunggu"}
                                        >
                                          {sig.label}
                                        </Badge>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              </div>
                              <div className="font-mono font-bold text-sm text-zinc-900 shrink-0 tabular-nums">
                                {rp(d.totalAmount)}
                              </div>
                            </div>

                            <div className="grid grid-cols-2 gap-2">
                              <Button
                                size="sm"
                                fullWidth
                                onClick={() =>
                                  handleReviewDeposit(d.id, "APPROVED")
                                }
                              >
                                Setujui
                              </Button>
                              <Button
                                size="sm"
                                variant="secondary"
                                fullWidth
                                onClick={() =>
                                  handleReviewDeposit(d.id, "REJECTED")
                                }
                              >
                                Tolak
                              </Button>
                            </div>
                          </div>
                        ))}
                      <MiniPager
                        page={depPage}
                        totalItems={pendingDeposits.length}
                        pageSize={5}
                        onChange={setDepPage}
                      />
                    </div>
                  )}
                </Card>

                <Card padding="lg" className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h2 className="font-heading text-lg font-bold text-zinc-900">
                        Antrean WD
                      </h2>
                      <div className="text-[11px] font-mono text-zinc-500 tabular-nums">
                        Total bersih: {rp(pendingWdTotal)}
                      </div>
                    </div>
                    <Badge tone="menunggu">
                      {pendingWithdrawals.length} Menunggu
                    </Badge>
                  </div>

                  {pendingWithdrawals.length === 0 ? (
                    <EmptyState
                      title="Tidak ada antrean WD"
                      description="Semua pengajuan penarikan dana telah diproses."
                    />
                  ) : (
                    <div className="space-y-3">
                      {pendingWithdrawals
                        .slice((wdPage - 1) * 5, wdPage * 5)
                        .map((w) => (
                          <div
                            key={w.id}
                            className="p-3.5 rounded-xl bg-[#FAFAFA] border border-[#E5E7EB] space-y-3 text-xs"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div>
                                <div className="font-semibold text-sm text-zinc-900">
                                  @{w.user.username}
                                </div>
                                <div className="text-zinc-500">
                                  Sumber: {formatWithdrawalSourceLabel(w.sourceType)}
                                  {w.maskedBankLabel ? ` · ${w.maskedBankLabel}` : ""}
                                </div>
                                {w.firstCheckedById && (
                                  <div className="text-[11px] text-amber-700 font-medium mt-0.5">
                                    Pemeriksa 1: @{w.firstCheckedByUsername || "admin"} · Menunggu persetujuan kedua
                                  </div>
                                )}
                                {w.riskSignals && w.riskSignals.length > 0 && (
                                  <div className="flex flex-wrap gap-1 mt-1.5">
                                    {w.riskSignals.map((sig) => (
                                      <Badge
                                        key={sig.key}
                                        tone={sig.tone === "danger" ? "ditolak" : "menunggu"}
                                      >
                                        {sig.label}
                                      </Badge>
                                    ))}
                                  </div>
                                )}
                              </div>
                              <div className="text-right font-mono tabular-nums">
                                <div className="font-bold text-zinc-900">
                                  {rp(w.grossAmount)}
                                </div>
                                <div className="text-zinc-500">
                                  Bersih {rp(w.netAmount)}
                                </div>
                              </div>
                            </div>

                            {(() => {
                              const currentActorId =
                                typeof overview?.currentActorId === "string"
                                  ? overview.currentActorId
                                  : "";
                              const blockedSameChecker = Boolean(
                                w.requiresSecondApproval &&
                                  w.firstCheckedById &&
                                  currentActorId &&
                                  w.firstCheckedById === currentActorId
                              );
                              const approveLabel = w.requiresSecondApproval
                                ? w.firstCheckedById
                                  ? "Setujui Final"
                                  : "Periksa & Tandai"
                                : "Setujui";
                              return (
                                <div className="space-y-1.5">
                                  <div className="grid grid-cols-2 gap-2">
                                    <Button
                                      size="sm"
                                      fullWidth
                                      disabled={blockedSameChecker}
                                      onClick={() => handleReviewWd(w.id, "APPROVED")}
                                    >
                                      {approveLabel}
                                    </Button>
                                    <Button
                                      size="sm"
                                      variant="secondary"
                                      fullWidth
                                      onClick={() => handleReviewWd(w.id, "REJECTED")}
                                    >
                                      Tolak
                                    </Button>
                                  </div>
                                  {blockedSameChecker && (
                                    <p className="text-[11px] text-amber-700">
                                      Anda pemeriksa pertama; persetujuan final harus oleh admin lain.
                                    </p>
                                  )}
                                </div>
                              );
                            })()}
                          </div>
                        ))}
                      <MiniPager
                        page={wdPage}
                        totalItems={pendingWithdrawals.length}
                        pageSize={5}
                        onChange={setWdPage}
                      />
                    </div>
                  )}
                </Card>
              </div>
            )}

            {/* DIREKTORI MEMBER */}
            {(role === "ADMIN_MEMBER" || role === "DEVELOPER") && (
              <Card id-anchor="corp-direktori" padding="lg" className="space-y-4">
                <div id="corp-direktori" className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 scroll-mt-20">
                  <h2 className="font-heading text-lg font-bold text-zinc-900">
                    Direktori member ({filteredMembers.length})
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={memberSearch}
                      onChange={(e) => {
                        setMemberSearch(e.target.value);
                        setMemberPage(1);
                      }}
                      placeholder="Cari nama, @username, kota..."
                      className={inputBaseClass}
                    />
                    <select
                      value={memberFilterCity}
                      onChange={(e) => {
                        setMemberFilterCity(e.target.value);
                        setMemberPage(1);
                      }}
                      className={inputBaseClass}
                    >
                      <option value="ALL">Semua kota</option>
                      {uniqueCities.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                    <select
                      value={memberFilterStatus}
                      onChange={(e) => {
                        setMemberFilterStatus(e.target.value);
                        setMemberPage(1);
                      }}
                      className={inputBaseClass}
                    >
                      <option value="ALL">Semua status</option>
                      <option value="AKTIF">Normal</option>
                      <option value="FROZEN">WD Dibekukan</option>
                      <option value="SUSPENDED">Ditangguhkan</option>
                    </select>
                  </div>
                </div>

                {filteredMembers.length === 0 ? (
                  <EmptyState
                    title="Tidak ada member cocok"
                    description="Ubah filter kota atau status untuk melihat member lainnya."
                  />
                ) : (
                  <>
                    {/* Mobile Cards */}
                    <div className="space-y-2.5 md:hidden">
                      {filteredMembers
                        .slice((memberPage - 1) * 5, memberPage * 5)
                        .map((m) => (
                          <div
                            key={m.id}
                            className="p-3.5 rounded-xl bg-[#FAFAFA] border border-[#E5E7EB] space-y-2.5 text-xs"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <div className="font-semibold text-sm text-zinc-900">
                                  {m.fullName}
                                </div>
                                <div className="text-zinc-500">
                                  @{m.username} · {m.city}
                                  {m.maskedWa ? ` · ${m.maskedWa}` : ""}
                                </div>
                                <div className="text-[11px] text-zinc-500 mt-0.5">
                                  {formatCycleStatusId(m.cycleStatus)}
                                  {m.bankAccount
                                    ? ` · ${m.bankAccount.bankName} ${
                                        m.bankAccount.maskedNumber || ""
                                      }`
                                    : ""}
                                </div>
                              </div>
                              <div className="flex flex-col items-end gap-1">
                                <Badge
                                  tone={
                                    m.isSuspended
                                      ? "ditolak"
                                      : m.isWdFrozen
                                      ? "menunggu"
                                      : "aktif"
                                  }
                                >
                                  {m.isSuspended
                                    ? "Ditangguhkan"
                                    : m.isWdFrozen
                                    ? "WD Dibekukan"
                                    : "Aktif"}
                                </Badge>
                              </div>
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() => setResetTarget(m)}
                              >
                                Bantu Reset Password
                              </Button>
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() =>
                                  setConfirmState({
                                    open: true,
                                    title: `Aktifkan Mode Bantuan untuk @${m.username}`,
                                    description:
                                      "Mode Bantuan bersifat hanya baca untuk memeriksa kendala member. Aksi WD, deposit, ubah rekening, password, dan chat sebagai member tetap diblokir dan dicatat di Audit Log.",
                                    confirmLabel: "Masuk Mode Bantuan",
                                    variant: "primary",
                                    requireNote: true,
                                    noteLabel:
                                      "Alasan / Nomor Tiket Bantuan (wajib)",
                                    notePlaceholder:
                                      "Misal: Tiket #... — cek kendala tampilan mitra atau saldo...",
                                    onConfirm: async (reason) => {
                                      setConfirmState(null);
                                      const r = await fetch(
                                        "/api/admin/controls",
                                        {
                                          method: "POST",
                                          headers: {
                                            "Content-Type": "application/json",
                                          },
                                          body: JSON.stringify({
                                            action: "IMPERSONATE_START",
                                            targetUserId: m.id,
                                            reason,
                                          }),
                                        }
                                      );
                                      if (r.ok) {
                                        window.location.href = "/dashboard";
                                      } else {
                                        const d = await r.json();
                                        notify(
                                          normalizeUserErrorMessage(
                                            d.error,
                                            "Gagal mengaktifkan Mode Bantuan."
                                          ),
                                          "error"
                                        );
                                      }
                                    },
                                  })
                                }
                              >
                                Mode Bantuan
                              </Button>
                              <Button
                                size="sm"
                                variant={m.isWdFrozen ? "secondary" : "danger"}
                                disabled={controlSubmittingKey === `wd-${m.id}`}
                                onClick={() => {
                                  const meta = getMemberControlMeta(
                                    "FREEZE_USER_WD",
                                    !m.isWdFrozen,
                                    m.username
                                  );
                                  setConfirmState({
                                    open: true,
                                    title: meta.title,
                                    description: meta.description,
                                    confirmLabel: meta.confirmLabel,
                                    variant: meta.variant,
                                    impactDetails: meta.impactDetails,
                                    requireNote: true,
                                    noteLabel: "Alasan darurat (wajib)",
                                    notePlaceholder: m.isWdFrozen
                                      ? "Misal: Verifikasi selesai, penarikan dana dibuka kembali..."
                                      : "Misal: Indikasi aktivitas mencurigakan, perlu verifikasi...",
                                    onConfirm: async (reason) => {
                                      setControlSubmittingKey(`wd-${m.id}`);
                                      try {
                                        const r = await fetch("/api/admin/controls", {
                                          method: "POST",
                                          headers: {
                                            "Content-Type": "application/json",
                                          },
                                          body: JSON.stringify({
                                            action: "FREEZE_USER_WD",
                                            targetUserId: m.id,
                                            frozen: !m.isWdFrozen,
                                            reason,
                                          }),
                                        });
                                        const d = (await r.json().catch(() => ({}))) as {
                                          error?: string;
                                        };
                                        setConfirmState(null);
                                        if (!r.ok) {
                                          notify(
                                            d.error ||
                                              "Gagal memperbarui status WD member.",
                                            "error"
                                          );
                                          return;
                                        }
                                        notify(
                                          formatMemberControlSuccessToast(
                                            "FREEZE_USER_WD",
                                            !m.isWdFrozen,
                                            m.username
                                          )
                                        );
                                        void refreshMembersOnly();
                                      } catch {
                                        setConfirmState(null);
                                        notify(
                                          "Koneksi terputus saat memperbarui status WD member.",
                                          "error"
                                        );
                                      } finally {
                                        setControlSubmittingKey(null);
                                      }
                                    },
                                  });
                                }}
                              >
                                {m.isWdFrozen ? "Buka Kembali WD" : "Bekukan WD"}
                              </Button>
                              {m.bankAccount?.isLocked && (
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  onClick={() => setUnlockTarget(m)}
                                >
                                  Buka Bank
                                </Button>
                              )}
                              {role === "DEVELOPER" &&
                                isBankCooldownActive(
                                  m.bankAccount?.wdCooldownUntil
                                ) && (
                                  <Button
                                    size="sm"
                                    variant="soft"
                                    onClick={() =>
                                      setConfirmState({
                                        open: true,
                                        title: `Cabut Masa Tunggu WD 24 Jam @${m.username}?`,
                                        description:
                                          "Tindakan khusus Pengembang Sistem untuk mencabut masa tunggu keamanan rekening baru sebelum 24 jam berakhir.",
                                        confirmLabel: "Cabut Masa Tunggu",
                                        variant: "danger",
                                        requireNote: true,
                                        noteLabel: "Alasan darurat (wajib)",
                                        notePlaceholder:
                                          "Misal: Verifikasi darurat selesai bersama pemilik rekening...",
                                        onConfirm: async (reason) => {
                                          setConfirmState(null);
                                          const r = await fetch(
                                            "/api/admin/controls",
                                            {
                                              method: "POST",
                                              headers: {
                                                "Content-Type":
                                                  "application/json",
                                              },
                                              body: JSON.stringify({
                                                action: "CLEAR_BANK_COOLDOWN",
                                                targetUserId: m.id,
                                                reason,
                                              }),
                                            }
                                          );
                                          const rd = await r
                                            .json()
                                            .catch(() => ({}));
                                          if (r.ok) {
                                            notify(
                                              `Masa tunggu WD 24 jam @${m.username} dicabut.`
                                            );
                                            void refreshMembersOnly();
                                          } else {
                                            notify(
                                              normalizeUserErrorMessage(
                                                rd.error,
                                                "Gagal mencabut masa tunggu WD."
                                              ),
                                              "error"
                                            );
                                          }
                                        },
                                      })
                                    }
                                  >
                                    Cabut Tunggu WD
                                  </Button>
                                )}
                            </div>
                          </div>
                        ))}
                    </div>

                    {/* Desktop Table */}
                    <div className="hidden md:block overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-[#E5E7EB] text-zinc-500">
                            <th className="py-2.5 px-3 font-semibold">Nama</th>
                            <th className="py-2.5 px-3 font-semibold">
                              Username
                            </th>
                            <th className="py-2.5 px-3 font-semibold">Kota</th>
                            <th className="py-2.5 px-3 font-semibold">
                              Status
                            </th>
                            <th className="py-2.5 px-3 font-semibold text-right">
                              Aksi
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-zinc-100">
                          {filteredMembers
                            .slice((memberPage - 1) * 5, memberPage * 5)
                            .map((m) => (
                              <tr key={m.id} className="hover:bg-zinc-50/70">
                                <td className="py-3 px-3">
                                  <div className="font-semibold text-zinc-900">
                                    {m.fullName}
                                  </div>
                                  <div className="text-[11px] text-zinc-500">
                                    {formatCycleStatusId(m.cycleStatus)}
                                    {m.bankAccount
                                      ? ` · ${m.bankAccount.bankName} ${
                                          m.bankAccount.maskedNumber || ""
                                        }`
                                      : ""}
                                  </div>
                                </td>
                                <td className="py-3 px-3 text-zinc-600">
                                  <div>@{m.username}</div>
                                  {m.maskedWa && (
                                    <div className="text-[11px] font-mono text-zinc-400">
                                      {m.maskedWa}
                                    </div>
                                  )}
                                </td>
                                <td className="py-3 px-3 text-zinc-600">
                                  {m.city}
                                </td>
                                <td className="py-3 px-3">
                                  <Badge
                                    tone={
                                      m.isSuspended
                                        ? "ditolak"
                                        : m.isWdFrozen
                                        ? "menunggu"
                                        : "aktif"
                                    }
                                  >
                                    {m.isSuspended
                                      ? "Ditangguhkan"
                                      : m.isWdFrozen
                                      ? "WD Dibekukan"
                                      : "Aktif"}
                                  </Badge>
                                </td>
                                <td className="py-3 px-3 text-right">
                                  <div className="inline-flex flex-wrap justify-end gap-1.5">
                                    <Button
                                      size="sm"
                                      variant="secondary"
                                      onClick={() => setResetTarget(m)}
                                    >
                                      Bantu Reset Password
                                    </Button>
                                    <Button
                                      size="sm"
                                      variant="secondary"
                                      onClick={() =>
                                        setConfirmState({
                                          open: true,
                                          title: `Aktifkan Mode Bantuan untuk @${m.username}`,
                                          description:
                                            "Mode Bantuan bersifat hanya baca untuk memeriksa kendala member. Aksi WD, deposit, ubah rekening, password, dan chat sebagai member tetap diblokir dan dicatat di Audit Log.",
                                          confirmLabel: "Masuk Mode Bantuan",
                                          variant: "primary",
                                          requireNote: true,
                                          noteLabel:
                                            "Alasan / Nomor Tiket Bantuan (wajib)",
                                          notePlaceholder:
                                            "Misal: Tiket #... — cek kendala tampilan mitra atau saldo...",
                                          onConfirm: async (reason) => {
                                            setConfirmState(null);
                                            const r = await fetch(
                                              "/api/admin/controls",
                                              {
                                                method: "POST",
                                                headers: {
                                                  "Content-Type":
                                                    "application/json",
                                                },
                                                body: JSON.stringify({
                                                  action: "IMPERSONATE_START",
                                                  targetUserId: m.id,
                                                  reason,
                                                }),
                                              }
                                            );
                                            if (r.ok) {
                                              window.location.href =
                                                "/dashboard";
                                            } else {
                                              const d = await r.json();
                                              notify(
                                                normalizeUserErrorMessage(
                                                  d.error,
                                                  "Gagal mengaktifkan Mode Bantuan."
                                                ),
                                                "error"
                                              );
                                            }
                                          },
                                        })
                                      }
                                    >
                                      Mode Bantuan
                                    </Button>
                                    <Button
                                      size="sm"
                                      variant={m.isWdFrozen ? "secondary" : "danger"}
                                      disabled={controlSubmittingKey === `wd-${m.id}`}
                                      onClick={() => {
                                        const meta = getMemberControlMeta(
                                          "FREEZE_USER_WD",
                                          !m.isWdFrozen,
                                          m.username
                                        );
                                        setConfirmState({
                                          open: true,
                                          title: meta.title,
                                          description: meta.description,
                                          confirmLabel: meta.confirmLabel,
                                          variant: meta.variant,
                                          impactDetails: meta.impactDetails,
                                          requireNote: true,
                                          noteLabel: "Alasan darurat (wajib)",
                                          notePlaceholder: m.isWdFrozen
                                            ? "Misal: Verifikasi selesai, penarikan dana dibuka kembali..."
                                            : "Misal: Indikasi aktivitas mencurigakan, perlu verifikasi...",
                                          onConfirm: async (reason) => {
                                            setControlSubmittingKey(`wd-${m.id}`);
                                            try {
                                              const r = await fetch("/api/admin/controls", {
                                                method: "POST",
                                                headers: {
                                                  "Content-Type":
                                                    "application/json",
                                                },
                                                body: JSON.stringify({
                                                  action: "FREEZE_USER_WD",
                                                  targetUserId: m.id,
                                                  frozen: !m.isWdFrozen,
                                                  reason,
                                                }),
                                              });
                                              const d = (await r.json().catch(() => ({}))) as {
                                                error?: string;
                                              };
                                              setConfirmState(null);
                                              if (!r.ok) {
                                                notify(
                                                  d.error ||
                                                    "Gagal memperbarui status WD member.",
                                                  "error"
                                                );
                                                return;
                                              }
                                              notify(
                                                formatMemberControlSuccessToast(
                                                  "FREEZE_USER_WD",
                                                  !m.isWdFrozen,
                                                  m.username
                                                )
                                              );
                                              void refreshMembersOnly();
                                            } catch {
                                              setConfirmState(null);
                                              notify(
                                                "Koneksi terputus saat memperbarui status WD member.",
                                                "error"
                                              );
                                            } finally {
                                              setControlSubmittingKey(null);
                                            }
                                          },
                                        });
                                      }}
                                    >
                                      {m.isWdFrozen ? "Buka Kembali WD" : "Bekukan WD"}
                                    </Button>
                                    {m.bankAccount?.isLocked && (
                                      <Button
                                        size="sm"
                                        variant="secondary"
                                        onClick={() => setUnlockTarget(m)}
                                      >
                                        Buka Bank
                                      </Button>
                                    )}
                                    {role === "DEVELOPER" &&
                                      isBankCooldownActive(
                                        m.bankAccount?.wdCooldownUntil
                                      ) && (
                                        <Button
                                          size="sm"
                                          variant="soft"
                                          onClick={() =>
                                            setConfirmState({
                                              open: true,
                                              title: `Cabut Masa Tunggu WD 24 Jam @${m.username}?`,
                                              description:
                                                "Tindakan khusus Pengembang Sistem untuk mencabut masa tunggu keamanan rekening baru sebelum 24 jam berakhir.",
                                              confirmLabel: "Cabut Masa Tunggu",
                                              variant: "danger",
                                              requireNote: true,
                                              noteLabel:
                                                "Alasan darurat (wajib)",
                                              notePlaceholder:
                                                "Misal: Verifikasi darurat selesai bersama pemilik rekening...",
                                              onConfirm: async (reason) => {
                                                setConfirmState(null);
                                                const r = await fetch(
                                                  "/api/admin/controls",
                                                  {
                                                    method: "POST",
                                                    headers: {
                                                      "Content-Type":
                                                        "application/json",
                                                    },
                                                    body: JSON.stringify({
                                                      action:
                                                        "CLEAR_BANK_COOLDOWN",
                                                      targetUserId: m.id,
                                                      reason,
                                                    }),
                                                  }
                                                );
                                                const rd = await r
                                                  .json()
                                                  .catch(() => ({}));
                                                if (r.ok) {
                                                  notify(
                                                    `Masa tunggu WD 24 jam @${m.username} dicabut.`
                                                  );
                                                  void refreshMembersOnly();
                                                } else {
                                                  notify(
                                                    normalizeUserErrorMessage(
                                                      rd.error,
                                                      "Gagal mencabut masa tunggu WD."
                                                    ),
                                                    "error"
                                                  );
                                                }
                                              },
                                            })
                                          }
                                        >
                                          Cabut Tunggu WD
                                        </Button>
                                      )}
                                  </div>
                                </td>
                              </tr>
                            ))}
                        </tbody>
                      </table>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <MiniPager
                        page={memberPage}
                        totalItems={filteredMembers.length}
                        pageSize={5}
                        onChange={setMemberPage}
                      />
                      {memberNextCursor !== null && (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => void loadMoreMembers()}
                        >
                          Muat lebih banyak ({members.length}/{memberTotal})
                        </Button>
                      )}
                    </div>
                  </>
                )}
              </Card>
            )}

            {/* KONTROL KRITIKAL & DARURAT */}
            {(role === "ADMIN_MEMBER" || role === "DEVELOPER") && (
              <div id="corp-kontrol" className="grid md:grid-cols-2 gap-4 scroll-mt-20">
                <Card padding="lg" className="space-y-4 border-red-200/80">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h2 className="font-heading text-lg font-bold text-zinc-900 flex items-center gap-2">
                        <Snowflake className="w-4 h-4 text-[#DC2626]" />
                        Kontrol Kritikal — hanya untuk keadaan darurat
                      </h2>
                      <p className="text-xs text-zinc-500 mt-0.5">
                        {isFreezeEditMode
                          ? "Kontrol terbuka. Setiap tindakan wajib disertai alasan darurat dan dicatat di log audit."
                          : "Terkunci secara bawaan untuk mencegah perubahan tidak sengaja."}
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant={isFreezeEditMode ? "primary" : "secondary"}
                      onClick={() => setIsFreezeEditMode((v) => !v)}
                    >
                      {isFreezeEditMode ? (
                        <>
                          <Lock className="w-3.5 h-3.5" />
                          Kunci Kontrol
                        </>
                      ) : (
                        <>
                          <Unlock className="w-3.5 h-3.5" />
                          Buka Kunci Kontrol
                        </>
                      )}
                    </Button>
                  </div>

                  <div className="space-y-2.5">
                    {(
                      [
                        { key: "FREEZE_WD", label: "Bekukan pengajuan WD" },
                        { key: "FREEZE_DEPOSIT", label: "Bekukan modul deposit" },
                        {
                          key: "FREEZE_REGISTER",
                          label: "Bekukan pendaftaran baru",
                        },
                        { key: "FREEZE_ALL", label: "Mode pemeliharaan sistem" },
                      ] as Array<{ key: GlobalFreezeKey; label: string }>
                    ).map((item) => {
                      const val =
                        settings.find((s) => s.key === item.key)?.value ||
                        "false";
                      const active = val === "true";
                      const statusText = formatControlStatusLabel(item.key, active);
                      const actionText = formatControlActionLabel(item.key, active);
                      const isSubmitting = controlSubmittingKey === item.key;

                      return (
                        <div
                          key={item.key}
                          className="flex flex-wrap items-center justify-between gap-2 py-2.5 border-b border-zinc-100 last:border-0"
                        >
                          <div className="space-y-0.5 min-w-0">
                            <div className="text-sm font-medium text-zinc-800">
                              {item.label}
                            </div>
                            <Badge tone={active ? "ditolak" : "aktif"}>
                              Status: {statusText}
                            </Badge>
                          </div>
                          <Button
                            size="sm"
                            variant={active ? "secondary" : "danger"}
                            disabled={!isFreezeEditMode || isSubmitting}
                            loading={isSubmitting}
                            onClick={() => {
                              const meta = getCriticalControlMeta(
                                item.key,
                                !active
                              );
                              setConfirmState({
                                open: true,
                                title: meta.title,
                                description: meta.description,
                                confirmLabel: meta.confirmLabel,
                                variant: meta.variant,
                                impactDetails: meta.impactDetails,
                                requireNote: true,
                                noteLabel: "Alasan darurat (wajib)",
                                notePlaceholder: !active
                                  ? "Jelaskan alasan darurat pembekuan ini..."
                                  : "Jelaskan alasan pembukaan kembali kontrol ini...",
                                requireConfirmWord: meta.requireConfirmWord
                                  ? CRITICAL_CONFIRM_WORD
                                  : undefined,
                                onConfirm: async (reason, confirmWord) => {
                                  const ok = await toggleFreeze(
                                    item.key,
                                    val,
                                    reason,
                                    confirmWord
                                  );
                                  if (ok) {
                                    setConfirmState(null);
                                  } else {
                                    setConfirmState(null);
                                  }
                                },
                              });
                            }}
                          >
                            {actionText}
                          </Button>
                        </div>
                      );
                    })}
                  </div>
                  <p className="text-xs text-zinc-500">
                    Setelah berhasil, kontrol otomatis terkunci kembali dan
                    perubahan disimpan ke log audit beserta alasan dan pelaku.
                  </p>
                </Card>

                {/* KELOLA & UPLOAD EBOOK */}
                <Card padding="lg" className="space-y-3 flex flex-col justify-between">
                  <div className="space-y-2">
                    <h2 className="font-heading text-lg font-bold text-zinc-900">
                      Kelola &amp; Upload eBook
                    </h2>
                    <p className="text-xs text-zinc-500 leading-relaxed">
                      Unggah PDF beserta cover gambar melalui halaman khusus
                      admin. Judul &amp; sinopsis dibuat otomatis dan dapat
                      diedit, lalu halaman dikonversi otomatis oleh sistem ke
                      WebP ber-watermark korporat.
                    </p>
                  </div>
                  <div className="pt-2">
                    <Link
                      href="/corporate/ebooks"
                      className="inline-flex items-center justify-center w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-white text-sm font-semibold transition"
                    >
                      Buka Halaman Upload eBook
                    </Link>
                  </div>
                </Card>
              </div>
            )}

            {/* PENGATURAN SISTEM INTI (DEVELOPER) */}
            {role === "DEVELOPER" && (
              <Card padding="lg" className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-heading text-lg font-bold text-zinc-900">
                      Pengaturan Sistem Inti (Developer)
                    </h2>
                    <p className="text-xs text-zinc-500">
                      Terkunci secara default agar parameter biaya &amp; nama
                      aplikasi tidak berubah karena salah klik.
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant={isDevConfigEditMode ? "primary" : "secondary"}
                    onClick={() => setIsDevConfigEditMode((v) => !v)}
                  >
                    {isDevConfigEditMode ? "Batal / Kunci" : "Edit Config"}
                  </Button>
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const cPct = Number(devConfigForm.WD_COMPANY_SHARE_PERCENT);
                    const dPct = Number(devConfigForm.WD_DEVELOPER_SHARE_PERCENT);
                    if (
                      !Number.isInteger(cPct) ||
                      !Number.isInteger(dPct) ||
                      cPct + dPct !== 100
                    ) {
                      notify(
                        "Jumlah porsi perusahaan + developer harus tepat 100%.",
                        "error"
                      );
                      return;
                    }
                    setConfirmState({
                      open: true,
                      title: "Simpan Pengaturan Sistem Inti?",
                      description: `Perubahan parameter biaya WD (${devConfigForm.WD_FEE_PERCENT}% · ${devConfigForm.WD_COMPANY_SHARE_PERCENT}/${devConfigForm.WD_DEVELOPER_SHARE_PERCENT}) memengaruhi transaksi berikutnya.`,
                      confirmLabel: "Simpan & Kunci Config",
                      variant: "danger",
                      onConfirm: async () => {
                        setConfirmState(null);
                        const keys = [
                          "APP_NAME",
                          "WD_FEE_PERCENT",
                          "WD_COMPANY_SHARE_PERCENT",
                          "DEPOSIT_BANK_FEE",
                          "WD_BANK_FEE",
                          "GATEWAY_QRIS_ENABLED",
                          "GATEWAY_VA_ENABLED",
                          "GATEWAY_DISBURSEMENT_ENABLED",
                        ] as const;
                        for (const key of keys) {
                          const r = await fetch("/api/admin/controls", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({
                              action: "TOGGLE_SETTING",
                              key,
                              value: devConfigForm[key],
                            }),
                          });
                          if (!r.ok) {
                            const d = (await r.json().catch(() => ({}))) as {
                              error?: string;
                            };
                            const settingLabel =
                              SETTING_KEY_LABELS[key] || "pengaturan sistem";
                            notify(
                              normalizeUserErrorMessage(
                                d.error,
                                `Gagal menyimpan ${settingLabel}. Periksa nilai lalu coba lagi.`
                              ),
                              "error"
                            );
                            return;
                          }
                        }
                        setIsDevConfigEditMode(false);
                        notify(
                          "Pengaturan Sistem Inti berhasil diperbarui dan dikunci kembali."
                        );
                        void refreshQueues();
                      },
                    });
                  }}
                  className="grid sm:grid-cols-4 gap-3 text-xs"
                >
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 mb-1">
                      Nama Aplikasi
                    </label>
                    <input
                      type="text"
                      disabled={!isDevConfigEditMode}
                      value={devConfigForm.APP_NAME}
                      onChange={(e) =>
                        setDevConfigForm({
                          ...devConfigForm,
                          APP_NAME: e.target.value,
                        })
                      }
                      className={inputBaseClass}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 mb-1">
                      Biaya Admin WD (%)
                    </label>
                    <input
                      type="number"
                      disabled={!isDevConfigEditMode}
                      value={devConfigForm.WD_FEE_PERCENT}
                      onChange={(e) =>
                        setDevConfigForm({
                          ...devConfigForm,
                          WD_FEE_PERCENT: e.target.value,
                        })
                      }
                      className={`${inputBaseClass} font-mono`}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 mb-1">
                      Biaya Bank Deposit (Rp)
                    </label>
                    <input
                      type="number"
                      disabled={!isDevConfigEditMode}
                      value={devConfigForm.DEPOSIT_BANK_FEE}
                      onChange={(e) =>
                        setDevConfigForm({
                          ...devConfigForm,
                          DEPOSIT_BANK_FEE: e.target.value,
                        })
                      }
                      className={`${inputBaseClass} font-mono`}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 mb-1">
                      Biaya Bank WD (Rp)
                    </label>
                    <input
                      type="number"
                      disabled={!isDevConfigEditMode}
                      value={devConfigForm.WD_BANK_FEE}
                      onChange={(e) =>
                        setDevConfigForm({
                          ...devConfigForm,
                          WD_BANK_FEE: e.target.value,
                        })
                      }
                      className={`${inputBaseClass} font-mono`}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 mb-1">
                      QRIS Otomatis
                    </label>
                    <select
                      disabled={!isDevConfigEditMode}
                      value={devConfigForm.GATEWAY_QRIS_ENABLED}
                      onChange={(e) =>
                        setDevConfigForm({
                          ...devConfigForm,
                          GATEWAY_QRIS_ENABLED: e.target.value,
                        })
                      }
                      className={inputBaseClass}
                    >
                      <option value="true">Aktif</option>
                      <option value="false">Nonaktif</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 mb-1">
                      VA Otomatis
                    </label>
                    <select
                      disabled={!isDevConfigEditMode}
                      value={devConfigForm.GATEWAY_VA_ENABLED}
                      onChange={(e) =>
                        setDevConfigForm({
                          ...devConfigForm,
                          GATEWAY_VA_ENABLED: e.target.value,
                        })
                      }
                      className={inputBaseClass}
                    >
                      <option value="true">Aktif</option>
                      <option value="false">Nonaktif</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 mb-1">
                      Disbursement WD Otomatis
                    </label>
                    <select
                      disabled={!isDevConfigEditMode}
                      value={devConfigForm.GATEWAY_DISBURSEMENT_ENABLED}
                      onChange={(e) =>
                        setDevConfigForm({
                          ...devConfigForm,
                          GATEWAY_DISBURSEMENT_ENABLED: e.target.value,
                        })
                      }
                      className={inputBaseClass}
                    >
                      <option value="true">Aktif</option>
                      <option value="false">Nonaktif</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 mb-1">
                      Porsi Perusahaan (%)
                    </label>
                    <input
                      type="number"
                      disabled={!isDevConfigEditMode}
                      value={devConfigForm.WD_COMPANY_SHARE_PERCENT}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        const comp =
                          Number.isFinite(val) && val >= 0 && val <= 100
                            ? String(100 - Math.round(val))
                            : devConfigForm.WD_DEVELOPER_SHARE_PERCENT;
                        setDevConfigForm({
                          ...devConfigForm,
                          WD_COMPANY_SHARE_PERCENT: e.target.value,
                          WD_DEVELOPER_SHARE_PERCENT: comp,
                        });
                      }}
                      className={`${inputBaseClass} font-mono`}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 mb-1">
                      Biaya Bank Deposit (Rp)
                    </label>
                    <input
                      type="number"
                      disabled={!isDevConfigEditMode}
                      value={devConfigForm.DEPOSIT_BANK_FEE}
                      onChange={(e) =>
                        setDevConfigForm({
                          ...devConfigForm,
                          DEPOSIT_BANK_FEE: e.target.value,
                        })
                      }
                      className={`${inputBaseClass} font-mono`}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 mb-1">
                      Biaya Bank WD (Rp)
                    </label>
                    <input
                      type="number"
                      disabled={!isDevConfigEditMode}
                      value={devConfigForm.WD_BANK_FEE}
                      onChange={(e) =>
                        setDevConfigForm({
                          ...devConfigForm,
                          WD_BANK_FEE: e.target.value,
                        })
                      }
                      className={`${inputBaseClass} font-mono`}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 mb-1">
                      QRIS Otomatis
                    </label>
                    <select
                      disabled={!isDevConfigEditMode}
                      value={devConfigForm.GATEWAY_QRIS_ENABLED}
                      onChange={(e) =>
                        setDevConfigForm({
                          ...devConfigForm,
                          GATEWAY_QRIS_ENABLED: e.target.value,
                        })
                      }
                      className={inputBaseClass}
                    >
                      <option value="true">Aktif</option>
                      <option value="false">Nonaktif</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 mb-1">
                      VA Otomatis
                    </label>
                    <select
                      disabled={!isDevConfigEditMode}
                      value={devConfigForm.GATEWAY_VA_ENABLED}
                      onChange={(e) =>
                        setDevConfigForm({
                          ...devConfigForm,
                          GATEWAY_VA_ENABLED: e.target.value,
                        })
                      }
                      className={inputBaseClass}
                    >
                      <option value="true">Aktif</option>
                      <option value="false">Nonaktif</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 mb-1">
                      Disbursement WD Otomatis
                    </label>
                    <select
                      disabled={!isDevConfigEditMode}
                      value={devConfigForm.GATEWAY_DISBURSEMENT_ENABLED}
                      onChange={(e) =>
                        setDevConfigForm({
                          ...devConfigForm,
                          GATEWAY_DISBURSEMENT_ENABLED: e.target.value,
                        })
                      }
                      className={inputBaseClass}
                    >
                      <option value="true">Aktif</option>
                      <option value="false">Nonaktif</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 mb-1">
                      Porsi Developer (%)
                    </label>
                    <input
                      type="number"
                      disabled={!isDevConfigEditMode}
                      value={devConfigForm.WD_DEVELOPER_SHARE_PERCENT}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        const comp =
                          Number.isFinite(val) && val >= 0 && val <= 100
                            ? String(100 - Math.round(val))
                            : devConfigForm.WD_COMPANY_SHARE_PERCENT;
                        setDevConfigForm({
                          ...devConfigForm,
                          WD_DEVELOPER_SHARE_PERCENT: e.target.value,
                          WD_COMPANY_SHARE_PERCENT: comp,
                        });
                      }}
                      className={`${inputBaseClass} font-mono`}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 mb-1">
                      Biaya Bank Deposit (Rp)
                    </label>
                    <input
                      type="number"
                      disabled={!isDevConfigEditMode}
                      value={devConfigForm.DEPOSIT_BANK_FEE}
                      onChange={(e) =>
                        setDevConfigForm({
                          ...devConfigForm,
                          DEPOSIT_BANK_FEE: e.target.value,
                        })
                      }
                      className={`${inputBaseClass} font-mono`}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 mb-1">
                      Biaya Bank WD (Rp)
                    </label>
                    <input
                      type="number"
                      disabled={!isDevConfigEditMode}
                      value={devConfigForm.WD_BANK_FEE}
                      onChange={(e) =>
                        setDevConfigForm({
                          ...devConfigForm,
                          WD_BANK_FEE: e.target.value,
                        })
                      }
                      className={`${inputBaseClass} font-mono`}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 mb-1">
                      QRIS Otomatis
                    </label>
                    <select
                      disabled={!isDevConfigEditMode}
                      value={devConfigForm.GATEWAY_QRIS_ENABLED}
                      onChange={(e) =>
                        setDevConfigForm({
                          ...devConfigForm,
                          GATEWAY_QRIS_ENABLED: e.target.value,
                        })
                      }
                      className={inputBaseClass}
                    >
                      <option value="true">Aktif</option>
                      <option value="false">Nonaktif</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 mb-1">
                      VA Otomatis
                    </label>
                    <select
                      disabled={!isDevConfigEditMode}
                      value={devConfigForm.GATEWAY_VA_ENABLED}
                      onChange={(e) =>
                        setDevConfigForm({
                          ...devConfigForm,
                          GATEWAY_VA_ENABLED: e.target.value,
                        })
                      }
                      className={inputBaseClass}
                    >
                      <option value="true">Aktif</option>
                      <option value="false">Nonaktif</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 mb-1">
                      Disbursement WD Otomatis
                    </label>
                    <select
                      disabled={!isDevConfigEditMode}
                      value={devConfigForm.GATEWAY_DISBURSEMENT_ENABLED}
                      onChange={(e) =>
                        setDevConfigForm({
                          ...devConfigForm,
                          GATEWAY_DISBURSEMENT_ENABLED: e.target.value,
                        })
                      }
                      className={inputBaseClass}
                    >
                      <option value="true">Aktif</option>
                      <option value="false">Nonaktif</option>
                    </select>
                  </div>
                  {isDevConfigEditMode && (
                    <div className="sm:col-span-4 flex justify-end">
                      <Button type="submit">Simpan &amp; Kunci Config</Button>
                    </div>
                  )}
                </form>
              </Card>
            )}

            {/* REKENING PERUSAHAAN & QRIS */}
            {(role === "ADMIN_MEMBER" || role === "DEVELOPER") && (
              <Card padding="lg" className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-heading text-lg font-bold text-zinc-900">
                    Rekening Perusahaan &amp; QRIS
                  </h2>
                  <div className="flex items-center gap-2">
                    <Badge
                      tone={companyPayForm.isLocked ? "aktif" : "menunggu"}
                      withLockIcon={companyPayForm.isLocked}
                    >
                      {companyPayForm.isLocked ? "Terkunci" : "Siap Edit"}
                    </Badge>
                    {!companyPayForm.isLocked && (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => setIsPaymentEditMode((v) => !v)}
                      >
                        {isPaymentEditMode ? "Batal" : "Edit Rekening"}
                      </Button>
                    )}
                    {role === "DEVELOPER" && companyPayForm.isLocked && (
                      <Button
                        size="sm"
                        variant="soft"
                        onClick={async () => {
                          const r = await fetch("/api/company-payment", {
                            method: "PATCH",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ locked: false }),
                          });
                          if (r.ok) {
                            notify("Kunci Rekening Perusahaan dibuka.");
                            loadAll();
                          }
                        }}
                      >
                        Buka Kunci (Developer)
                      </Button>
                    )}
                  </div>
                </div>

                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const fd = new FormData();
                    fd.append("bankName", companyPayForm.bankName);
                    fd.append("accountNumber", companyPayForm.accountNumber);
                    fd.append("accountHolder", companyPayForm.accountHolder);
                    fd.append("qrisMerchant", companyPayForm.qrisMerchant);
                    fd.append("lockNow", String(companyPayForm.lockNow));
                    if (qrisUploadFile) fd.append("qrisImage", qrisUploadFile);

                    const r = await fetch("/api/company-payment", {
                      method: "PUT",
                      body: fd,
                    });
                    const d = await r.json();
                    notify(
                      r.ok
                        ? "Rekening Perusahaan & QRIS diperbarui."
                        : d.error,
                      r.ok ? "success" : "error"
                    );
                    if (r.ok) {
                      setQrisUploadFile(null);
                      setIsPaymentEditMode(false);
                      loadAll();
                    }
                  }}
                  className="grid sm:grid-cols-2 gap-3"
                >
                  <input
                    type="text"
                    required
                    disabled={companyPayForm.isLocked || !isPaymentEditMode}
                    placeholder="Nama Bank"
                    value={companyPayForm.bankName}
                    onChange={(e) =>
                      setCompanyPayForm({
                        ...companyPayForm,
                        bankName: e.target.value,
                      })
                    }
                    className={inputBaseClass}
                  />
                  <input
                    type="text"
                    required
                    disabled={companyPayForm.isLocked || !isPaymentEditMode}
                    placeholder="Nomor Rekening Perusahaan"
                    value={companyPayForm.accountNumber}
                    onChange={(e) =>
                      setCompanyPayForm({
                        ...companyPayForm,
                        accountNumber: e.target.value,
                      })
                    }
                    className={`${inputBaseClass} font-mono`}
                  />
                  <input
                    type="text"
                    required
                    disabled={companyPayForm.isLocked || !isPaymentEditMode}
                    placeholder="Atas Nama Rekening"
                    value={companyPayForm.accountHolder}
                    onChange={(e) =>
                      setCompanyPayForm({
                        ...companyPayForm,
                        accountHolder: e.target.value,
                      })
                    }
                    className={inputBaseClass}
                  />
                  <input
                    type="text"
                    required
                    disabled={companyPayForm.isLocked || !isPaymentEditMode}
                    placeholder="Nama Merchant QRIS"
                    value={companyPayForm.qrisMerchant}
                    onChange={(e) =>
                      setCompanyPayForm({
                        ...companyPayForm,
                        qrisMerchant: e.target.value,
                      })
                    }
                    className={inputBaseClass}
                  />
                  {!companyPayForm.isLocked && isPaymentEditMode && (
                    <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-3 pt-1">
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) =>
                          setQrisUploadFile(e.target.files?.[0] || null)
                        }
                        className="text-xs"
                      />
                      <div className="flex items-center gap-3">
                        <label className="flex items-center gap-1.5 text-xs font-semibold text-zinc-700">
                          <input
                            type="checkbox"
                            checked={companyPayForm.lockNow}
                            onChange={(e) =>
                              setCompanyPayForm({
                                ...companyPayForm,
                                lockNow: e.target.checked,
                              })
                            }
                          />
                          Kunci Rekening &amp; QRIS
                        </label>
                        <Button type="submit" size="sm">
                          Simpan Pembayaran
                        </Button>
                      </div>
                    </div>
                  )}
                </form>
              </Card>
            )}

            {/* RUANG CHAT ADMIN (RINGKASAN -> /corporate/chat) */}
            {(role === "ADMIN_MEMBER" || role === "DEVELOPER") && (
              <Card padding="lg" className="space-y-4">
                <div
                  id="corp-tiket"
                  className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 scroll-mt-20"
                >
                  <div className="space-y-1">
                    <h2 className="font-heading text-lg font-bold text-zinc-900">
                      Ruang Chat &amp; Tiket Kendala Member
                    </h2>
                    <p className="text-xs text-zinc-600">
                      Penanganan tiket, catatan internal, prioritas, dan konteks member kini terpusat di Ruang Chat Admin 3-kolom.
                    </p>
                    <div className="flex flex-wrap gap-3 pt-1 text-xs">
                      <span>
                        Aktif/Terbuka:{" "}
                        <strong className="text-[#991B1B]">
                          {
                            tickets.filter(
                              (t) =>
                                t.status !== "RESOLVED" && t.status !== "CLOSED"
                            ).length
                          }
                        </strong>
                      </span>
                      <span>
                        Belum dibaca:{" "}
                        <strong className="text-[#DC2626]">
                          {tickets.reduce(
                            (sum, t) => sum + (t.adminUnreadCount || 0),
                            0
                          )}
                        </strong>
                      </span>
                      <span>
                        Selesai/Ditutup:{" "}
                        <strong className="text-emerald-700">
                          {
                            tickets.filter(
                              (t) =>
                                t.status === "RESOLVED" || t.status === "CLOSED"
                            ).length
                          }
                        </strong>
                      </span>
                    </div>
                  </div>
                  <Link
                    href="/corporate/chat"
                    className="inline-flex items-center justify-center min-h-[44px] px-5 py-2.5 rounded-xl bg-[#DC2626] hover:bg-[#991B1B] text-white text-xs font-bold transition shrink-0"
                  >
                    Buka Ruang Chat Admin →
                  </Link>
                </div>
              </Card>
            )}

            {/* AKSES SESUAI PERAN */}
            <Card padding="lg" className="space-y-3">
              <div className="flex items-center gap-2 font-heading text-base font-bold text-zinc-900">
                <Lock className="w-4 h-4 text-[#991B1B]" />
                <span>Akses sesuai peran</span>
              </div>
              <div className="divide-y divide-zinc-100 text-xs">
                {[
                  {
                    r: "COMPANY_MAIN",
                    desc: "Dashboard eksekutif, sebaran kota, serta dana perusahaan (tanpa kode unik, aktivasi, maupun % developer).",
                  },
                  {
                    r: "ADMIN_MEMBER",
                    desc: "Akses perusahaan, verifikasi deposit dan penarikan dana, chat, layanan admin, pembekuan darurat, dan pemeliharaan sistem.",
                  },
                  {
                    r: "CONSULTANT",
                    desc: "Akses member, riwayat aktivasi dan WD konsultan kapan saja.",
                  },
                  {
                    r: "DEVELOPER",
                    desc: "Akses admin, riwayat dana lengkap, penangguhan akun, audit menyeluruh, dan pengaturan sistem.",
                  },
                  {
                    r: "MEMBER",
                    desc: "Deposit, referral, profil, lock rekening, WD, chat, eBook, dan help center.",
                  },
                ].map((item) => (
                  <div
                    key={item.r}
                    className="py-2.5 flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-4"
                  >
                    <span className="font-semibold text-[#991B1B] sm:w-48 shrink-0">
                      {formatRoleLabel(item.r)}
                    </span>
                    <span className="text-zinc-600">{item.desc}</span>
                  </div>
                ))}
              </div>
            </Card>
          </>
        )}
      </div>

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
          impactDetails={confirmState.impactDetails}
          requireConfirmWord={confirmState.requireConfirmWord}
          onCancel={() => setConfirmState(null)}
          onConfirm={confirmState.onConfirm}
        />
      )}

      <AdminResetPasswordModal
        member={resetTarget}
        onClose={() => setResetTarget(null)}
        onSuccess={(msg) => notify(msg)}
      />

      <AdminUnlockBankModal
        member={unlockTarget}
        onClose={() => setUnlockTarget(null)}
        onSuccess={(msg) => {
          notify(msg);
          void refreshMembersOnly();
        }}
      />
    </AppShell>
  );
}
