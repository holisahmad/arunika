import React from "react";

interface CardProps {
  className?: string;
  children: React.ReactNode;
  padding?: "none" | "sm" | "md" | "lg";
}

const PAD_MAP = {
  none: "",
  sm: "p-4",
  md: "p-5",
  lg: "p-6",
};

export function Card({
  className = "",
  padding = "md",
  children,
}: CardProps) {
  return (
    <div
      className={`bg-white rounded-2xl border border-[#E5E7EB] shadow-card ${PAD_MAP[padding]} ${className}`}
    >
      {children}
    </div>
  );
}

export function DarkCard({
  className = "",
  padding = "md",
  children,
}: CardProps) {
  return (
    <div
      className={`bg-[#18181B] text-white rounded-2xl border border-zinc-800 shadow-card ${PAD_MAP[padding]} ${className}`}
    >
      {children}
    </div>
  );
}

interface StatCardProps {
  label: string;
  value: React.ReactNode;
  subtitle?: string;
  className?: string;
}

export function StatCard({
  label,
  value,
  subtitle,
  className = "",
}: StatCardProps) {
  return (
    <Card padding="md" className={className}>
      <div className="text-xs font-medium text-zinc-500">{label}</div>
      <div className="mt-1.5 font-heading font-bold text-2xl text-zinc-900 tabular-nums">
        {value}
      </div>
      {subtitle && (
        <div className="mt-1 text-xs text-zinc-500">{subtitle}</div>
      )}
    </Card>
  );
}
