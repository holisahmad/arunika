"use client";

import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  Check,
  Copy,
  KeyRound,
  MessageCircle,
  ShieldAlert,
  Unlock,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { StatusBanner } from "@/components/ui/StatusBanner";
import { inputBaseClass } from "@/components/ui/FormField";
import {
  RESET_PASSWORD_SOURCES,
  formatCooldownEndId,
  formatResetSourceLabel,
  type ResetPasswordSource,
} from "@/lib/admin-assistance";
import { formatCycleStatusLabel } from "@/lib/ui-labels";
import { normalizeUserErrorMessage } from "@/lib/error-messages";

export interface CorporateMemberRow {
  id: string;
  username: string;
  fullName: string;
  city: string;
  role?: string;
  accountType?: "ORGANIC" | "PROMO";
  maskedWa?: string;
  referredBy?: { username: string; fullName: string } | null;
  cycleStatus?: string;
  currentStage?: number;
  isSuspended: boolean;
  isWdFrozen: boolean;
  bankAccount?: {
    isLocked: boolean;
    bankName: string;
    maskedNumber?: string;
    wdCooldownUntil?: string | null;
  } | null;
}

export function AdminResetPasswordModal({
  member,
  onClose,
  onSuccess,
}: {
  member: CorporateMemberRow | null;
  onClose: () => void;
  onSuccess: (msg: string) => void;
}) {
  const [source, setSource] = useState<ResetPasswordSource>("WA_ADMIN");
  const [checks, setChecks] = useState({ wa: false, identity: false, history: false });
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [result, setResult] = useState<{
    username: string;
    fullName: string;
    tempPassword: string;
    expiresAt: string;
    waUrl: string;
    isSuspended: boolean;
  } | null>(null);

  useEffect(() => {
    if (member) {
      setSource("WA_ADMIN");
      setChecks({ wa: false, identity: false, history: false });
      setReason("");
      setError("");
      setCopied(false);
      setResult(null);
      setSubmitting(false);
    }
  }, [member]);

  if (!member) return null;

  const allChecked = checks.wa && checks.identity && checks.history;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!member || submitting) return;
    setError("");
    if (!allChecked) {
      setError("Centang seluruh checklist verifikasi identitas terlebih dahulu.");
      return;
    }
    if (reason.trim().length < 5) {
      setError("Alasan reset wajib diisi minimal 5 karakter.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/admin/controls", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "ADMIN_RESET_TEMP_PASSWORD",
          targetUserId: member.id,
          source,
          checklistVerified: true,
          reason: reason.trim(),
        }),
      });
      const d = (await res.json().catch(() => ({}))) as {
        error?: string;
        username?: string;
        fullName?: string;
        tempPassword?: string;
        expiresAt?: string;
        waUrl?: string;
        isSuspended?: boolean;
      };
      if (!res.ok || !d.tempPassword) {
        setError(
          normalizeUserErrorMessage(
            d.error,
            "Gagal membuat password sementara. Periksa data lalu coba lagi."
          )
        );
        return;
      }
      setResult({
        username: d.username || member.username,
        fullName: d.fullName || member.fullName,
        tempPassword: d.tempPassword,
        expiresAt: d.expiresAt || "",
        waUrl: d.waUrl || "",
        isSuspended: Boolean(d.isSuspended),
      });
      onSuccess(
        `Password sementara untuk @${member.username} berhasil dibuat (berlaku 24 jam).`
      );
    } catch {
      setError("Koneksi terputus saat membuat password sementara.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCopy() {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(
        `Username: ${result.username}\nPassword sementara: ${result.tempPassword}\nBerlaku 24 jam, wajib langsung ganti password setelah login.`
      );
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-end md:items-center justify-center bg-black/55 backdrop-blur-[2px] p-0 md:p-4">
      <div className="w-full md:max-w-lg max-h-[92dvh] overflow-y-auto bg-white rounded-t-3xl md:rounded-2xl border border-zinc-200 shadow-2xl p-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-red-50 text-[#991B1B] flex items-center justify-center shrink-0">
              <KeyRound className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-heading font-bold text-sm md:text-base text-zinc-900">
                Bantu Reset Password
              </h3>
              <p className="text-xs text-zinc-500">
                Buat password sementara 24 jam untuk member yang tidak bisa login.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal reset password"
            className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-full text-zinc-400 hover:bg-zinc-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Identitas Member */}
        <div className="rounded-xl bg-[#FAFAFA] border border-[#E5E7EB] p-3.5 text-xs space-y-1">
          <div className="font-bold text-zinc-900">
            {member.fullName}{" "}
            <span className="font-mono font-normal text-zinc-500">
              (@{member.username})
            </span>
          </div>
          <div className="text-zinc-600">
            Kota: <strong>{member.city}</strong> · WA:{" "}
            <span className="font-mono">{member.maskedWa || "—"}</span>
          </div>
          <div className="text-zinc-600">
            Pengajak/Leader:{" "}
            <strong>
              {member.referredBy
                ? `${member.referredBy.fullName} (@${member.referredBy.username})`
                : "Langsung / Korporat"}
            </strong>
          </div>
          <div className="text-zinc-600">
            Status siklus:{" "}
            <strong>{formatCycleStatusLabel(member.cycleStatus)}</strong>
          </div>
        </div>

        {member.isSuspended && (
          <StatusBanner
            tone="warning"
            title="Akun Sedang Ditangguhkan"
            description="Password sementara tetap bisa dibuat, tetapi akun yang ditangguhkan tetap tidak bisa login sampai penangguhan dicabut."
          />
        )}

        {!result ? (
          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div>
              <label
                htmlFor="reset-source"
                className="block text-xs font-semibold text-zinc-700 mb-1"
              >
                Sumber permintaan bantuan
              </label>
              <select
                id="reset-source"
                value={source}
                onChange={(e) => setSource(e.target.value as ResetPasswordSource)}
                className={inputBaseClass}
              >
                {RESET_PASSWORD_SOURCES.map((s) => (
                  <option key={s} value={s}>
                    {formatResetSourceLabel(s)}
                  </option>
                ))}
              </select>
            </div>

            <div className="rounded-xl border border-zinc-200 p-3 space-y-2 text-xs">
              <div className="font-semibold text-zinc-800">
                Checklist verifikasi identitas (wajib semua)
              </div>
              <label className="flex items-start gap-2.5 min-h-[44px] py-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={checks.wa}
                  onChange={(e) =>
                    setChecks((c) => ({ ...c, wa: e.target.checked }))
                  }
                  className="mt-0.5 w-4 h-4 accent-[#DC2626]"
                />
                <span className="text-zinc-700">
                  Nomor WhatsApp peminta cocok dengan nomor terdaftar (atau
                  diteruskan leader terverifikasi).
                </span>
              </label>
              <label className="flex items-start gap-2.5 min-h-[44px] py-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={checks.identity}
                  onChange={(e) =>
                    setChecks((c) => ({ ...c, identity: e.target.checked }))
                  }
                  className="mt-0.5 w-4 h-4 accent-[#DC2626]"
                />
                <span className="text-zinc-700">
                  Nama lengkap, username, dan kota domisili cocok dengan data akun.
                </span>
              </label>
              <label className="flex items-start gap-2.5 min-h-[44px] py-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={checks.history}
                  onChange={(e) =>
                    setChecks((c) => ({ ...c, history: e.target.checked }))
                  }
                  className="mt-0.5 w-4 h-4 accent-[#DC2626]"
                />
                <span className="text-zinc-700">
                  Riwayat pengajak / aktivitas akun telah dikonfirmasi wajar.
                </span>
              </label>
            </div>

            <div>
              <label
                htmlFor="reset-reason"
                className="block text-xs font-semibold text-zinc-700 mb-1"
              >
                Alasan reset password (wajib, min. 5 karakter)
              </label>
              <textarea
                id="reset-reason"
                rows={2}
                required
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Misal: Member ganti HP dan lupa password, terverifikasi via WA..."
                className="w-full px-3 py-2 rounded-xl border border-[#E5E7EB] text-xs focus:outline-none focus:ring-2 focus:ring-[#DC2626]/30"
              />
            </div>

            <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-900 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-[#DC2626] shrink-0 mt-0.5" />
              <span>
                <strong>Peringatan dampak:</strong> Password lama langsung tidak
                berlaku, seluruh sesi aktif dicabut, password sementara hanya
                tampil satu kali dan kedaluwarsa dalam 24 jam.
              </span>
            </div>

            {error && <StatusBanner tone="error" description={error} />}

            <div className="flex gap-2 pt-1">
              <Button
                type="button"
                variant="secondary"
                fullWidth
                onClick={onClose}
              >
                Batal
              </Button>
              <Button
                type="submit"
                fullWidth
                loading={submitting}
                disabled={!allChecked || reason.trim().length < 5}
              >
                Buat Password Sementara
              </Button>
            </div>
          </form>
        ) : (
          <div className="space-y-4">
            <StatusBanner
              tone="info"
              title="Password Sementara Siap (Tampil Satu Kali)"
              description={`Berlaku hingga ${formatCooldownEndId(
                result.expiresAt
              )}. Member wajib langsung membuat password baru setelah login.`}
            />

            <div className="rounded-xl bg-zinc-900 text-white p-4 space-y-2">
              <div className="text-[11px] text-zinc-400">
                Username: <span className="font-mono text-white">{result.username}</span>
              </div>
              <div className="text-[11px] text-zinc-400">Password sementara:</div>
              <div className="font-mono text-2xl font-extrabold tracking-wider text-[#EF4444]">
                {result.tempPassword}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <Button type="button" variant="secondary" fullWidth onClick={handleCopy}>
                {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                {copied ? "Tersalin" : "Salin Akses"}
              </Button>
              <a
                href={result.waUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition"
              >
                <MessageCircle className="w-4 h-4" />
                Kirim via WhatsApp
              </a>
            </div>

            <Button type="button" fullWidth onClick={onClose}>
              Selesai &amp; Tutup
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

export function AdminUnlockBankModal({
  member,
  onClose,
  onSuccess,
}: {
  member: CorporateMemberRow | null;
  onClose: () => void;
  onSuccess: (msg: string) => void;
}) {
  const [checks, setChecks] = useState({
    ticket: false,
    wa: false,
    sameName: false,
  });
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (member) {
      setChecks({ ticket: false, wa: false, sameName: false });
      setReason("");
      setError("");
      setSubmitting(false);
    }
  }, [member]);

  if (!member || !member.bankAccount?.isLocked) return null;

  const allChecked = checks.ticket && checks.wa && checks.sameName;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!member || submitting) return;
    setError("");
    if (!allChecked) {
      setError("Centang seluruh checklist bukti kepemilikan rekening.");
      return;
    }
    if (reason.trim().length < 5) {
      setError("Alasan dan catatan verifikasi wajib diisi minimal 5 karakter.");
      return;
    }

    setSubmitting(true);
    try {
      const r = await fetch("/api/admin/controls", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "UNLOCK_USER_BANK",
          targetUserId: member.id,
          checklistVerified: true,
          reason: reason.trim(),
        }),
      });
      const d = (await r.json().catch(() => ({}))) as { error?: string };
      if (!r.ok) {
        setError(
          normalizeUserErrorMessage(
            d.error,
            "Gagal membuka kunci rekening member."
          )
        );
        return;
      }
      onSuccess(
        `Kunci rekening @${member.username} berhasil dibuka. Masa tunggu WD 24 jam aktif untuk rekening baru.`
      );
      onClose();
    } catch {
      setError("Koneksi terputus saat membuka kunci rekening.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-end md:items-center justify-center bg-black/55 backdrop-blur-[2px] p-0 md:p-4">
      <div className="w-full md:max-w-lg max-h-[92dvh] overflow-y-auto bg-white rounded-t-3xl md:rounded-2xl border border-zinc-200 shadow-2xl p-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-red-50 text-[#991B1B] flex items-center justify-center shrink-0">
              <Unlock className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-heading font-bold text-sm md:text-base text-zinc-900">
                Buka Kunci Rekening @{member.username}
              </h3>
              <p className="text-xs text-zinc-500">
                Admin hanya membuka kunci; member sendiri yang mengisi rekening
                barunya.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal buka kunci rekening"
            className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-full text-zinc-400 hover:bg-zinc-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="rounded-xl bg-[#FAFAFA] border border-[#E5E7EB] p-3 text-xs space-y-1">
          <div>
            Member: <strong>{member.fullName}</strong> (@{member.username})
          </div>
          <div>
            Rekening saat ini:{" "}
            <span className="font-mono font-semibold">
              {member.bankAccount.bankName} {member.bankAccount.maskedNumber}
            </span>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="rounded-xl border border-zinc-200 p-3 space-y-2 text-xs">
            <div className="font-semibold text-zinc-800">
              Checklist verifikasi bukti (wajib semua)
            </div>
            <label className="flex items-start gap-2.5 min-h-[44px] py-1 cursor-pointer">
              <input
                type="checkbox"
                checked={checks.ticket}
                onChange={(e) =>
                  setChecks((c) => ({ ...c, ticket: e.target.checked }))
                }
                className="mt-0.5 w-4 h-4 accent-[#DC2626]"
              />
              <span className="text-zinc-700">
                Ada permintaan resmi member melalui Tiket Bantuan / Ruang Chat.
              </span>
            </label>
            <label className="flex items-start gap-2.5 min-h-[44px] py-1 cursor-pointer">
              <input
                type="checkbox"
                checked={checks.wa}
                onChange={(e) =>
                  setChecks((c) => ({ ...c, wa: e.target.checked }))
                }
                className="mt-0.5 w-4 h-4 accent-[#DC2626]"
              />
              <span className="text-zinc-700">
                Identitas &amp; nomor WhatsApp peminta sudah diverifikasi cocok.
              </span>
            </label>
            <label className="flex items-start gap-2.5 min-h-[44px] py-1 cursor-pointer">
              <input
                type="checkbox"
                checked={checks.sameName}
                onChange={(e) =>
                  setChecks((c) => ({ ...c, sameName: e.target.checked }))
                }
                className="mt-0.5 w-4 h-4 accent-[#DC2626]"
              />
              <span className="text-zinc-700">
                Bukti rekening lama/baru valid dan atas nama pemilik yang sama.
              </span>
            </label>
          </div>

          <div>
            <label
              htmlFor="unlock-bank-reason"
              className="block text-xs font-semibold text-zinc-700 mb-1"
            >
              Catatan verifikasi bukti &amp; alasan (wajib)
            </label>
            <textarea
              id="unlock-bank-reason"
              rows={2}
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Misal: Terverifikasi via Tiket #... + lampiran buku tabungan atas nama sama..."
              className="w-full px-3 py-2 rounded-xl border border-[#E5E7EB] text-xs focus:outline-none focus:ring-2 focus:ring-[#DC2626]/30"
            />
          </div>

          <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900 flex items-start gap-2">
            <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <span>
              <strong>Perlindungan 24 jam:</strong> Setelah kunci dibuka,
              penarikan dana (WD) ke rekening baru otomatis ditahan selama{" "}
              <strong>24 jam</strong> (kecuali dibatalkan Developer dengan
              alasan darurat teraudit).
            </span>
          </div>

          {error && <StatusBanner tone="error" description={error} />}

          <div className="flex gap-2 pt-1">
            <Button type="button" variant="secondary" fullWidth onClick={onClose}>
              Batal
            </Button>
            <Button
              type="submit"
              fullWidth
              loading={submitting}
              disabled={!allChecked || reason.trim().length < 5}
            >
              Buka Kunci Rekening
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
