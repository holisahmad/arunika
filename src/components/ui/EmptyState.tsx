import React from "react";
import { Inbox } from "lucide-react";

interface EmptyStateProps {
  title: string;
  description?: string;
  icon?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}

export function EmptyState({
  title,
  description,
  icon,
  action,
  className = "",
}: EmptyStateProps) {
  return (
    <div
      className={`rounded-2xl border border-[#E5E7EB] bg-white p-6 text-center ${className}`}
    >
      <div className="mx-auto w-10 h-10 rounded-full bg-zinc-100 text-zinc-400 flex items-center justify-center mb-3">
        {icon ?? <Inbox className="w-5 h-5" />}
      </div>
      <div className="font-heading font-semibold text-sm text-zinc-900">
        {title}
      </div>
      {description && (
        <p className="mt-1 text-xs text-zinc-500 max-w-sm mx-auto">
          {description}
        </p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
