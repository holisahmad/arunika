"use client";

import React, { useState } from "react";
import { Check, Copy, AlertCircle } from "lucide-react";

interface CopyButtonProps {
  value: string;
  label?: string;
  copiedLabel?: string;
  variant?: "secondary" | "light" | "ghost";
  size?: "sm" | "md";
  className?: string;
  onCopied?: () => void;
}

export function CopyButton({
  value,
  label = "Salin",
  copiedLabel = "Tersalin",
  variant = "secondary",
  size = "sm",
  className = "",
  onCopied,
}: CopyButtonProps) {
  const [status, setStatus] = useState<"idle" | "copied" | "failed">("idle");

  async function handleCopy() {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(value);
      } else {
        const ta = document.createElement("textarea");
        ta.value = value;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand("copy");
        document.body.removeChild(ta);
        if (!ok) throw new Error("copy failed");
      }
      setStatus("copied");
      onCopied?.();
      setTimeout(() => setStatus("idle"), 2000);
    } catch {
      setStatus("failed");
      setTimeout(() => setStatus("idle"), 2500);
    }
  }

  const variantClasses =
    variant === "light"
      ? "bg-white text-zinc-900 hover:bg-zinc-100 border border-white"
      : variant === "ghost"
      ? "bg-transparent text-zinc-700 hover:bg-zinc-100 border border-transparent"
      : "bg-white text-zinc-900 hover:bg-zinc-50 border border-[#E5E7EB]";

  const sizeClasses =
    size === "md"
      ? "min-h-[44px] px-4 py-2 text-sm rounded-xl"
      : "min-h-[40px] px-3.5 py-1.5 text-xs rounded-xl";

  return (
    <button
      type="button"
      onClick={handleCopy}
      className={`inline-flex items-center justify-center gap-1.5 font-semibold transition active:scale-[0.98] ${variantClasses} ${sizeClasses} ${className}`}
    >
      {status === "copied" ? (
        <>
          <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
          <span>{copiedLabel}</span>
        </>
      ) : status === "failed" ? (
        <>
          <AlertCircle className="w-3.5 h-3.5 text-[#DC2626] shrink-0" />
          <span>Gagal salin</span>
        </>
      ) : (
        <>
          <Copy className="w-3.5 h-3.5 shrink-0" />
          <span>{label}</span>
        </>
      )}
    </button>
  );
}
