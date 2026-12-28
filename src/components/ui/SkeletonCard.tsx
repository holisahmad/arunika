import React from "react";

interface SkeletonCardProps {
  title?: string;
  subtitle?: string;
  rows?: number;
  className?: string;
}

export function SkeletonCard({
  title = "Memuat data...",
  subtitle,
  rows = 3,
  className = "",
}: SkeletonCardProps) {
  return (
    <div
      className={`rounded-2xl border border-[#E5E7EB] bg-white p-5 space-y-3 ${className}`}
    >
      <div>
        <div className="text-xs font-semibold text-zinc-700">{title}</div>
        {subtitle && (
          <div className="text-[11px] text-zinc-400 mt-0.5">{subtitle}</div>
        )}
      </div>
      <div className="space-y-2.5 animate-pulse">
        {Array.from({ length: rows }).map((_, i) => (
          <div
            key={i}
            className="h-3.5 rounded-full bg-zinc-100"
            style={{ width: `${92 - i * 14}%` }}
          />
        ))}
      </div>
    </div>
  );
}
