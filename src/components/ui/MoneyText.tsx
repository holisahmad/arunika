import React from "react";
import { formatRupiahSafe } from "@/lib/ui-labels";

export function formatRupiah(amount: unknown): string {
  return formatRupiahSafe(amount);
}

interface MoneyTextProps {
  amount: number;
  signed?: boolean;
  className?: string;
}

export function MoneyText({
  amount,
  signed = false,
  className = "",
}: MoneyTextProps) {
  const num = typeof amount === "number" ? amount : Number(amount);
  const prefix = signed && Number.isFinite(num) && num > 0 ? "+" : "";
  return (
    <span className={`font-mono tabular-nums ${className}`}>
      {prefix}
      {formatRupiah(num)}
    </span>
  );
}
