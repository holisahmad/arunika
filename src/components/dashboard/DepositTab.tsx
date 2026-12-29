"use client";

import React, { useEffect, useState } from "react";
import { RefreshCw, Trash2 } from "lucide-react";
import { Card, DarkCard } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { MoneyText } from "@/components/ui/MoneyText";
import { CopyButton } from "@/components/ui/CopyButton";
import { StatusBanner } from "@/components/ui/StatusBanner";
import { BottomSheet } from "@/components/BottomSheet";
import { DepositInvoice } from "@/lib/deposit-invoice";
import { DashboardData } from "./types";

interface CompanyPaymentInfo {
  bankName: string;
  accountNumber: string;
  accountHolder: string;
  qrisMerchant: string;
  qrisImageUrl: string | null;
}

interface DepositTabProps {
  data: DashboardData;
  invoice: DepositInvoice | null;
  invoiceError?: string | null;
  companyPayment: CompanyPaymentInfo | null;
  onSubmitDeposit: (
    proofFile: File,
    method: "TRANSFER_MANUAL" | "QRIS"
  ) => Promise<boolean>;
  onRefreshStatus: () => Promise<void>;
  onOpenChat: () => void;
}

const MAX_PROOF_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME = ["image/png", "image/jpeg", "image/webp"];

export function DepositTab({
  data,
  invoice,
  invoiceError,
  companyPayment,
  onSubmitDeposit,
  onRefreshStatus,
  onOpenChat,
}: DepositTabProps) {
  const [depositMethod, setDepositMethod] = useState<"TRANSFER_MANUAL" | "QRIS">(
    "TRANSFER_MANUAL"
  );
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState("");
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [mobileUploadOpen, setMobileUploadOpen] = useState(false);

  const uniqueCode = invoice?.uniqueCode ?? 0;
  const totalTransfer = invoice?.totalAmount ?? 0;
  const latestDeposit = data.deposits[0] || null;
  const cycleStatus = data.activeCycle?.status || "REGISTERED_UNPAID";
  const isCycleActive =
    (data.activeCycle?.currentStage ?? 0) >= 1 &&
    cycleStatus !== "RESET_AWAITING_DEPOSIT";
  const isPending = latestDeposit?.status === "PENDING";
  const needsDeposit = !isCycleActive && !isPending;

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
    await onRefreshStatus();
    setRefreshing(false);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!proofFile) return;
    setSubmitting(true);
    const ok = await onSubmitDeposit(proofFile, depositMethod);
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
                {new Date(latestDeposit.createdAt).toLocaleString("id-ID", {
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </span>
              <span>·</span>
              <span>Siklus #{latestDeposit.cycleNumber ?? 1}</span>
              <span>·</span>
              <span>
                {latestDeposit.paymentMethod === "QRIS"
                  ? "QRIS"
                  : "Transfer Bank"}
              </span>
              {latestDeposit.uniqueCode ? (
                <>
                  <span>·</span>
                  <span className="font-mono">
                    Kode unik {latestDeposit.uniqueCode}
                  </span>
                </>
              ) : null}
            </div>
            <div className="text-xs text-zinc-700 leading-relaxed">
              {latestDeposit.status === "APPROVED"
                ? `Deposit sebesar Rp${latestDeposit.totalAmount.toLocaleString(
                    "id-ID"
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
              {!companyPayment ? (
                <StatusBanner
                  tone="warning"
                  title="Tujuan transfer perusahaan belum dikonfigurasi"
                  description="Admin belum menetapkan rekening bank / QRIS resmi perusahaan. Silakan hubungi Admin sebelum melakukan transfer."
                />
              ) : (
                <>
                  <div
                    role="tablist"
                    aria-label="Metode pembayaran deposit"
                    className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-zinc-100"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={depositMethod === "TRANSFER_MANUAL"}
                      onClick={() => setDepositMethod("TRANSFER_MANUAL")}
                      className={`min-h-[44px] rounded-lg text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DC2626]/50 ${
                        depositMethod === "TRANSFER_MANUAL"
                          ? "bg-white text-[#991B1B] shadow-sm"
                          : "text-zinc-600"
                      }`}
                    >
                      Transfer Bank
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={depositMethod === "QRIS"}
                      onClick={() => setDepositMethod("QRIS")}
                      className={`min-h-[44px] rounded-lg text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DC2626]/50 ${
                        depositMethod === "QRIS"
                          ? "bg-white text-[#991B1B] shadow-sm"
                          : "text-zinc-600"
                      }`}
                    >
                      QRIS
                    </button>
                  </div>

                  {depositMethod === "TRANSFER_MANUAL" ? (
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
                        Gunakan rekening perusahaan resmi yang tertera di atas.
                      </p>
                      <CopyButton
                        value={companyPayment.accountNumber}
                        label="Salin rekening"
                      />
                    </div>
                  ) : companyPayment.qrisImageUrl ? (
                    <div className="flex flex-col items-center space-y-2 py-2 text-center">
                      <div className="text-xs font-bold text-zinc-800">
                        QRIS Statis · {companyPayment.qrisMerchant}
                      </div>
                      <img
                        src={companyPayment.qrisImageUrl}
                        alt="QRIS Perusahaan"
                        className="w-48 h-48 object-contain rounded-xl border border-[#E5E7EB]"
                      />
                      <p className="text-xs text-zinc-600 max-w-xs">
                        Scan QRIS lalu masukkan nominal secara manual tepat{" "}
                        <MoneyText
                          amount={totalTransfer}
                          className="font-bold text-[#991B1B]"
                        />
                        .
                      </p>
                    </div>
                  ) : (
                    <StatusBanner
                      tone="info"
                      title="QRIS resmi belum tersedia"
                      description="Admin belum mengunggah gambar QRIS resmi perusahaan. Silakan pilih tab Transfer Bank di sebelah kiri."
                    />
                  )}
                </>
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
                  Unggah bukti transfer
                </h2>
              </div>
              {uploadFormContent}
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
    </div>
  );
}
