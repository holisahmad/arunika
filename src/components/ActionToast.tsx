"use client";

import React, { useEffect } from "react";
import { CheckCircle2, AlertCircle, X } from "lucide-react";

/**
 * Toast notifikasi transparan yang otomatis hilang setelah beberapa detik
 * (lebih lama untuk error) dan dapat ditutup manual secara aksesibel.
 */
export function ActionToast({
  message,
  type = "success",
  onDone,
}: {
  message: string | null;
  type?: "success" | "error";
  onDone: () => void;
}) {
  useEffect(() => {
    if (!message) return;
    const durationMs = type === "error" ? 6500 : 3800;
    const t = setTimeout(onDone, durationMs);
    return () => clearTimeout(t);
  }, [message, type, onDone]);

  if (!message) return null;

  return (
    <div
      role={type === "error" ? "alert" : "status"}
      aria-live={type === "error" ? "assertive" : "polite"}
      aria-atomic="true"
      className="fixed z-50 top-16 md:top-6 left-1/2 -translate-x-1/2 w-[92%] max-w-md pointer-events-none animate-bottom-up"
    >
      <div
        className={`pointer-events-auto flex items-center justify-between gap-2.5 pl-4 pr-2.5 py-2.5 rounded-2xl shadow-xl backdrop-blur-md border text-xs font-semibold ${
          type === "error"
            ? "bg-brand-900/90 border-brand-500/40 text-white"
            : "bg-zinc-900/90 border-white/15 text-white"
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          {type === "error" ? (
            <AlertCircle className="w-4 h-4 text-red-300 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          )}
          <span className="leading-snug break-words">{message}</span>
        </div>
        <button
          type="button"
          onClick={onDone}
          aria-label="Tutup notifikasi"
          className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-xl text-white/85 hover:text-white hover:bg-white/10 transition shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
