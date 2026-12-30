"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Lock } from "lucide-react";
import { Card, DarkCard } from "@/components/ui/Card";
import { Badge, BadgeTone } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { MoneyText } from "@/components/ui/MoneyText";
import { FormField, inputBaseClass } from "@/components/ui/FormField";
import { EmptyState } from "@/components/ui/EmptyState";
import { StatusBanner } from "@/components/ui/StatusBanner";
import { BottomSheet } from "@/components/BottomSheet";
import { formatLedgerBucketLabel } from "@/lib/deposit-invoice";
import { MATRIX_CONSTANTS } from "@/lib/matrix-math";
import {
  formatDateTimeId,
  formatGatewayStatusLabel,
  formatRupiahSafe,
  formatWithdrawalSourceLabel,
} from "@/lib/ui-labels";
import {
  formatCooldownEndId,
  isBankCooldownActive,
} from "@/lib/admin-assistance";
import { DashboardData } from "./types";

interface WalletTabProps {
  data: DashboardData;
  onSubmitWd: (
    source: "REFERRAL" | "CYCLE" | "CONSULTANT" | "DEVELOPER",
    amount: number
  ) => Promise<{ ok: boolean; error?: string }>;
}

function wdStatusBadge(status: string): { label: string; tone: BadgeTone } {
  if (status === "APPROVED") return { label: "Disetujui", tone: "aktif" };
  if (status === "REJECTED") return { label: "Ditolak", tone: "ditolak" };
  return { label: "Menunggu", tone: "menunggu" };
}

function formatSourceLabel(src: string): string {
  return formatWithdrawalSourceLabel(src);
}

function maskAccountNumber(num: string): string {
  if (num.length <= 4) return num;
  return `•••• ${num.slice(-4)}`;
}

export function WalletTab({ data, onSubmitWd }: WalletTabProps) {
  const [wdSource, setWdSource] = useState<
    "REFERRAL" | "CYCLE" | "CONSULTANT" | "DEVELOPER"
  >("REFERRAL");
  const [wdAmount, setWdAmount] = useState("100000");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const [wdProofModalUrl, setWdProofModalUrl] = useState<string | null>(null);

  function downloadPersonalCsv() {
    const safeCell = (v: unknown) => {
      const s = String(v ?? "");
      const guarded = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
      return `"${guarded.replace(/"/g, '""')}"`;
    };
    const lines = [
      ["Jenis", "Tanggal", "Sumber/Bucket", "Keterangan", "Gross/Mutasi", "Fee Admin", "Biaya Bank", "Bersih", "Status", "Referensi"]
        .map(safeCell)
        .join(","),
    ];
    for (const w of data.withdrawals) {
      lines.push(
        [
          "WD",
          w.createdAt ? new Date(w.createdAt).toISOString() : "",
          formatSourceLabel(w.sourceType),
          w.maskedBankLabel || "Rekening",
          w.grossAmount,
          w.feeAmount,
          w.bankFee ?? 0,
          w.netAmount,
          wdStatusBadge(w.status).label,
          w.externalId || w.rejectReason || "-",
        ]
          .map(safeCell)
          .join(",")
      );
    }
    for (const l of data.ledgerEntries || []) {
      lines.push(
        [
          "LEDGER",
          new Date(l.createdAt).toISOString(),
          formatLedgerBucketLabel(l.bucket),
          l.description,
          l.amount,
          0,
          0,
          l.amount,
          "Tercatat",
          l.id,
        ]
          .map(safeCell)
          .join(",")
      );
    }
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `riwayat-transaksi-${data.user.username}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const isConsultant = data.user.role === "CONSULTANT";
  const isDeveloper = data.user.role === "DEVELOPER";
  const cycleWd = data.wallet?.cycleWithdrawableBalance ?? 0;
  const refBal = data.wallet?.referralBalance ?? 0;
  const lockedBal = data.wallet?.lockedStageBalance ?? 0;
  const consultantBal = data.wallet?.consultantBalance ?? 0;
  const developerBal = isDeveloper ? data.wallet?.developerBalance ?? 0 : 0;
  const totalWithdrawnGross = data.wallet?.totalWithdrawn ?? 0;

  const sourceBalance =
    wdSource === "REFERRAL"
      ? refBal
      : wdSource === "CYCLE"
      ? cycleWd
      : wdSource === "CONSULTANT"
      ? consultantBal
      : developerBal;

  const minWd =
    wdSource === "CONSULTANT"
      ? MATRIX_CONSTANTS.CONSULTANT_MIN_WD
      : MATRIX_CONSTANTS.MEMBER_MIN_WD;
  const isDevSource = wdSource === "DEVELOPER";
  const feePct = isDevSource ? 0 : MATRIX_CONSTANTS.WD_FEE_PERCENT;
  const wdBankFee = data.gateway?.wdBankFee ?? MATRIX_CONSTANTS.DEFAULT_WD_BANK_FEE;
  const grossPreview = Math.max(0, Math.floor(Number(wdAmount) || 0));
  const feePreview = Math.round((grossPreview * feePct) / 100);
  const netPreview = Math.max(0, grossPreview - feePreview - wdBankFee);

  const cycleStage = data.activeCycle?.currentStage ?? 0;
  const cycleStatus = data.activeCycle?.status || "REGISTERED_UNPAID";
  const prevStage3RefCount = data.activeCycle?.prevStage3RefCount ?? null;
  let cycleReqUnmet: string | null = null;
  if (wdSource === "CYCLE") {
    if (!data.activeCycle || cycleStatus === "REGISTERED_UNPAID") {
      cycleReqUnmet = "Belum ada siklus aktif untuk penarikan saldo siklus.";
    } else if (cycleStatus === "RESET_AWAITING_DEPOSIT") {
      const effectiveRef =
        prevStage3RefCount !== null
          ? prevStage3RefCount
          : data.activeCycle.stage3RefCount ?? 0;
      if (effectiveRef < 5 && cycleWd > 0) {
        cycleReqUnmet = "Syarat WD Tahap 3: minimal 5 referral Tahap 1.";
      }
    } else if (
      cycleStage === 1 &&
      (data.activeCycle.stage1RefCount ?? 0) < 1 &&
      !(prevStage3RefCount !== null && prevStage3RefCount >= 5)
    ) {
      cycleReqUnmet =
        prevStage3RefCount !== null
          ? "Syarat WD Tahap 3: minimal 5 referral Tahap 1."
          : "Syarat WD Tahap 1: minimal 1 referral langsung Tahap 1.";
    } else if (
      cycleStage === 2 &&
      (data.activeCycle.stage2RefCount ?? 0) < 2
    ) {
      cycleReqUnmet = "Syarat WD Tahap 2: minimal 2 referral Tahap 1.";
    } else if (
      cycleStage === 3 &&
      (data.activeCycle.stage3RefCount ?? 0) < 5 &&
      cycleWd > 0
    ) {
      cycleReqUnmet = "Syarat WD Tahap 3: minimal 5 referral Tahap 1.";
    }
  }

  const isBankLocked = Boolean(data.bankAccount?.isLocked);
  const cooldownActive = isBankCooldownActive(data.bankAccount?.wdCooldownUntil);
  const cooldownEndLabel = formatCooldownEndId(
    data.bankAccount?.wdCooldownUntil
  );
  let blockReason: string | null = null;
  if (data.user.isWdFrozen) {
    blockReason = "Penarikan dana akun Anda sedang dibekukan oleh admin.";
  } else if (!isBankLocked) {
    blockReason = "Kunci rekening tujuan di menu Profil sebelum mengajukan WD.";
  } else if (cooldownActive) {
    blockReason = `Masa tunggu keamanan 24 jam setelah pembukaan kunci rekening aktif hingga ${cooldownEndLabel}.`;
  } else if (cycleReqUnmet) {
    blockReason = cycleReqUnmet;
  } else if (grossPreview < minWd) {
    blockReason = `Nominal minimal penarikan adalah ${formatRupiahSafe(minWd)}.`;
  } else if (grossPreview > sourceBalance) {
    blockReason = `Saldo ${formatSourceLabel(wdSource)} tidak mencukupi.`;
  } else if (
    grossPreview % MATRIX_CONSTANTS.WD_STEP !== 0 &&
    grossPreview !== sourceBalance
  ) {
    blockReason = `Nominal WD harus kelipatan ${formatRupiahSafe(MATRIX_CONSTANTS.WD_STEP)} (atau tarik semua saldo).`;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (blockReason || submitting) return;
    setFormError(null);
    setSubmitting(true);
    const res = await onSubmitWd(wdSource, grossPreview);
    setSubmitting(false);
    if (res.ok) {
      setMobileSheetOpen(false);
    } else if (res.error) {
      setFormError(res.error);
    }
  }

  function renderWdForm(idPrefix: string) {
    return (
      <form onSubmit={handleSubmit} className="space-y-4">
        <FormField label="Sumber saldo" htmlFor={`${idPrefix}-wd-source`}>
          <select
            id={`${idPrefix}-wd-source`}
            value={wdSource}
            onChange={(e) =>
              setWdSource(
                e.target.value as
                  | "REFERRAL"
                  | "CYCLE"
                  | "CONSULTANT"
                  | "DEVELOPER"
              )
            }
            className={inputBaseClass}
          >
            <option value="REFERRAL">
              Saldo Referral ({formatRupiahSafe(refBal)})
            </option>
            <option value="CYCLE">
              Saldo Siap WD Siklus ({formatRupiahSafe(cycleWd)})
            </option>
            {isConsultant && (
              <option value="CONSULTANT">
                Saldo Aktivasi Konsultan ({formatRupiahSafe(consultantBal)})
              </option>
            )}
            {isDeveloper && (
              <option value="DEVELOPER">
                Saldo Pengembang ({formatRupiahSafe(developerBal)})
              </option>
            )}
          </select>
        </FormField>

        <div className="space-y-2">
          <FormField label="Nominal penarikan" htmlFor={`${idPrefix}-wd-amount`}>
            <input
              id={`${idPrefix}-wd-amount`}
              type="number"
              inputMode="numeric"
              required
              min={minWd}
              step={1000}
              value={wdAmount}
              onChange={(e) => setWdAmount(e.target.value)}
              className={`${inputBaseClass} font-mono font-bold tabular-nums`}
            />
          </FormField>

          <div className="flex flex-wrap gap-1.5">
            {[
              { label: "Rp100rb", val: 100000 },
              { label: "Rp250rb", val: 250000 },
              { label: "Rp500rb", val: 500000 },
              { label: "Semua Saldo", val: sourceBalance },
            ].map((chip) => {
              const chipDisabled =
                chip.val <= 0 || chip.val > sourceBalance || chip.val < minWd;
              return (
                <button
                  key={chip.label}
                  type="button"
                  disabled={chipDisabled}
                  onClick={() => setWdAmount(String(chip.val))}
                  className="min-h-[36px] px-2.5 py-1 rounded-lg border border-[#E5E7EB] bg-[#FAFAFA] hover:bg-zinc-100 disabled:opacity-40 text-[11px] font-semibold text-zinc-700 transition"
                >
                  {chip.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2 pt-2 border-t border-zinc-100 text-xs">
          <div className="flex items-center justify-between">
            <span className="text-zinc-500">Pengajuan</span>
            <MoneyText
              amount={grossPreview}
              className="font-semibold text-zinc-900"
            />
          </div>
          <div className="flex items-center justify-between">
            <span className="text-zinc-500">
              {isDevSource
                ? "Biaya admin (0% — Saldo Pengembang)"
                : `Biaya admin (${MATRIX_CONSTANTS.WD_FEE_PERCENT}%)`}
            </span>
            <MoneyText
              amount={feePreview}
              className="font-semibold text-zinc-900"
            />
          </div>
          <div className="flex items-center justify-between">
            <span className="text-zinc-500">Biaya bank gateway</span>
            <MoneyText
              amount={wdBankFee}
              className="font-semibold text-zinc-900"
            />
          </div>
          <div className="flex items-center justify-between pt-2 border-t border-zinc-100">
            <span className="font-semibold text-zinc-900">Diterima bersih</span>
            <MoneyText
              amount={netPreview}
              className="text-base font-bold text-[#991B1B]"
            />
          </div>
        </div>

        {/* LOCKED BANK DESTINATION */}
        {data.bankAccount ? (
          <div className="rounded-xl border border-red-200/70 bg-red-50/70 p-3.5 space-y-1">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[#991B1B]">
              <Lock className="w-3.5 h-3.5 shrink-0" />
              <span>
                {isBankLocked ? "Rekening terkunci" : "Rekening belum dikunci"}
              </span>
            </div>
            <div className="text-xs font-semibold text-zinc-900">
              {data.bankAccount.bankName}{" "}
              <span className="font-mono">
                {maskAccountNumber(data.bankAccount.accountNumber)}
              </span>{" "}
              · {data.bankAccount.accountHolderName}
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900 space-y-1">
            <div className="font-semibold">Rekening tujuan belum diatur</div>
            <Link
              href="/dashboard?tab=profile"
              className="inline-block font-bold underline text-[#991B1B]"
            >
              Atur &amp; kunci rekening sekarang
            </Link>
          </div>
        )}

        {formError && <StatusBanner tone="error" description={formError} />}
        {blockReason && (
          <StatusBanner tone="warning" description={blockReason} />
        )}

        <Button
          type="submit"
          fullWidth
          loading={submitting}
          disabled={Boolean(blockReason)}
        >
          Ajukan WD
        </Button>
      </form>
    );
  }

  // Gunakan ledger mutasi sebenarnya dari server (LedgerTransaction)
  const ledgerRows = (data.ledgerEntries || []).map((entry) => ({
    id: entry.id,
    date: new Date(entry.createdAt).toLocaleDateString("id-ID", {
      day: "numeric",
      month: "short",
      year: "numeric",
    }),
    label: entry.description,
    bucketLabel: formatLedgerBucketLabel(entry.bucket),
    amount: entry.amount,
  }));

  return (
    <div className="space-y-5 animate-bottom-up">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-wider text-[#991B1B]">
            TRANSAKSI MEMBER
          </div>
          <h1 className="font-heading text-2xl md:text-3xl font-extrabold text-zinc-900 mt-1">
            Dompet &amp; WD
          </h1>
          <p className="text-sm text-zinc-500 mt-1">
            Saldo terpisah. Periksa sumber dan biaya admin 10% sebelum
            mengajukan penarikan.
          </p>
        </div>

        <div className="md:hidden">
          <Button fullWidth onClick={() => setMobileSheetOpen(true)}>
            Ajukan WD
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
        <div className="min-w-0 md:col-span-8 space-y-5">
          {/* SEPARATE BALANCES (Consultant card hidden for non-consultants) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <DarkCard padding="md" className="space-y-1.5">
              <div className="text-xs font-medium text-[#EF4444]">
                Saldo Siap WD Siklus
              </div>
              <div className="font-mono text-2xl font-extrabold tabular-nums text-white">
                <MoneyText amount={cycleWd} />
              </div>
              <p className="text-xs text-zinc-400">
                Pendapatan siklus yang sudah memenuhi syarat WD.
              </p>
            </DarkCard>

            <Card padding="md" className="space-y-1.5">
              <div className="text-xs font-medium text-zinc-500">
                Saldo Referral
              </div>
              <div className="font-mono text-2xl font-extrabold tabular-nums text-zinc-900">
                <MoneyText amount={refBal} />
              </div>
              <p className="text-xs text-zinc-500">
                Bonus referral langsung, dapat ditarik kapan saja.
              </p>
            </Card>

            <Card
              padding="md"
              className={`space-y-1.5 ${
                !isConsultant && !isDeveloper ? "sm:col-span-2" : ""
              }`}
            >
              <div className="text-xs font-medium text-zinc-500">
                Saldo Terkunci
              </div>
              <div className="font-mono text-2xl font-extrabold tabular-nums text-zinc-900">
                <MoneyText amount={lockedBal} />
              </div>
              <p className="text-xs text-zinc-500">
                Modal tahap berikutnya, tidak dapat ditarik.
              </p>
            </Card>

            {isConsultant && (
              <Card padding="md" className="space-y-1.5">
                <div className="text-xs font-medium text-zinc-500">
                  Saldo Aktivasi Konsultan
                </div>
                <div className="font-mono text-2xl font-extrabold tabular-nums text-zinc-900">
                  <MoneyText amount={consultantBal} />
                </div>
                <p className="text-xs text-zinc-500">
                  Khusus konsultan. Minimum WD{" "}
                  <span className="font-mono">Rp50.000</span>
                </p>
              </Card>
            )}

            {isDeveloper && (
              <Card
                padding="md"
                className="space-y-3 border-[#991B1B]/30 bg-red-50/30 sm:col-span-2"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold text-[#991B1B]">
                      Saldo Pengembang (Siap WD)
                    </div>
                    <div className="font-mono text-2xl font-extrabold tabular-nums text-zinc-900 mt-1">
                      <MoneyText amount={developerBal} />
                    </div>
                  </div>
                  <Badge tone="aktif">Biaya WD 0%</Badge>
                </div>
                <p className="text-xs text-zinc-600">
                  Saldo siap tarik gabungan untuk penarikan dana. Minimum WD{" "}
                  <span className="font-mono">Rp10.000</span>, diterima penuh.
                </p>
                {data.developerBreakdown && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 border-t border-red-200/70">
                    <div className="rounded-xl bg-white border border-red-200/70 p-2.5">
                      <div className="text-[11px] text-zinc-500">
                        Total Historis Kode Unik (Ledger)
                      </div>
                      <div className="font-mono text-sm font-bold text-[#991B1B] mt-0.5 tabular-nums">
                        <MoneyText amount={data.developerBreakdown.uniqueCodeTotal} />
                      </div>
                    </div>
                    <div className="rounded-xl bg-white border border-red-200/70 p-2.5">
                      <div className="text-[11px] text-zinc-500">
                        Total Historis 20% Biaya Admin WD (Ledger)
                      </div>
                      <div className="font-mono text-sm font-bold text-emerald-700 mt-0.5 tabular-nums">
                        <MoneyText amount={data.developerBreakdown.wdFeeShareTotal} />
                      </div>
                    </div>
                    <div className="rounded-xl bg-white border border-red-200/70 p-2.5">
                      <div className="text-[11px] text-zinc-500">
                        Total Historis Biaya Bank (Ledger)
                      </div>
                      <div className="font-mono text-sm font-bold text-zinc-900 mt-0.5 tabular-nums">
                        <MoneyText amount={data.developerBreakdown.bankFeeTotal ?? 0} />
                      </div>
                    </div>
                  </div>
                )}
              </Card>
            )}
          </div>

          {/* RIWAYAT WD */}
            <Card padding="lg" className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-heading text-lg font-bold text-zinc-900">
                  Riwayat WD
                </h2>
                {totalWithdrawnGross > 0 && (
                  <span className="text-[11px] text-zinc-500 font-mono">
                    Total ditarik (gross):{" "}
                    <MoneyText
                      amount={totalWithdrawnGross}
                      className="font-bold text-zinc-800"
                    />
                  </span>
                )}
              </div>

            {data.withdrawals.length === 0 ? (
              <EmptyState
                title="Belum ada pengajuan WD"
                description="Pengajuan yang Anda buat akan muncul di sini."
              />
            ) : (
              <>
                <div className="space-y-2.5 md:hidden">
                  {data.withdrawals.map((w) => {
                    const st = wdStatusBadge(w.status);
                    return (
                      <div
                        key={w.id}
                        className="p-3.5 rounded-xl bg-[#FAFAFA] border border-[#E5E7EB] space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-zinc-800">
                            {formatSourceLabel(w.sourceType)}
                          </span>
                          <MoneyText
                            amount={w.grossAmount}
                            className="text-sm font-bold text-zinc-900"
                          />
                        </div>
                        <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-500">
                          <span>
                            {w.maskedBankLabel ||
                              (data.bankAccount
                                ? `${data.bankAccount.bankName} ${maskAccountNumber(
                                    data.bankAccount.accountNumber
                                  )}`
                                : "Rekening terdaftar")}
                          </span>
                          <span className="font-mono tabular-nums">
                            Admin <MoneyText amount={w.feeAmount} />
                            {(w.bankFee ?? 0) > 0 ? (
                              <> · Bank <MoneyText amount={w.bankFee ?? 0} /></>
                            ) : null}{" "}
                            · Bersih <MoneyText amount={w.netAmount} />
                          </span>
                        </div>
                        <div className="text-[11px] text-zinc-500 tabular-nums">
                          {w.createdAt
                            ? `Diajukan: ${formatDateTimeId(w.createdAt, {
                                dateStyle: "short",
                                timeStyle: "short",
                              })}`
                            : "—"}
                          {(w.gatewayCompletedAt || w.reviewedAt) && (
                            <>
                              {" · "}Selesai:{" "}
                              {formatDateTimeId(
                                w.gatewayCompletedAt || w.reviewedAt,
                                {
                                  dateStyle: "short",
                                  timeStyle: "short",
                                }
                              )}
                            </>
                          )}
                          {w.externalId ? ` · Ref: ${w.externalId.slice(-10)}` : ""}
                        </div>
                        <div className="flex items-center justify-between gap-2 pt-0.5">
                          <Badge tone={st.tone}>
                            {w.gatewayStatus && w.status === "PENDING"
                              ? formatGatewayStatusLabel(w.gatewayStatus, "WITHDRAWAL")
                              : st.label}
                          </Badge>
                          <div className="flex items-center gap-2">
                            {w.transferProofUrl && (
                              <button
                                type="button"
                                onClick={() => setWdProofModalUrl(w.transferProofUrl!)}
                                className="min-h-[36px] px-2.5 py-1 rounded-lg border border-[#E5E7EB] bg-white text-[11px] font-semibold text-[#991B1B] hover:bg-red-50 transition"
                              >
                                Bukti Transfer
                              </button>
                            )}
                            <span className="text-[11px] text-zinc-500 truncate">
                              {w.rejectReason || w.gatewayFailureReason
                                ? w.rejectReason || w.gatewayFailureReason
                                : w.status === "APPROVED"
                                ? "Transfer selesai"
                                : w.gatewayStatus === "PROCESSING"
                                ? "Sedang dikirim via gateway"
                                : "Menunggu verifikasi"}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#E5E7EB] text-zinc-500">
                        <th className="py-2.5 px-3 font-semibold">Tanggal</th>
                        <th className="py-2.5 px-3 font-semibold">Sumber &amp; Tujuan</th>
                        <th className="py-2.5 px-3 font-semibold">Pengajuan</th>
                        <th className="py-2.5 px-3 font-semibold">Admin &amp; Bank</th>
                        <th className="py-2.5 px-3 font-semibold">Bersih</th>
                        <th className="py-2.5 px-3 font-semibold">Status &amp; Bukti</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100">
                      {data.withdrawals.map((w) => {
                        const st = wdStatusBadge(w.status);
                        return (
                          <tr key={w.id} className="hover:bg-zinc-50/70">
                            <td className="py-3 px-3 text-zinc-600 tabular-nums whitespace-nowrap">
                              <div>
                                {formatDateTimeId(w.createdAt, {
                                  dateStyle: "short",
                                  timeStyle: "short",
                                })}
                              </div>
                              {(w.gatewayCompletedAt || w.reviewedAt) && (
                                <div className="text-[11px] text-zinc-400">
                                  Selesai:{" "}
                                  {formatDateTimeId(
                                    w.gatewayCompletedAt || w.reviewedAt,
                                    {
                                      dateStyle: "short",
                                      timeStyle: "short",
                                    }
                                  )}
                                </div>
                              )}
                            </td>
                            <td className="py-3 px-3 text-zinc-800">
                              <div className="font-medium">
                                {formatSourceLabel(w.sourceType)}
                              </div>
                              <div className="text-[11px] text-zinc-500 font-mono">
                                {w.maskedBankLabel ||
                                  (data.bankAccount
                                    ? `${data.bankAccount.bankName} ${maskAccountNumber(
                                        data.bankAccount.accountNumber
                                      )}`
                                    : "—")}
                              </div>
                              {w.externalId && (
                                <div className="text-[11px] text-zinc-500 font-mono">
                                  Ref: {w.externalId}
                                </div>
                              )}
                            </td>
                            <td className="py-3 px-3 text-zinc-700">
                              <MoneyText amount={w.grossAmount} />
                            </td>
                            <td className="py-3 px-3 text-zinc-500 font-mono text-[11px]">
                              <div>Admin <MoneyText amount={w.feeAmount} /></div>
                              <div>Bank <MoneyText amount={w.bankFee ?? 0} /></div>
                            </td>
                            <td className="py-3 px-3 font-bold text-[#991B1B]">
                              <MoneyText amount={w.netAmount} />
                            </td>
                            <td className="py-3 px-3 space-y-1">
                              <Badge tone={st.tone}>
                                {w.gatewayStatus && w.status === "PENDING"
                                  ? formatGatewayStatusLabel(w.gatewayStatus, "WITHDRAWAL")
                                  : st.label}
                              </Badge>
                              {(w.rejectReason || w.gatewayFailureReason) && (
                                <div className="text-[11px] text-[#DC2626]">
                                  {w.rejectReason || w.gatewayFailureReason}
                                </div>
                              )}
                              {w.transferProofUrl && (
                                <div>
                                  <button
                                    type="button"
                                    onClick={() => setWdProofModalUrl(w.transferProofUrl!)}
                                    className="min-h-[32px] px-2.5 py-1 rounded-lg border border-[#E5E7EB] bg-white text-[11px] font-semibold text-[#991B1B] hover:bg-red-50 transition"
                                  >
                                    Lihat Bukti Transfer
                                  </button>
                                </div>
                              )}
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

          {/* LEDGER TRANSAKSI */}
          <Card padding="lg" className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-heading text-lg font-bold text-zinc-900">
                Ledger transaksi
              </h2>
              <Button
                size="sm"
                variant="secondary"
                onClick={downloadPersonalCsv}
              >
                Unduh CSV
              </Button>
            </div>
            {ledgerRows.length === 0 ? (
              <p className="text-xs text-zinc-500">
                Belum ada catatan mutasi saldo.
              </p>
            ) : (
              <div className="divide-y divide-zinc-100">
                {ledgerRows.map((row) => (
                  <div
                    key={row.id}
                    className="py-2.5 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-medium text-zinc-900 truncate">
                        {row.label}
                      </div>
                      <div className="text-[11px] text-zinc-500 tabular-nums">
                        {row.date} · {row.bucketLabel}
                      </div>
                    </div>
                    <MoneyText
                      amount={row.amount}
                      signed
                      className="font-bold text-zinc-900 shrink-0"
                    />
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>

        {/* DESKTOP STICKY SIDE INSPECTOR */}
        <div className="hidden md:block min-w-0 md:col-span-4 md:sticky md:top-20">
          <Card padding="lg" className="space-y-4">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#991B1B]">
                RINCIAN AKSI
              </div>
              <h2 className="font-heading text-xl font-bold text-zinc-900 mt-0.5">
                Ajukan WD
              </h2>
            </div>
            {renderWdForm("desktop")}
          </Card>
        </div>
      </div>

      {/* MOBILE BOTTOM SHEET */}
      <BottomSheet
        open={mobileSheetOpen}
        onClose={() => setMobileSheetOpen(false)}
        closeOnBackdrop={false}
        eyebrow="TINJAU SEBELUM MELANJUTKAN"
        title="Ajukan WD"
      >
        {renderWdForm("mobile")}
      </BottomSheet>

      {/* MODAL BUKTI TRANSFER WD */}
      {wdProofModalUrl && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Bukti transfer WD"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          onClick={() => setWdProofModalUrl(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white p-4 space-y-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-heading font-bold text-sm text-zinc-900">
                Bukti Transfer Penarikan Dana (WD)
              </h3>
              <button
                type="button"
                onClick={() => setWdProofModalUrl(null)}
                className="min-h-[44px] px-3 rounded-xl border border-zinc-200 text-xs font-semibold text-zinc-700 hover:bg-zinc-50"
              >
                Tutup
              </button>
            </div>
            <img
              src={wdProofModalUrl}
              alt="Bukti transfer WD"
              className="w-full max-h-[70vh] object-contain rounded-xl border border-zinc-200 bg-zinc-50"
            />
          </div>
        </div>
      )}
    </div>
  );
}
