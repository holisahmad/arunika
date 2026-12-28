import React from "react";

export const inputBaseClass =
  "w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-[#E5E7EB] bg-white text-sm text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-[#DC2626]/20 focus:border-[#DC2626] transition disabled:bg-zinc-50 disabled:text-zinc-500";

interface FormFieldProps {
  label: string;
  htmlFor?: string;
  hint?: string;
  error?: string;
  children: React.ReactNode;
  className?: string;
}

export function FormField({
  label,
  htmlFor,
  hint,
  error,
  children,
  className = "",
}: FormFieldProps) {
  return (
    <div className={className}>
      <label
        htmlFor={htmlFor}
        className="block text-xs font-semibold text-zinc-700 mb-1.5"
      >
        {label}
      </label>
      {children}
      {hint && !error && (
        <p className="mt-1 text-[11px] text-zinc-500">{hint}</p>
      )}
      {error && <p className="mt-1 text-[11px] text-[#DC2626] font-medium">{error}</p>}
    </div>
  );
}
