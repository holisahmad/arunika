"use client";

import React, { useEffect, useId, useState } from "react";
import { AlertTriangle, ShieldCheck, X } from "lucide-react";
import { useDialogA11y } from "@/lib/use-dialog-a11y";

export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  variant?: "danger" | "primary";
  requireNote?: boolean;
  noteLabel?: string;
  notePlaceholder?: string;
  impactDetails?: {
    target: string;
    stopped: string;
    inFlight: string;
  };
  requireConfirmWord?: string;
  allowOptionalProof?: boolean;
  closeOnBackdrop?: boolean;
  onCancel: () => void;
  onConfirm: (
    note: string,
    confirmWord?: string,
    proofFile?: File | null
  ) => void | Promise<void>;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = "Ya, Lanjutkan",
  variant = "primary",
  requireNote = false,
  noteLabel = "Catatan / Alasan (wajib)",
  notePlaceholder = "Tulis alasan tindakan ini...",
  impactDetails,
  requireConfirmWord,
  allowOptionalProof = false,
  closeOnBackdrop = false,
  onCancel,
  onConfirm,
}: ConfirmDialogProps) {
  const [note, setNote] = useState("");
  const [typedWord, setTypedWord] = useState("");
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [err, setErr] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const titleId = useId();
  const dialogRef = useDialogA11y(open, onCancel, submitting);

  useEffect(() => {
    if (open) {
      setNote("");
      setTypedWord("");
      setProofFile(null);
      setErr("");
      setSubmitting(false);
    }
  }, [open]);

  if (!open) return null;

  const isConfirmWordValid =
    !requireConfirmWord || typedWord.trim() === requireConfirmWord;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    if (requireNote && note.trim().length < 5) {
      setErr("Alasan darurat minimal 5 karakter.");
      return;
    }
    if (requireConfirmWord && typedWord.trim() !== requireConfirmWord) {
      setErr(`Ketik ${requireConfirmWord} dengan tepat untuk melanjutkan.`);
      return;
    }
    setSubmitting(true);
    try {
      await onConfirm(
        note.trim(),
        requireConfirmWord ? typedWord.trim() : undefined,
        allowOptionalProof ? proofFile : undefined
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end md:items-center justify-center bg-black/55 backdrop-blur-[2px] p-0 md:p-4"
      onClick={closeOnBackdrop ? onCancel : undefined}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="w-full md:max-w-md bg-white rounded-t-3xl md:rounded-2xl border border-zinc-200 shadow-2xl p-5 space-y-4 animate-sheet-up md:animate-bottom-up focus:outline-none"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                variant === "danger"
                  ? "bg-red-50 text-brand-600"
                  : "bg-brand-50 text-brand-700"
              }`}
            >
              {variant === "danger" ? (
                <AlertTriangle className="w-5 h-5" />
              ) : (
                <ShieldCheck className="w-5 h-5" />
              )}
            </div>
            <h3 id={titleId} className="font-bold text-sm md:text-base text-zinc-900">
              {title}
            </h3>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onCancel}
            className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center -mr-2 -mt-2 rounded-full text-zinc-500 hover:bg-zinc-100 disabled:opacity-50"
            aria-label="Tutup"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-zinc-600 leading-relaxed">{description}</p>

        {impactDetails && (
          <div
            className={`rounded-xl border p-3 space-y-1.5 text-xs ${
              variant === "danger"
                ? "bg-red-50/80 border-red-200 text-red-950"
                : "bg-zinc-50 border-zinc-200 text-zinc-800"
            }`}
          >
            <div className="font-bold text-[11px] uppercase tracking-wider">
              Dampak Tindakan
            </div>
            <div>
              <span className="font-semibold">Terdampak:</span>{" "}
              {impactDetails.target}
            </div>
            <div>
              <span className="font-semibold">Fitur berhenti:</span>{" "}
              {impactDetails.stopped}
            </div>
            <div>
              <span className="font-semibold">Transaksi berjalan:</span>{" "}
              {impactDetails.inFlight}
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3">
          {requireNote && (
            <div>
              <label className="block text-[11px] font-semibold text-zinc-700 mb-1">
                {noteLabel}
              </label>
              <textarea
                rows={2}
                required
                disabled={submitting}
                value={note}
                onChange={(e) => {
                  setNote(e.target.value);
                  setErr("");
                }}
                placeholder={notePlaceholder}
                className="w-full px-3 py-2 rounded-xl border border-zinc-300 text-xs focus:ring-2 focus:ring-brand-500 focus:outline-none disabled:bg-zinc-50"
              />
            </div>
          )}

          {requireConfirmWord && (
            <div>
              <label className="block text-[11px] font-semibold text-red-800 mb-1">
                Ketik <span className="font-mono font-bold">{requireConfirmWord}</span> untuk mengaktifkan tindakan ini
              </label>
              <input
                type="text"
                autoComplete="off"
                disabled={submitting}
                value={typedWord}
                onChange={(e) => {
                  setTypedWord(e.target.value);
                  setErr("");
                }}
                placeholder={`Ketik ${requireConfirmWord}`}
                className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-red-300 font-mono text-xs font-bold text-red-900 focus:ring-2 focus:ring-[#DC2626] focus:outline-none disabled:bg-zinc-50"
              />
            </div>
          )}

          {allowOptionalProof && (
            <div>
              <label className="block text-[11px] font-semibold text-zinc-700 mb-1">
                Bukti Transfer WD (Opsional, JPG/PNG/WebP maks. 5 MB)
              </label>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                disabled={submitting}
                onChange={(e) => {
                  const f = e.target.files?.[0] || null;
                  if (f && f.size > 5 * 1024 * 1024) {
                    setErr("Ukuran bukti transfer maksimal 5 MB.");
                    return;
                  }
                  setErr("");
                  setProofFile(f);
                }}
                className="w-full text-xs text-zinc-600 file:mr-3 file:py-2 file:px-3 file:rounded-xl file:border file:border-zinc-200 file:text-xs file:font-semibold file:bg-zinc-50 file:text-zinc-800 hover:file:bg-zinc-100"
              />
            </div>
          )}

          {err && <p className="text-[11px] font-medium text-brand-600">{err}</p>}

          <div className="flex gap-2 pt-1">
            <button
              type="button"
              disabled={submitting}
              onClick={onCancel}
              className="flex-1 min-h-[44px] py-2.5 rounded-xl border border-zinc-300 bg-white text-zinc-700 text-xs font-bold hover:bg-zinc-50 disabled:opacity-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting || !isConfirmWordValid}
              className={`flex-1 min-h-[44px] py-2.5 rounded-xl text-white text-xs font-bold transition disabled:opacity-50 disabled:cursor-not-allowed ${
                variant === "danger"
                  ? "bg-brand-600 hover:bg-brand-700"
                  : "bg-zinc-900 hover:bg-zinc-800"
              }`}
            >
              {submitting ? "Memproses..." : confirmLabel}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
