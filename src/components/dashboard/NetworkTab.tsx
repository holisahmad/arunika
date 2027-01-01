"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Lock, Check } from "lucide-react";
import { Card, DarkCard } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { SlotProgress } from "@/components/ui/SlotProgress";
import { StatusBanner } from "@/components/ui/StatusBanner";
import { EmptyState } from "@/components/ui/EmptyState";
import { CopyButton } from "@/components/ui/CopyButton";
import { formatDateTimeId } from "@/lib/ui-labels";
import {
  CYCLE_STATUS_OPTIONS,
  formatCycleStatusId,
} from "@/lib/dashboard-helpers";
import { DashboardData } from "./types";

interface NetworkTabProps {
  data: DashboardData;
  landingUrl: string;
}

function getChildStatusBadge(
  isSuspended?: boolean,
  cycleStatus?: string
): { label: string; tone: "aktif" | "menunggu" | "ditolak" | "netral" } {
  if (isSuspended) return { label: "Ditangguhkan", tone: "ditolak" };
  if (cycleStatus === "RESET_AWAITING_DEPOSIT")
    return { label: "Reset", tone: "menunggu" };
  if (cycleStatus === "REGISTERED_UNPAID")
    return { label: "Belum Bayar", tone: "netral" };
  if (cycleStatus)
    return { label: formatCycleStatusId(cycleStatus), tone: "aktif" };
  return { label: "Aktif", tone: "aktif" };
}

export function NetworkTab({ data, landingUrl }: NetworkTabProps) {
  const currentStage = data.activeCycle?.currentStage ?? 0;
  const cycleStatus = data.activeCycle?.status || "REGISTERED_UNPAID";
  const [selectedStage, setSelectedStage] = useState<number>(
    currentStage > 0 ? currentStage : 1
  );

  useEffect(() => {
    if (currentStage > 0) {
      setSelectedStage(currentStage);
    }
  }, [currentStage]);

  const stageSlot = data.activeCycle?.slots.find(
    (s) => s.stage === selectedStage
  );
  const children = stageSlot?.childSlots ?? [];
  const activeCount = stageSlot?.childrenCount ?? children.length;
  const emptyCount = Math.max(0, 5 - activeCount);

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

  const queueNum = stageSlot?.queueSeq ? `#${stageSlot.queueSeq}` : "#—";
  const qualifiedTime = stageSlot?.qualifiedAt
    ? formatDateTimeId(stageSlot.qualifiedAt)
    : "Menunggu aktivasi tahap";

  const isStageLocked =
    currentStage === 0 ||
    (selectedStage > currentStage && cycleStatus !== "STAGE_3_COMPLETED");
  const isStageCompleted =
    (currentStage > selectedStage || cycleStatus === "STAGE_3_COMPLETED") &&
    activeCount >= 5;

  return (
    <div className="space-y-5 animate-bottom-up">
      <div>
        <div className="text-[11px] font-bold uppercase tracking-wider text-[#991B1B]">
          JARINGAN FIFO
        </div>
        <h1 className="font-heading text-2xl md:text-3xl font-extrabold text-zinc-900 mt-1">
          Jaringan Anda
        </h1>
        <p className="text-sm text-zinc-500 mt-1">
          Pantau lima mitra dan urutan konfirmasi pada setiap tahap.
        </p>
      </div>

      {/* STAGE TABS */}
      <div
        role="tablist"
        aria-label="Pilih tahap jaringan"
        onKeyDown={(e) => {
          if (e.key === "ArrowRight") {
            e.preventDefault();
            setSelectedStage((s) => (s >= 3 ? 1 : s + 1));
          } else if (e.key === "ArrowLeft") {
            e.preventDefault();
            setSelectedStage((s) => (s <= 1 ? 3 : s - 1));
          } else if (e.key === "Home") {
            e.preventDefault();
            setSelectedStage(1);
          } else if (e.key === "End") {
            e.preventDefault();
            setSelectedStage(3);
          }
        }}
        className="grid grid-cols-3 gap-2"
      >
        {[1, 2, 3].map((st) => {
          const active = selectedStage === st;
          const locked =
            currentStage === 0 ||
            (st > currentStage && cycleStatus !== "STAGE_3_COMPLETED");
          const done =
            currentStage > st ||
            (st === 3 && cycleStatus === "STAGE_3_COMPLETED");
          return (
            <button
              key={st}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSelectedStage(st)}
              className={`min-h-[44px] px-2 rounded-xl text-xs sm:text-sm font-semibold transition border inline-flex items-center justify-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DC2626]/50 ${
                active
                  ? "bg-[#DC2626] text-white border-[#DC2626] shadow-sm"
                  : "bg-white text-zinc-700 border-[#E5E7EB] hover:bg-zinc-50"
              }`}
            >
              <span>Tahap {st}</span>
              {locked && (
                <Lock className="w-3.5 h-3.5 opacity-75 shrink-0" aria-label="Terkunci" />
              )}
              {!locked && done && (
                <Check className="w-3.5 h-3.5 shrink-0" aria-label="Selesai" />
              )}
            </button>
          );
        })}
      </div>

      {/* TREE + GLOBAL FIFO QUEUE */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
        <Card padding="lg" className="min-w-0 md:col-span-7 space-y-5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="font-heading text-lg font-bold text-zinc-900">
                Pohon Tahap {selectedStage}
              </h2>
              <p className="text-xs text-zinc-500 mt-0.5">
                {activeCount} mitra aktif · {emptyCount} mitra kosong
              </p>
            </div>
            {isStageLocked ? (
              <Badge tone="terkunci" withLockIcon>
                Terkunci
              </Badge>
            ) : isStageCompleted ? (
              <Badge tone="aktif">Selesai</Badge>
            ) : (
              <Badge tone="tahap">Aktif</Badge>
            )}
          </div>

          <SlotProgress
            slots={slotNodes}
            showTreeConnector
            parentLabel={`${data.user.fullName} · Anda`}
          />

          {emptyCount > 0 && (
            <div className="pt-3 border-t border-zinc-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <span className="text-xs text-zinc-500">
                {currentStage === 0
                  ? "Aktifkan Tahap 1 agar akun Anda masuk antrean FIFO."
                  : "Lengkapi syarat referral dengan membagikan tautan pribadi Anda."}
              </span>
              {currentStage === 0 ? (
                <Link
                  href="/dashboard?tab=deposit"
                  className="inline-flex items-center justify-center min-h-[40px] px-4 py-2 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-semibold shrink-0 transition"
                >
                  Deposit Aktivasi
                </Link>
              ) : (
                <CopyButton
                  value={landingUrl}
                  label="Salin Link Referral"
                  size="sm"
                />
              )}
            </div>
          )}
        </Card>

        <DarkCard
          padding="lg"
          className="md:col-span-5 flex flex-col justify-between space-y-4"
        >
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#EF4444]">
              ANTREAN GLOBAL / TAHAP {selectedStage}
            </div>
            <div className="mt-2 font-mono text-4xl font-extrabold tabular-nums text-white">
              {queueNum}
            </div>
            <div className="mt-2 text-sm font-semibold text-white">
              Nomor urut konfirmasi pembayaran
            </div>
            <div className="mt-1 text-xs text-zinc-400 tabular-nums">
              {qualifiedTime}
            </div>
          </div>
          <p className="text-xs text-zinc-300 leading-relaxed pt-3 border-t border-zinc-800">
            Menunjukkan urutan global saat pembayaran disetujui (bukan jumlah
            antrean tersisa). Maksimal lima child per parent dan tanpa mitra
            ganda. Referral langsung tidak otomatis mengisi mitra FIFO.
          </p>
        </DarkCard>
      </div>

      {/* MEMBER DI BAWAH ANDA */}
      <Card padding="lg" className="space-y-4">
        <h2 className="font-heading text-lg font-bold text-zinc-900">
          Member di bawah Anda
        </h2>

        {children.length === 0 ? (
          <EmptyState
            title={`Belum ada member pada Tahap ${selectedStage}`}
            description="Mitra di bawah Anda akan terisi otomatis berdasarkan urutan konfirmasi pembayaran FIFO global."
            action={
              currentStage === 0 ? (
                <Link
                  href="/dashboard?tab=deposit"
                  className="inline-flex items-center justify-center min-h-[44px] px-4 py-2 rounded-xl bg-[#DC2626] text-white text-xs font-semibold"
                >
                  Deposit Aktivasi
                </Link>
              ) : (
                <div className="flex flex-wrap justify-center gap-2">
                  {data.user.hasFinalUsername !== false ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => navigator.clipboard.writeText(landingUrl)}
                    >
                      Salin Link Referral
                    </Button>
                  ) : (
                    <Link
                      href="/dashboard?tab=profile"
                      className="inline-flex items-center justify-center min-h-[44px] px-4 py-2 rounded-xl border border-zinc-200 bg-white text-zinc-800 text-xs font-semibold hover:bg-zinc-50 transition"
                    >
                      Buat Username Referral
                    </Link>
                  )}
                  <Link
                    href="/marketing"
                    className="inline-flex items-center justify-center min-h-[44px] px-4 py-2 rounded-xl bg-[#DC2626] text-white text-xs font-semibold hover:bg-[#991B1B] transition"
                  >
                    Template &amp; Materi Promosi
                  </Link>
                </div>
              )
            }
          />
        ) : (
          <>
            <div className="space-y-2.5 md:hidden">
              {children.map((child) => {
                const st = getChildStatusBadge(
                  child.cycle.user.isSuspended,
                  child.cycle.status
                );
                return (
                  <div
                    key={child.id}
                    className="p-3.5 rounded-xl bg-[#FAFAFA] border border-[#E5E7EB] flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold text-sm text-zinc-900 truncate">
                          {child.cycle.user.fullName}
                        </span>
                        {child.cycle.user.accountType === "PROMO" && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200 text-[10px] font-semibold text-amber-800">
                            Posisi Promosi
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-zinc-500 mt-0.5 truncate">
                        @{child.cycle.user.username} · {child.cycle.user.city}
                      </div>
                      <div className="text-[11px] text-zinc-400 mt-0.5 tabular-nums">
                        Tahap {selectedStage} ·{" "}
                        {new Date(child.qualifiedAt).toLocaleDateString(
                          "id-ID",
                          {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                          }
                        )}
                      </div>
                    </div>
                    <Badge tone={st.tone}>{st.label}</Badge>
                  </div>
                );
              })}
            </div>

            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E5E7EB] text-zinc-500">
                    <th className="py-2.5 px-3 font-semibold">Member</th>
                    <th className="py-2.5 px-3 font-semibold">Username</th>
                    <th className="py-2.5 px-3 font-semibold">Tahap</th>
                    <th className="py-2.5 px-3 font-semibold">Kota</th>
                    <th className="py-2.5 px-3 font-semibold">Tanggal gabung</th>
                    <th className="py-2.5 px-3 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {children.map((child) => {
                    const st = getChildStatusBadge(
                      child.cycle.user.isSuspended,
                      child.cycle.status
                    );
                    return (
                      <tr key={child.id} className="hover:bg-zinc-50/70">
                        <td className="py-3 px-3 font-semibold text-zinc-900">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span>{child.cycle.user.fullName}</span>
                            {child.cycle.user.accountType === "PROMO" && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200 text-[10px] font-semibold text-amber-800">
                                Posisi Promosi
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-zinc-600">
                          @{child.cycle.user.username}
                        </td>
                        <td className="py-3 px-3 text-zinc-600">
                          Tahap {selectedStage}
                        </td>
                        <td className="py-3 px-3 text-zinc-600">
                          {child.cycle.user.city}
                        </td>
                        <td className="py-3 px-3 text-zinc-600 tabular-nums">
                          {new Date(child.qualifiedAt).toLocaleDateString(
                            "id-ID",
                            {
                              day: "numeric",
                              month: "short",
                              year: "numeric",
                            }
                          )}
                        </td>
                        <td className="py-3 px-3">
                          <Badge tone={st.tone}>{st.label}</Badge>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </Card>

      {/* FIFO EXPLANATION BANNER (Info tone) */}
      <StatusBanner
        tone="info"
        title="Mengapa posisi antrean dan referral berbeda?"
        description="Referral mencatat siapa yang Anda ajak. Penempatan pada pohon mengikuti FIFO global, bukan siapa yang mengundang."
      />

      {/* CYCLE STATUS LEGEND */}
      <Card padding="lg" className="space-y-3">
        <h3 className="font-heading text-base font-bold text-zinc-900">
          Status siklus member
        </h3>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-xs">
          {CYCLE_STATUS_OPTIONS.map((st) => {
            const isCurrent = cycleStatus === st.key;
            return (
              <div
                key={st.key}
                className={`px-3 py-2 rounded-xl border flex items-center gap-2 ${
                  isCurrent
                    ? "bg-red-50 border-red-200 font-bold text-[#991B1B]"
                    : "bg-[#FAFAFA] border-[#E5E7EB] text-zinc-500"
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${
                    isCurrent ? "bg-[#DC2626]" : "bg-zinc-300"
                  }`}
                />
                <span className="truncate">{st.label}</span>
              </div>
            );
          })}
        </div>
        <p className="text-xs text-zinc-500 pt-1">
          Sesudah reset, saldo WD dan akses eBook tetap ada. Deposit ulang
          diperlukan sebelum siklus baru kembali aktif.
        </p>
      </Card>
    </div>
  );
}
