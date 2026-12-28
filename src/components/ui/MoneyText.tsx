import React from "react";

export function formatRupiah(amount: number): string {
  const abs = Math.abs(Math.round(amount));
  const formatted = new Intl.NumberFormat("id-ID").format(abs);
  return amount < 0 ? `-Rp${formatted}` : `Rp${formatted}`;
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
  const prefix = signed && amount > 0 ? "+" : "";
  return (
    <span className={`font-mono tabular-nums ${className}`}>
      {prefix}
      {formatRupiah(amount)}
    </span>
  );
}
