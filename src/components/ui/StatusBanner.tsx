import React from "react";
import { AlertCircle, CheckCircle2, Info, Lock, AlertTriangle } from "lucide-react";

type BannerTone = "error" | "success" | "warning" | "info" | "locked";

const BANNER_STYLES: Record<BannerTone, string> = {
  error: "bg-red-50 border-red-200/80 text-[#991B1B]",
  success: "bg-emerald-50 border-emerald-200/80 text-emerald-900",
  warning: "bg-amber-50 border-amber-200/80 text-amber-900",
  info: "bg-zinc-50 border-[#E5E7EB] text-zinc-800",
  locked: "bg-red-50/70 border-red-200/70 text-[#7F1D1D]",
};

interface StatusBannerProps {
  tone?: BannerTone;
  title?: string;
  description?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}

export function StatusBanner({
  tone = "info",
  title,
  description,
  action,
  className = "",
}: StatusBannerProps) {
  const Icon =
    tone === "error"
      ? AlertCircle
      : tone === "success"
      ? CheckCircle2
      : tone === "warning"
      ? AlertTriangle
      : tone === "locked"
      ? Lock
      : Info;

  return (
    <div
      className={`rounded-xl border p-3.5 flex items-start gap-2.5 text-xs ${BANNER_STYLES[tone]} ${className}`}
    >
      <Icon className="w-4 h-4 shrink-0 mt-0.5" />
      <div className="flex-1 min-w-0">
        {title && <div className="font-semibold leading-snug">{title}</div>}
        {description && (
          <div className={`${title ? "mt-0.5" : ""} opacity-90 leading-relaxed`}>
            {description}
          </div>
        )}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}
