"use client";

import React, { useEffect } from "react";
import { CheckCircle2, AlertCircle } from "lucide-react";

/**
 * Toast notifikasi transparan yang otomatis hilang setelah beberapa detik.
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
    const t = setTimeout(onDone, 3800);
    return () => clearTimeout(t);
  }, [message, onDone]);

  if (!message) return null;

  return (
    <div
      role="status"
      className="fixed z-50 top-16 md:top-6 left-1/2 -translate-x-1/2 w-[92%] max-w-md pointer-events-none animate-bottom-up"
    >
      <div
        className={`pointer-events-auto flex items-center gap-2.5 px-4 py-3 rounded-2xl shadow-xl backdrop-blur-md border text-xs font-semibold ${
          type === "error"
            ? "bg-brand-900/85 border-brand-500/40 text-white"
            : "bg-zinc-900/85 border-white/15 text-white"
        }`}
      >
        {type === "error" ? (
          <AlertCircle className="w-4 h-4 text-red-300 shrink-0" />
        ) : (
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
        )}
        <span className="leading-snug">{message}</span>
      </div>
    </div>
  );
}
