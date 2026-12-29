"use client";

import React from "react";
import Link from "next/link";
import { CheckCircle2, Circle, Lock } from "lucide-react";
import { Card, DarkCard } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { MoneyText } from "@/components/ui/MoneyText";
import { SlotProgress } from "@/components/ui/SlotProgress";
import { StatusBanner } from "@/components/ui/StatusBanner";
import { DashboardBannerSlider } from "@/components/DashboardBannerSlider";
import {
  computeWalletSummary,
  mergeAndSortActivities,
} from "@/lib/dashboard-helpers";
import {
  DashboardData,
  formatCycleStatusId,
  getEbookQuotaForStage,
} from "./types";

interface OverviewTabProps {
  data: DashboardData;
  landingUrl: string;
  onGoDeposit: () => void;
  onGoNetwork: () => void;
  onGoWd: () => void;
  onOpenChat: () => void;
  onCopyReferral: () => void;
  copiedReferral: boolean;
}

function getStarterRemainingDays(createdAt?: string): number | null {
  if (!createdAt) return null;
  const createdMs = new Date(createdAt).getTime();
  if (!Number.isFinite(createdMs)) return null;
  const expiresAt = createdMs + 30 * 86_400_000;
  return Math.max(0, Math.ceil((expiresAt - Date.now()) / 86_400_000));
}

export function OverviewTab({
  data,
  onGoDeposit,
  onGoNetwork,
  onGoWd,
  onOpenChat,
  onCopyReferral,
  copiedReferral,
}: OverviewTabProps) {
  const rawStage = data.activeCycle?.currentStage ?? 0;
  const cycleStatus = data.activeCycle?.status || "REGISTERED_UNPAID";
  const isResetAwaiting = cycleStatus === "RESET_AWAITING_DEPOSIT";
  const isUnpaid = rawStage === 0;
  const stage = rawStage || 1;
  const cycleNumber = data.activeCycle?.cycleNumber ?? 1;
  const cycleStatusLabel = formatCycleStatusId(cycleStatus);

  const hasPendingDeposit = data.deposits.some((d) => d.status === "PENDING");
  const starterRemainingDays = isUnpaid
    ? getStarterRemainingDays(data.user.createdAt)
    : null;

  const currentSlot = data.activeCycle?.slots.find((s) => s.stage === stage);
  const children = currentSlot?.childSlots ?? [];
  const filledCount = currentSlot?.childrenCount ?? children.length;

  const slotNodes = [1, 2, 3, 4, 5].map((idx) => {
    const child = children[idx - 1];
    return {
      index: idx,
      filled: Boolean(child),
      label: child
        ? child.cycle.user.fullName.split(" ")[0] ||
          `@${child.cycle.user.username}`
        : "Kosong",
    };
  });

  const {
    cycleWd,
    refBal,
    lockedBal,
    consultantBal,
    isConsultant,
    readyWdTotal,
    totalBal,
  } = computeWalletSummary(data.wallet, data.user.role);

  const reqRefCount = stage === 1 ? 1 : stage === 2 ? 2 : 5;
  const actualRefCount =
    stage === 1
      ? data.activeCycle?.stage1RefCount ?? 0
      : stage === 2
      ? data.activeCycle?.stage2RefCount ?? 0
      : data.activeCycle?.stage3RefCount ?? 0;

  const paidReferrals = data.paidReferralCount;

  const recentActivities = mergeAndSortActivities(
    { deposits: data.deposits, withdrawals: data.withdrawals },
    4
  ).map((act) => ({
    title: act.title,
    time:
      act.ts > 0
        ? new Date(act.createdAt).toLocaleString("id-ID", {
            day: "numeric",
            month: "short",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
          })
        : "Terbaru",
  }));

  const ebookQuota = getEbookQuotaForStage(stage);
  const starterCount = data.starterCount ?? 2;

  // Contextual WD status hint
  let wdHint: string | null = null;
  if (data.user.isWdFrozen) {
    wdHint = "Penarikan dana (WD) sedang dibekukan oleh admin.";
  } else if (readyWdTotal <= 0) {
    wdHint =
      lockedBal > 0
        ? "Saldo siap WD Rp0. Dana terkunci otomatis menjadi modal tahap berikutnya."
        : "Saldo siap WD Rp0. Kumpulkan bonus referral atau penuhi syarat tahap.";
  } else if (cycleWd === 0 && refBal > 0) {
    wdHint = "Saldo Referral siap ditarik kapan saja (biaya admin 10%).";
  }

  return (
    <div className="space-y-5 animate-bottom-up">
      {/* GREETING HEADER */}
      <div className="space-y-2">
        <div className="text-[11px] font-bold uppercase tracking-wider text-[#991B1B]">
          BERANDA MEMBER
        </div>
        <h1 className="font-heading text-2xl md:text-3xl font-extrabold text-zinc-900">
          Halo, {data.user.fullName}
        </h1>
        <div className="text-xs text-zinc-500">
          @{data.user.username} · {data.user.city}
        </div>
        <div className="pt-0.5">
          <Badge tone="tahap">
            {cycleStatusLabel} · Siklus {cycleNumber}
          </Badge>
        </div>
      </div>

      {/* CONTEXTUAL STATUS BANNERS */}
      {isUnpaid && hasPendingDeposit && (
        <StatusBanner
          tone="warning"
          title="Deposit Menunggu Verifikasi Admin"
          description="Bukti transfer Anda sedang diperiksa. Akun akan otomatis masuk antrean FIFO setelah disetujui."
          action={
            <Button size="sm" variant="secondary" onClick={onGoDeposit}>
              Lihat Status
            </Button>
          }
        />
      )}

      {isUnpaid && !hasPendingDeposit && (
        <StatusBanner
          tone="info"
          title={
            isResetAwaiting
              ? "Siklus Selesai — Menunggu Deposit Ulang"
              : "Akun Belum Aktif di Antrean FIFO"
          }
          description={
            isResetAwaiting
              ? "Saldo WD dan koleksi eBook Anda tetap aman. Lakukan deposit ulang untuk mengaktifkan siklus baru."
              : "Lakukan Deposit Aktivasi Tahap 1 untuk masuk ke antrean 5-slot dan membuka kuota 20 eBook."
          }
          action={
            <Button size="sm" onClick={onGoDeposit}>
              {isResetAwaiting ? "Deposit Ulang" : "Deposit Sekarang"}
            </Button>
          }
        />
      )}

      {data.user.isWdFrozen && (
        <StatusBanner
          tone="warning"
          title="Penarikan Dana (WD) Sedang Dibekukan"
          description="Akun Anda sedang dalam peninjauan admin. Hubungi Admin Member melalui Chat Admin untuk informasi lebih lanjut."
        />
      )}

      {/* TASTEFUL ESTIMATION & INFO BANNER */}
      <DashboardBannerSlider
        hasLockedBank={Boolean(data.bankAccount?.isLocked)}
        isUnpaid={isUnpaid}
        starterCount={starterCount}
        ebookStageQuota={ebookQuota}
      />

      {/* BENTO TOP: DARK WALLET + 5 SLOT PROGRESS */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
        <DarkCard
          padding="lg"
          className="min-w-0 md:col-span-5 flex flex-col justify-between space-y-5"
        >
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#EF4444]">
              DOMPET MEMBER
            </div>
            <div className="mt-2 text-xs text-zinc-300">
              Saldo Siap WD Siklus
            </div>
            <div className="mt-1 text-3xl md:text-4xl font-extrabold font-mono tabular-nums text-white">
              <MoneyText amount={cycleWd} />
            </div>
            <p className="mt-1.5 text-xs text-zinc-400">
              {cycleWd > 0
                ? "Saldo siklus siap ditarik sesuai ketentuan."
                : "Belum ada saldo siklus yang dapat ditarik."}
            </p>
          </div>

          <div className="pt-4 border-t border-zinc-800 space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-zinc-400">Saldo Referral (Siap WD)</span>
              <MoneyText amount={refBal} className="font-bold text-white" />
            </div>
            {isConsultant && (
              <div className="flex items-center justify-between">
                <span className="text-zinc-400">Saldo Konsultan (Siap WD)</span>
                <MoneyText
                  amount={consultantBal}
                  className="font-bold text-white"
                />
              </div>
            )}
            <div className="flex items-center justify-between">
              <span className="text-zinc-400">Saldo Terkunci (Modal Tahap)</span>
              <MoneyText amount={lockedBal} className="font-bold text-white" />
            </div>
            <div className="flex items-center justify-between pt-1.5 border-t border-zinc-800/80">
              <span className="font-semibold text-zinc-200">
                Total saldo (termasuk terkunci)
              </span>
              <MoneyText amount={totalBal} className="font-bold text-white" />
            </div>
          </div>
        </DarkCard>

        <Card
          padding="lg"
          className="md:col-span-7 flex flex-col justify-between space-y-5"
        >
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#991B1B]">
              SIKLUS {cycleNumber} / TAHAP {isUnpaid ? 0 : stage}
            </div>
            <h2 className="font-heading text-xl font-bold text-zinc-900 mt-1">
              {isUnpaid
                ? "Belum masuk antrean tahap"
                : `${filledCount} dari 5 slot terisi`}
            </h2>
          </div>

          <SlotProgress slots={slotNodes} />

          <div className="pt-3 border-t border-zinc-100 space-y-2">
            <div className="text-xs font-semibold text-zinc-900">
              {stage >= 3
                ? "Syarat WD Tahap 3 & Reset Siklus"
                : `Syarat naik ke Tahap ${stage + 1}`}
            </div>
            <div className="space-y-1.5 text-xs">
              <div className="flex items-center gap-2">
                {filledCount >= 5 ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                ) : (
                  <Circle className="w-4 h-4 text-[#DC2626] shrink-0" />
                )}
                <span
                  className={
                    filledCount >= 5 ? "text-emerald-700" : "text-zinc-600"
                  }
                >
                  {stage >= 3 ? "5 member Tahap 3" : "5 member di jaringan"} ·{" "}
                  {filledCount}/5,{" "}
                  {filledCount >= 5 ? "terpenuhi" : "belum terpenuhi"}
                </span>
              </div>
              <div className="flex items-center gap-2">
                {actualRefCount >= reqRefCount ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                ) : (
                  <Circle className="w-4 h-4 text-[#DC2626] shrink-0" />
                )}
                <span
                  className={
                    actualRefCount >= reqRefCount
                      ? "text-emerald-700"
                      : "text-zinc-600"
                  }
                >
                  {stage >= 3
                    ? "Minimal 5 referral Tahap 1 untuk WD lalu reset siklus baru"
                    : `Minimal ${reqRefCount} referral langsung membayar`}{" "}
                  ·{" "}
                  {actualRefCount >= reqRefCount
                    ? "terpenuhi"
                    : `${actualRefCount}/${reqRefCount}`}
                </span>
              </div>
            </div>
          </div>
        </Card>
      </div>

      {/* CONTEXTUAL AKSI CEPAT */}
      <Card padding="md" className="space-y-3">
        <h2 className="font-heading text-base font-bold text-zinc-900">
          Aksi cepat
        </h2>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5">
          {isUnpaid ? (
            hasPendingDeposit ? (
              <Button variant="secondary" fullWidth onClick={onGoDeposit}>
                Menunggu Verifikasi
              </Button>
            ) : (
              <Button variant="primary" fullWidth onClick={onGoDeposit}>
                {isResetAwaiting ? "Deposit Ulang" : "Deposit Aktivasi"}
              </Button>
            )
          ) : (
            <Button variant="primary" fullWidth onClick={onGoNetwork}>
              Pantau Jaringan
            </Button>
          )}

          {data.user.isWdFrozen ? (
            <Button variant="secondary" fullWidth disabled>
              <Lock className="w-3.5 h-3.5" />
              WD Dibekukan
            </Button>
          ) : (
            <Button variant="secondary" fullWidth onClick={onGoWd}>
              Ajukan WD
            </Button>
          )}

          <Button variant="secondary" fullWidth onClick={onCopyReferral}>
            {copiedReferral ? "Link Tersalin" : "Salin Link Referral"}
          </Button>
          <Button variant="secondary" fullWidth onClick={onOpenChat}>
            Chat Admin
          </Button>
        </div>

        {wdHint && (
          <p className="text-[11px] text-zinc-500 leading-relaxed">{wdHint}</p>
        )}
      </Card>

      {/* REFERRAL LANGSUNG & AKTIVITAS TERAKHIR */}
      <div className="grid md:grid-cols-2 gap-4">
        <Card padding="lg" className="space-y-4">
          <h2 className="font-heading text-lg font-bold text-zinc-900">
            Referral langsung
          </h2>
          <div className="rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] p-4">
            <div className="text-xs text-zinc-500">Referral yang membayar</div>
            <div className="font-heading text-2xl font-extrabold text-zinc-900 mt-1">
              {paidReferrals} member
            </div>
            <div className="text-xs text-zinc-500 mt-1">
              Bonus dikreditkan per deposit Tahap 1 terverifikasi.
            </div>
          </div>
          <div>
            <div className="font-mono text-lg font-bold text-[#991B1B] tabular-nums">
              Rp100.000
            </div>
            <p className="text-xs text-zinc-500 mt-1 leading-relaxed">
              Bonus per referral langsung yang membayar Tahap 1. Referral
              langsung tidak otomatis mengisi slot FIFO Anda.
            </p>
          </div>
        </Card>

        <Card padding="lg" className="space-y-4">
          <h2 className="font-heading text-lg font-bold text-zinc-900">
            Aktivitas terakhir
          </h2>
          {recentActivities.length === 0 ? (
            <p className="text-xs text-zinc-500 py-4">
              Belum ada aktivitas transaksi tercatat.
            </p>
          ) : (
            <div className="divide-y divide-zinc-100">
              {recentActivities.map((act, idx) => (
                <div key={idx} className="py-2.5 first:pt-0 last:pb-0">
                  <div className="text-sm font-semibold text-zinc-900">
                    {act.title}
                  </div>
                  <div className="text-xs text-zinc-400 mt-0.5 tabular-nums">
                    {act.time}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* EBOOK PHASE / STARTER BANNER */}
      <div className="rounded-2xl bg-gradient-to-r from-[#7F1D1D] to-[#991B1B] text-white p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="space-y-1">
          <div className="text-[11px] font-bold uppercase tracking-wider text-red-200">
            {isUnpaid
              ? "PERPUSTAKAAN / EBOOK STARTER GRATIS 30 HARI"
              : `PERPUSTAKAAN / FASE ${stage}`}
          </div>
          <div className="font-heading text-xl font-bold">
            {isUnpaid
              ? starterCount === 0
                ? "Katalog eBook Starter sedang disiapkan"
                : starterRemainingDays !== null && starterRemainingDays > 0
                ? `${starterCount} eBook Starter tersedia · Sisa ${starterRemainingDays} hari`
                : starterRemainingDays === 0
                ? `Masa akses ${starterCount} eBook Starter telah berakhir`
                : `${starterCount} eBook Starter tersedia untuk Anda`
              : `${data.ebookCount} eBook tersedia untuk Anda`}
          </div>
          <p className="text-xs text-red-100">
            {isUnpaid
              ? "Gratis 30 hari sejak akun dibuat. Katalog lain terkunci sampai aktivasi Tahap 1."
              : `Kuota fase: ${ebookQuota} judul. Akses tetap aktif setelah reset.`}
          </p>
        </div>
        <Link
          href="/ebooks"
          className="inline-flex items-center justify-center min-h-[44px] px-5 py-2.5 rounded-xl bg-white text-[#991B1B] text-sm font-bold hover:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white transition shrink-0"
        >
          {isUnpaid ? "Baca Sekarang" : "Buka eBook"}
        </Link>
      </div>
    </div>
  );
}
