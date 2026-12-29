import React from "react";
import { Loader2 } from "lucide-react";

type ButtonVariant = "primary" | "secondary" | "soft" | "ghost" | "danger";
type ButtonSize = "sm" | "md" | "lg";

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  fullWidth?: boolean;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    "bg-[#DC2626] hover:bg-[#B91C1C] active:bg-[#991B1B] text-white border border-transparent shadow-sm",
  secondary:
    "bg-white hover:bg-zinc-50 active:bg-zinc-100 text-zinc-900 border border-[#E5E7EB]",
  soft:
    "bg-red-50 hover:bg-red-100 active:bg-red-200/70 text-[#991B1B] border border-red-100",
  ghost:
    "bg-transparent hover:bg-zinc-100 active:bg-zinc-200/70 text-zinc-700 border border-transparent",
  danger:
    "bg-[#991B1B] hover:bg-[#7F1D1D] text-white border border-transparent",
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: "min-h-[44px] sm:min-h-[38px] px-3.5 py-2 text-xs rounded-xl",
  md: "min-h-[44px] px-4 py-2.5 text-sm rounded-xl",
  lg: "min-h-[48px] px-5 py-3 text-sm rounded-xl",
};

export function Button({
  variant = "primary",
  size = "md",
  loading = false,
  fullWidth = false,
  disabled,
  className = "",
  children,
  type = "button",
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center gap-2 font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#DC2626]/40 disabled:opacity-50 disabled:cursor-not-allowed ${
        VARIANT_CLASSES[variant]
      } ${SIZE_CLASSES[size]} ${fullWidth ? "w-full" : ""} ${className}`}
      {...rest}
    >
      {loading && <Loader2 className="w-4 h-4 animate-spin shrink-0" />}
      {children}
    </button>
  );
}
