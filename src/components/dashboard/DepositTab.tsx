"use client";

import React, { useEffect, useState } from "react";
import { QrCode, RefreshCw, Trash2 } from "lucide-react";
import { Card, DarkCard } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { MoneyText } from "@/components/ui/MoneyText";
import { CopyButton } from "@/components/ui/CopyButton";
import { StatusBanner } from "@/components/ui/StatusBanner";
import { BottomSheet } from "@/components/BottomSheet";
import { DepositInvoice } from "@/lib/deposit-invoice";
import {
  formatDateTimeId,
  formatDepositStatusLabel,
  formatGatewayStatusLabel,
  formatPaymentMethodLabel,
  formatRupiahSafe,
} from "@/lib/ui-labels";
import { DashboardData } from "./types";

interface CompanyPaymentInfo {
  bankName: string;
  accountNumber: string;
  accountHolder: string;
  qrisMerchant: string;
  qrisImageUrl: string | null;
}

interface DepositGatewayConfig {
  qrisEnabled: boolean;
  vaEnabled: boolean;
  vaBanks: string[];
  isMockMode: boolean;
  depositBankFee: number;
  wdBankFee: number;
}

interface DepositTabProps {
  data: DashboardData;
  invoice: (DepositInvoice & { bankFee?: number }) | null;
  invoiceError?: string | null;
  gatewayConfig?: DepositGatewayConfig | null;
  companyPayment: CompanyPaymentInfo | null;
  onSubmitDeposit: (
    proofFile: File,
    method: "TRANSFER_MANUAL" | "QRIS"
  ) => Promise<boolean>;
  onCreateGatewayDeposit?: (
    method: "QRIS_AUTO" | "VA_AUTO",
    bankCode?: string
  ) => Promise<boolean>;
  onCheckGatewayStatus?: (depositId: string) => Promise<void>;
  onRefreshStatus: () => Promise<void>;
  onOpenChat: () => void;
}

const MAX_PROOF_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME = ["image/png", "image/jpeg", "image/webp"];

export function DepositTab({
  data,
  invoice,
  invoiceError,
  gatewayConfig,
  companyPayment,
  onSubmitDeposit,
  onCreateGatewayDeposit,
  onCheckGatewayStatus,
  onRefreshStatus,
  onOpenChat,
}: DepositTabProps) {
  const [depositMethod, setDepositMethod] = useState<
    "TRANSFER_MANUAL" | "QRIS_AUTO" | "VA_AUTO"
  >("TRANSFER_MANUAL");
  const [selectedVaBank, setSelectedVaBank] = useState<string>("BCA");
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState("");
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [mobileUploadOpen, setMobileUploadOpen] = useState(false);
  const [historyItems, setHistoryItems] = useState<DashboardData["deposits"]>(
    data.deposits
  );
  const [proofModalUrl, setProofModalUrl] = useState<string | null>(null);

  useEffect(() => {
    setHistoryItems(data.deposits);
  }, [data.deposits]);

  useEffect(() => {
    let active = true;
    fetch("/api/deposits", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (active && d && Array.isArray(d.deposits)) {
          setHistoryItems(d.deposits);
        }
      })
      .catch(() => null);
    return () => {
      active = false;
    };
  }, [data.deposits.length]);

  const uniqueCode = invoice?.uniqueCode ?? 0;
  const bankFee = invoice?.bankFee ?? gatewayConfig?.depositBankFee ?? 5000;
  const totalTransfer = invoice?.totalAmount ?? 0;
  const latestDeposit = data.deposits[0] || null;
  const cycleStatus = data.activeCycle?.status || "REGISTERED_UNPAID";
  const isCycleActive =
    (data.activeCycle?.currentStage ?? 0) >= 1 &&
    cycleStatus !== "RESET_AWAITING_DEPOSIT";
  const isPending = latestDeposit?.status === "PENDING";
  const isPendingGateway =
    isPending &&
    (latestDeposit?.paymentMethod === "QRIS_AUTO" ||
      latestDeposit?.paymentMethod === "VA_AUTO");
  const needsDeposit = !isCycleActive && !isPending;
  const vaBanks = gatewayConfig?.vaBanks?.length
    ? gatewayConfig.vaBanks
    : ["BCA", "BNI", "BRI", "MANDIRI", "PERMATA"];

  useEffect(() => {
    if (!proofFile) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(proofFile);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [proofFile]);

  function handleSelectFile(file: File | null) {
    setFileError("");
    if (!file) {
      setProofFile(null);
      return;
    }
    if (!ALLOWED_MIME.includes(file.type)) {
      setFileError("Format gambar wajib JPG, PNG, atau WebP.");
      return;
    }
    if (file.size > MAX_PROOF_BYTES) {
      setFileError("Ukuran gambar bukti transfer maksimal 5 MB.");
      return;
    }
    setProofFile(file);
  }

  async function handleRefresh() {
    setRefreshing(true);
    try {
      if (isPendingGateway && latestDeposit && onCheckGatewayStatus) {
        await onCheckGatewayStatus(latestDeposit.id);
      } else {
        await onRefreshStatus();
      }
    } finally {
      setRefreshing(false);
    }
  }

  async function handleGenerateGateway() {
    if (!onCreateGatewayDeposit || submitting) return;
    setSubmitting(true);
    try {
      if (depositMethod === "QRIS_AUTO") {
        await onCreateGatewayDeposit("QRIS_AUTO");
      } else if (depositMethod === "VA_AUTO") {
        await onCreateGatewayDeposit("VA_AUTO", selectedVaBank);
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!proofFile) return;
    setSubmitting(true);
    const ok = await onSubmitDeposit(proofFile, "TRANSFER_MANUAL");
    setSubmitting(false);
    if (ok) {
      setProofFile(null);
      setMobileUploadOpen(false);
    }
  }

  const uploadFormContent = (
    <form onSubmit={handleSubmit} className="space-y-4">
      <p className="text-xs text-zinc-500">
        Kirim bukti transfer sesuai nominal tagihan (JPG/PNG/WebP, maks. 5 MB).
        Gambar otomatis dikompresi ke format WebP.
      </p>

      {fileError && <StatusBanner tone="error" description={fileError} />}

      {previewUrl ? (
        <div className="rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#991B1B]">
              PRATINJAU BUKTI
            </span>
            <button
              type="button"
              onClick={() => setProofFile(null)}
              className="inline-flex items-center gap-1 min-h-[44px] px-2.5 rounded-lg text-xs font-semibold text-[#DC2626] hover:bg-red-50 transition"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Hapus
            </button>
          </div>
          <img
            src={previewUrl}
            alt="Pratinjau bukti transfer"
            className="w-full max-h-52 object-contain rounded-lg border border-zinc-200 bg-white"
          />
          <div className="text-[11px] text-zinc-500 truncate">
            {proofFile?.name} ·{" "}
            {proofFile ? `${Math.round(proofFile.size / 1024)} KB` : ""}
          </div>
        </div>
      ) : (
        <label className="flex flex-col items-center justify-center rounded-xl border border-dashed border-zinc-300 bg-[#FAFAFA] p-6 text-center cursor-pointer hover:border-[#DC2626] transition min-h-[110px]">
          <span className="text-xs font-semibold text-zinc-700">
            Pilih gambar bukti transfer
          </span>
          <span className="text-[11px] text-zinc-400 mt-1">
            JPG, PNG, atau WebP (maks. 5 MB)
          </span>
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={(e) => handleSelectFile(e.target.files?.[0] || null)}
          />
        </label>
      )}

      {previewUrl && (
        <label className="block">
          <span className="inline-flex items-center justify-center w-full min-h-[44px] px-4 py-2.5 rounded-xl border border-[#E5E7EB] bg-white hover:bg-zinc-50 text-sm font-semibold text-zinc-900 cursor-pointer transition">
            Ganti lampiran
          </span>
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={(e) => handleSelectFile(e.target.files?.[0] || null)}
          />
        </label>
      )}

      <Button
        type="submit"
        fullWidth
        loading={submitting}
        disabled={!proofFile || !invoice || !companyPayment}
      >
        Kirim Bukti
      </Button>
    </form>
  );

  return (
    <div className="space-y-5 animate-bottom-up">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-wider text-[#991B1B]">
            AKTIVASI TAHAP 1
          </div>
          <h1 className="font-heading text-2xl md:text-3xl font-extrabold text-zinc-900 mt-1">
            Deposit
          </h1>
          <p className="text-sm text-zinc-500 mt-1">
            {isPending
              ? "Bukti deposit Anda sedang diperiksa oleh Admin Member."
              : isCycleActive
              ? "Siklus Anda saat ini sudah aktif di antrean FIFO."
              : "Transfer sesuai tagihan, lalu kirim bukti agar admin bisa memverifikasi."}
          </p>
        </div>

        <div className="flex gap-2">
          <Button
            variant="secondary"
            size="sm"
            loading={refreshing}
            onClick={handleRefresh}
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh Status
          </Button>
          {needsDeposit && (
            <div className="md:hidden">
              <Button size="sm" onClick={() => setMobileUploadOpen(true)}>
                Unggah Bukti
              </Button>
            </div>
          )}
        </div>
      </div>

      {/* STATUS VERIFIKASI UTAMA */}
      <Card padding="lg" className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-heading text-lg font-bold text-zinc-900">
            Status verifikasi
          </h2>
          {latestDeposit && (
            <Badge
              tone={
                latestDeposit.status === "APPROVED"
                  ? "aktif"
                  : latestDeposit.status === "REJECTED"
                  ? "ditolak"
                  : "menunggu"
              }
            >
              {latestDeposit.status === "APPROVED"
                ? "Disetujui"
                : latestDeposit.status === "REJECTED"
                ? "Ditolak"
                : "Menunggu Verifikasi"}
            </Badge>
          )}
        </div>

        {!latestDeposit ? (
          <p className="text-xs text-zinc-500">
            Belum ada bukti transfer yang dikirim. Unggah bukti setelah
            melakukan transfer.
          </p>
        ) : (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500 tabular-nums">
              <span>
                {formatDateTimeId(latestDeposit.createdAt)}
              </span>
              <span>·</span>
              <span>Siklus #{latestDeposit.cycleNumber ?? 1}</span>
              <span>·</span>
              <span>
                {formatPaymentMethodLabel(latestDeposit.paymentMethod)}
              </span>
              {latestDeposit.gatewayStatus && (
                <>
                  <span>·</span>
                  <span className="font-medium text-zinc-700">
                    {formatGatewayStatusLabel(latestDeposit.gatewayStatus, "DEPOSIT")}
                  </span>
                </>
              )}
              {latestDeposit.uniqueCode ? (
                <>
                  <span>·</span>
                  <span className="font-mono">
                    Kode unik {latestDeposit.uniqueCode}
                  </span>
                </>
              ) : null}
            </div>
            {isPendingGateway && latestDeposit.gatewayPayCode && (
              <div className="p-4 rounded-xl bg-zinc-900 text-white space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-bold uppercase tracking-wider text-red-300">
                    {latestDeposit.paymentMethod === "QRIS_AUTO"
                      ? "Tagihan QRIS Otomatis"
                      : `Virtual Account ${latestDeposit.gatewayBankCode || ""}`}
                  </div>
                  {latestDeposit.gatewayExpiresAt && (
                    <div className="text-[11px] text-zinc-300 font-mono">
                      Berlaku s.d.{" "}
                      {formatDateTimeId(latestDeposit.gatewayExpiresAt, {
                        day: "numeric",
                        month: "short",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </div>
                  )}
                </div>

                {latestDeposit.paymentMethod === "QRIS_AUTO" ? (
                  <div className="space-y-2">
                    <div className="flex items-center gap-2 text-xs text-zinc-300">
                      <QrCode className="w-4 h-4 text-red-300 shrink-0" />
                      <span>
                        Selesaikan pembayaran QRIS tepat sejumlah{" "}
                        <MoneyText
                          amount={latestDeposit.totalAmount}
                          className="font-bold text-white"
                        />
                      </span>
                    </div>
                    <div className="p-2.5 rounded-lg bg-zinc-800 font-mono text-[11px] break-all text-zinc-200">
                      {latestDeposit.gatewayPayCode}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <CopyButton
                        value={latestDeposit.gatewayPayCode}
                        label="Salin Kode QRIS"
                        variant="light"
                      />
                      <CopyButton
                        value={String(latestDeposit.totalAmount)}
                        label="Salin Nominal"
                        variant="light"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="text-xs text-zinc-300">
                      Nomor Virtual Account ({latestDeposit.gatewayBankCode})
                    </div>
                    <div className="font-mono text-2xl font-extrabold tracking-wider text-white tabular-nums">
                      {latestDeposit.gatewayPayCode}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <CopyButton
                        value={latestDeposit.gatewayPayCode}
                        label="Salin Nomor VA"
                        variant="light"
                      />
                      <CopyButton
                        value={String(latestDeposit.totalAmount)}
                        label="Salin Nominal"
                        variant="light"
                      />
                    </div>
                  </div>
                )}

                <Button
                  size="sm"
                  variant="secondary"
                  loading={refreshing}
                  onClick={handleRefresh}
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Cek Status Pembayaran
                </Button>
              </div>
            )}
            <div className="text-xs text-zinc-700 leading-relaxed">
              {latestDeposit.status === "APPROVED"
                ? `Deposit sebesar ${formatRupiahSafe(
                    latestDeposit.totalAmount
                  )} telah disetujui. Akun aktif dan masuk FIFO sesuai waktu konfirmasi.`
                : latestDeposit.status === "REJECTED"
                ? `Alasan penolakan: ${
                    latestDeposit.rejectReason ||
                    "Nominal atau bukti transfer tidak sesuai."
                  } Silakan transfer sesuai tagihan baru dan unggah ulang bukti.`
                : "Bukti diterima, sedang menunggu pemeriksaan Admin Member."}
            </div>

            {data.deposits.length > 1 && (
              <div className="pt-3 mt-2 border-t border-zinc-100 space-y-2">
                <div className="text-[11px] font-semibold text-zinc-500">
                  Riwayat sebelumnya
                </div>
                {data.deposits.slice(1, 5).map((dep) => (
                  <div
                    key={dep.id}
                    className="flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <MoneyText
                          amount={dep.totalAmount}
                          className="font-semibold text-zinc-900"
                        />
                        <span className="text-[11px] text-zinc-400">
                          · Siklus #{dep.cycleNumber ?? 1} ·{" "}
                          {dep.paymentMethod === "QRIS" ? "QRIS" : "Bank"}
                        </span>
                      </div>
                      <div className="text-[11px] text-zinc-400 tabular-nums">
                        {new Date(dep.createdAt).toLocaleDateString("id-ID", {
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                        })}
                        {dep.uniqueCode ? ` · Kode ${dep.uniqueCode}` : ""}
                      </div>
                      {dep.rejectReason && (
                        <div className="text-[11px] text-[#DC2626] truncate">
                          {dep.rejectReason}
                        </div>
                      )}
                    </div>
                    <Badge
                      tone={
                        dep.status === "APPROVED"
                          ? "aktif"
                          : dep.status === "REJECTED"
                          ? "ditolak"
                          : "menunggu"
                      }
                    >
                      {dep.status === "APPROVED"
                        ? "Disetujui"
                        : dep.status === "REJECTED"
                        ? "Ditolak"
                        : "Menunggu"}
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </Card>

      {/* TAMPILKAN TAGIHAN & FORM UPLOAD HANYA BILA PERLU DEPOSIT */}
      {needsDeposit && (
        <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
          <div className="min-w-0 md:col-span-7 space-y-4">
            {invoiceError || !invoice ? (
              <StatusBanner
                tone="error"
                title="Tagihan deposit belum tersedia"
                description={
                  invoiceError ||
                  "Memuat tagihan kode unik resmi dari server..."
                }
              />
            ) : (
              <DarkCard padding="lg" className="space-y-4">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#EF4444]">
                  TAGIHAN / SIKLUS #{invoice.cycleNumber}
                </div>
                <div>
                  <div className="text-xs text-zinc-300">Total transfer</div>
                  <div className="mt-1 font-mono text-4xl font-extrabold tabular-nums text-white">
                    <MoneyText amount={totalTransfer} />
                  </div>
                </div>

                <div>
                  <CopyButton
                    value={String(totalTransfer)}
                    label="Salin nominal"
                    variant="light"
                  />
                </div>

                <div className="pt-3 border-t border-zinc-800 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-zinc-400">Pendaftaran</span>
                    <MoneyText
                      amount={invoice.baseAmount}
                      className="font-semibold text-white"
                    />
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-zinc-400">Aktivasi</span>
                    <MoneyText
                      amount={invoice.activationFee}
                      className="font-semibold text-white"
                    />
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-zinc-400">Biaya bank</span>
                    <MoneyText
                      amount={bankFee}
                      className="font-semibold text-white"
                    />
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-zinc-400">Kode unik</span>
                    <span className="font-mono font-semibold text-white tabular-nums">
                      {uniqueCode}
                    </span>
                  </div>
                </div>

                <p className="text-[11px] text-zinc-400">
                  Transfer persis sesuai total termasuk kode unik 3 digit agar
                  verifikasi cocok.
                </p>
              </DarkCard>
            )}

            <Card padding="lg" className="space-y-4">
              <div
                role="tablist"
                aria-label="Metode pembayaran deposit"
                className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-zinc-100"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={depositMethod === "TRANSFER_MANUAL"}
                  onClick={() => setDepositMethod("TRANSFER_MANUAL")}
                  className={`min-h-[44px] px-2 rounded-lg text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DC2626]/50 ${
                    depositMethod === "TRANSFER_MANUAL"
                      ? "bg-white text-[#991B1B] shadow-sm"
                      : "text-zinc-600"
                  }`}
                >
                  Transfer Manual
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={depositMethod === "QRIS_AUTO"}
                  onClick={() => setDepositMethod("QRIS_AUTO")}
                  className={`min-h-[44px] px-2 rounded-lg text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DC2626]/50 ${
                    depositMethod === "QRIS_AUTO"
                      ? "bg-white text-[#991B1B] shadow-sm"
                      : "text-zinc-600"
                  }`}
                >
                  QRIS Otomatis
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={depositMethod === "VA_AUTO"}
                  onClick={() => setDepositMethod("VA_AUTO")}
                  className={`min-h-[44px] px-2 rounded-lg text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DC2626]/50 ${
                    depositMethod === "VA_AUTO"
                      ? "bg-white text-[#991B1B] shadow-sm"
                      : "text-zinc-600"
                  }`}
                >
                  VA Otomatis
                </button>
              </div>

              {depositMethod === "TRANSFER_MANUAL" && (
                !companyPayment ? (
                  <StatusBanner
                    tone="warning"
                    title="Tujuan transfer perusahaan belum dikonfigurasi"
                    description="Admin belum menetapkan rekening bank resmi perusahaan. Silakan gunakan metode otomatis atau hubungi Admin."
                  />
                ) : (
                  <div className="space-y-3">
                    <h2 className="font-heading text-lg font-bold text-zinc-900">
                      Rekening tujuan perusahaan
                    </h2>
                    <div className="text-xs font-semibold text-zinc-700">
                      {companyPayment.bankName} · {companyPayment.accountHolder}
                    </div>
                    <div className="font-mono text-2xl font-bold tracking-wider text-zinc-900 tabular-nums">
                      {companyPayment.accountNumber}
                    </div>
                    <p className="text-xs text-zinc-500">
                      Transfer sesuai total tagihan, lalu unggah bukti transfer agar Admin memverifikasi.
                    </p>
                    <CopyButton
                      value={companyPayment.accountNumber}
                      label="Salin rekening"
                    />
                  </div>
                )
              )}

              {depositMethod === "QRIS_AUTO" && (
                gatewayConfig?.qrisEnabled ? (
                  <div className="space-y-3">
                    <h2 className="font-heading text-lg font-bold text-zinc-900">
                      QRIS Otomatis {gatewayConfig.isMockMode ? "(Mode Simulasi Lokal)" : ""}
                    </h2>
                    <p className="text-xs text-zinc-600 leading-relaxed">
                      Tagihan QRIS dinamis dibuat dengan nominal persis termasuk biaya bank{" "}
                      <MoneyText amount={bankFee} className="font-semibold" /> dan kode unik. Setelah dibayar, akun aktif otomatis tanpa menunggu admin.
                    </p>
                    <Button
                      fullWidth
                      loading={submitting}
                      onClick={handleGenerateGateway}
                      disabled={!invoice}
                    >
                      Buat Tagihan QRIS Otomatis
                    </Button>
                  </div>
                ) : (
                  <StatusBanner
                    tone="info"
                    title="QRIS otomatis belum aktif"
                    description="Payment gateway QRIS belum dikonfigurasi di server. Silakan pilih Transfer Manual."
                  />
                )
              )}

              {depositMethod === "VA_AUTO" && (
                gatewayConfig?.vaEnabled ? (
                  <div className="space-y-3">
                    <h2 className="font-heading text-lg font-bold text-zinc-900">
                      Virtual Account Otomatis {gatewayConfig.isMockMode ? "(Mode Simulasi Lokal)" : ""}
                    </h2>
                    <p className="text-xs text-zinc-600 leading-relaxed">
                      Pilih bank Virtual Account untuk mendapatkan nomor VA khusus dengan nominal persis. Akun aktif otomatis begitu transfer diterima.
                    </p>
                    <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                      {vaBanks.map((bank) => (
                        <button
                          key={bank}
                          type="button"
                          onClick={() => setSelectedVaBank(bank)}
                          className={`min-h-[44px] px-2 rounded-xl border text-xs font-bold transition ${
                            selectedVaBank === bank
                              ? "border-[#DC2626] bg-red-50 text-[#991B1B]"
                              : "border-[#E5E7EB] bg-white text-zinc-700 hover:bg-zinc-50"
                          }`}
                        >
                          {bank}
                        </button>
                      ))}
                    </div>
                    <Button
                      fullWidth
                      loading={submitting}
                      onClick={handleGenerateGateway}
                      disabled={!invoice}
                    >
                      Buat Nomor VA {selectedVaBank}
                    </Button>
                  </div>
                ) : (
                  <StatusBanner
                    tone="info"
                    title="Virtual Account otomatis belum aktif"
                    description="Payment gateway Virtual Account belum dikonfigurasi di server. Silakan pilih Transfer Manual."
                  />
                )
              )}
            </Card>
          </div>

          <div className="hidden md:block md:col-span-5 space-y-4">
            <Card padding="lg" className="space-y-4">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#991B1B]">
                  RINCIAN AKSI
                </div>
                <h2 className="font-heading text-xl font-bold text-zinc-900 mt-0.5">
                  {depositMethod === "TRANSFER_MANUAL"
                    ? "Unggah bukti transfer"
                    : "Aktivasi otomatis"}
                </h2>
              </div>
              {depositMethod === "TRANSFER_MANUAL" ? (
                uploadFormContent
              ) : (
                <p className="text-xs text-zinc-600 leading-relaxed">
                  Untuk pembayaran{" "}
                  <span className="font-semibold text-zinc-900">
                    {depositMethod === "QRIS_AUTO"
                      ? "QRIS Otomatis"
                      : "Virtual Account Otomatis"}
                  </span>
                  , Anda tidak perlu mengunggah bukti transfer. Klik tombol buat tagihan di sebelah kiri lalu bayar sesuai nominal persis.
                </p>
              )}
            </Card>

            <Card padding="lg" className="space-y-3">
              <h3 className="font-heading text-base font-bold text-zinc-900">
                Butuh bantuan?
              </h3>
              <p className="text-xs text-zinc-500 leading-relaxed">
                Hubungi Admin Member bila transfer sudah dilakukan tetapi status
                belum berubah.
              </p>
              <Button variant="soft" fullWidth onClick={onOpenChat}>
                Hubungi admin
              </Button>
            </Card>
          </div>
        </div>
      )}

      {/* RIWAYAT DEPOSIT LINTAS SIKLUS */}
      <Card padding="lg" className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-heading text-lg font-bold text-zinc-900">
              Riwayat Deposit
            </h2>
            <p className="text-xs text-zinc-500">
              Menampilkan seluruh pengajuan deposit Anda lintas siklus (terbaru di atas).
            </p>
          </div>
          <span className="text-xs text-zinc-500 tabular-nums">
            {historyItems.length} transaksi
          </span>
        </div>

        {historyItems.length === 0 ? (
          <p className="text-xs text-zinc-500">
            Belum ada riwayat deposit tercatat.
          </p>
        ) : (
          <>
            <div className="space-y-2.5 md:hidden">
              {historyItems.map((dep) => {
                const badgeTone =
                  dep.status === "APPROVED"
                    ? "aktif"
                    : dep.status === "REJECTED"
                    ? "ditolak"
                    : "menunggu";
                return (
                  <div
                    key={dep.id}
                    className="p-3.5 rounded-xl bg-[#FAFAFA] border border-[#E5E7EB] space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-zinc-900">
                        Siklus {dep.cycleNumber ?? 1} ·{" "}
                        {formatPaymentMethodLabel(dep.paymentMethod)}
                      </span>
                      <MoneyText
                        amount={dep.totalAmount}
                        className="text-sm font-extrabold text-zinc-900"
                      />
                    </div>
                    <div className="text-[11px] text-zinc-500 tabular-nums">
                      {formatDateTimeId(dep.createdAt, {
                        dateStyle: "medium",
                        timeStyle: "short",
                      })}
                      {dep.externalId ? ` · Ref: ${dep.externalId.slice(-10)}` : ""}
                    </div>
                    <div className="text-[11px] text-zinc-600 font-mono tabular-nums">
                      Pokok {formatRupiahSafe(dep.baseAmount ?? 500000)} + Aktivasi{" "}
                      {formatRupiahSafe(dep.activationFee ?? 50000)} + Bank{" "}
                      {formatRupiahSafe(dep.bankFee ?? 0)} + Unik {dep.uniqueCode ?? 0}
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <Badge tone={badgeTone}>
                        {formatDepositStatusLabel(dep.status)}
                      </Badge>
                      {dep.proofViewUrl && (
                        <button
                          type="button"
                          onClick={() => setProofModalUrl(dep.proofViewUrl!)}
                          className="min-h-[36px] px-3 py-1 rounded-lg border border-[#E5E7EB] bg-white text-xs font-semibold text-[#991B1B] hover:bg-red-50 transition"
                        >
                          Lihat Bukti
                        </button>
                      )}
                    </div>
                    {dep.rejectReason && (
                      <div className="text-[11px] text-[#DC2626]">
                        Alasan tolak: {dep.rejectReason}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E5E7EB] text-zinc-500">
                    <th className="py-2.5 px-3 font-semibold">Tanggal</th>
                    <th className="py-2.5 px-3 font-semibold">Siklus &amp; Metode</th>
                    <th className="py-2.5 px-3 font-semibold">Rincian Komponen</th>
                    <th className="py-2.5 px-3 font-semibold">Total</th>
                    <th className="py-2.5 px-3 font-semibold">Status</th>
                    <th className="py-2.5 px-3 font-semibold">Bukti</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {historyItems.map((dep) => {
                    const badgeTone =
                      dep.status === "APPROVED"
                        ? "aktif"
                        : dep.status === "REJECTED"
                        ? "ditolak"
                        : "menunggu";
                    return (
                      <tr key={dep.id} className="hover:bg-zinc-50/70">
                        <td className="py-3 px-3 text-zinc-600 tabular-nums whitespace-nowrap">
                          {formatDateTimeId(dep.createdAt, {
                            dateStyle: "short",
                            timeStyle: "short",
                          })}
                        </td>
                        <td className="py-3 px-3 text-zinc-800">
                          <div className="font-semibold">
                            Siklus {dep.cycleNumber ?? 1} ·{" "}
                            {formatPaymentMethodLabel(dep.paymentMethod)}
                          </div>
                          {dep.externalId && (
                            <div className="text-[11px] font-mono text-zinc-500">
                              Ref: {dep.externalId}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-3 text-zinc-600 font-mono text-[11px]">
                          Pokok {formatRupiahSafe(dep.baseAmount ?? 500000)} +
                          Akt {formatRupiahSafe(dep.activationFee ?? 50000)} +
                          Bank {formatRupiahSafe(dep.bankFee ?? 0)} + Unik{" "}
                          {dep.uniqueCode ?? 0}
                        </td>
                        <td className="py-3 px-3 font-bold text-zinc-900">
                          <MoneyText amount={dep.totalAmount} />
                        </td>
                        <td className="py-3 px-3 space-y-0.5">
                          <Badge tone={badgeTone}>
                            {formatDepositStatusLabel(dep.status)}
                          </Badge>
                          {dep.rejectReason && (
                            <div className="text-[11px] text-[#DC2626]">
                              {dep.rejectReason}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-3">
                          {dep.proofViewUrl ? (
                            <button
                              type="button"
                              onClick={() => setProofModalUrl(dep.proofViewUrl!)}
                              className="min-h-[36px] px-3 py-1 rounded-lg border border-[#E5E7EB] bg-white text-xs font-semibold text-[#991B1B] hover:bg-red-50 transition"
                            >
                              Lihat Bukti
                            </button>
                          ) : (
                            <span className="text-zinc-400">—</span>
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

      {/* BANTUAN ADMIN */}
      <Card padding="lg" className={`${needsDeposit ? "md:hidden" : ""} space-y-3`}>
        <h3 className="font-heading text-base font-bold text-zinc-900">
          Butuh bantuan?
        </h3>
        <p className="text-xs text-zinc-500 leading-relaxed">
          Hubungi Admin Member bila transfer sudah dilakukan tetapi status belum
          berubah.
        </p>
        <Button variant="soft" fullWidth onClick={onOpenChat}>
          Hubungi admin
        </Button>
      </Card>

      {/* MOBILE BOTTOM SHEET: UPLOAD */}
      <BottomSheet
        open={mobileUploadOpen}
        onClose={() => setMobileUploadOpen(false)}
        closeOnBackdrop={false}
        eyebrow="TINJAU SEBELUM MELANJUTKAN"
        title="Unggah bukti transfer"
      >
        {uploadFormContent}
      </BottomSheet>

      {/* MODAL BUKTI DEPOSIT */}
      {proofModalUrl && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Bukti transfer deposit"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          onClick={() => setProofModalUrl(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white p-4 space-y-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-heading font-bold text-sm text-zinc-900">
                Bukti Transfer Deposit
              </h3>
              <button
                type="button"
                onClick={() => setProofModalUrl(null)}
                className="min-h-[44px] px-3 rounded-xl border border-zinc-200 text-xs font-semibold text-zinc-700 hover:bg-zinc-50"
              >
                Tutup
              </button>
            </div>
            <img
              src={proofModalUrl}
              alt="Bukti transfer deposit"
              className="w-full max-h-[70vh] object-contain rounded-xl border border-zinc-200 bg-zinc-50"
            />
          </div>
        </div>
      )}
    </div>
  );
}
