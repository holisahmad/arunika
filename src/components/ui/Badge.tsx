import React from "react";
import { Lock } from "lucide-react";

export type BadgeTone =
  | "aktif"
  | "menunggu"
  | "ditolak"
  | "netral"
  | "tahap"
  | "terkunci"
  | "info";

const TONE_CLASSES: Record<BadgeTone, string> = {
  aktif: "bg-emerald-50 text-emerald-700 border-emerald-200/80",
  menunggu: "bg-amber-50 text-amber-800 border-amber-200/80",
  ditolak: "bg-red-50 text-[#DC2626] border-red-200/80",
  netral: "bg-zinc-100 text-zinc-700 border-zinc-200",
  tahap: "bg-[#7F1D1D] text-white border-[#7F1D1D]",
  terkunci: "bg-zinc-900 text-zinc-100 border-zinc-800",
  info: "bg-sky-50 text-sky-700 border-sky-200/80",
};

interface BadgeProps {
  tone?: BadgeTone;
  withLockIcon?: boolean;
  className?: string;
  children: React.ReactNode;
}

export function Badge({
  tone = "netral",
  withLockIcon = false,
  className = "",
  children,
}: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border whitespace-nowrap ${TONE_CLASSES[tone]} ${className}`}
    >
      {withLockIcon && <Lock className="w-3 h-3 shrink-0" />}
      {children}
    </span>
  );
}
