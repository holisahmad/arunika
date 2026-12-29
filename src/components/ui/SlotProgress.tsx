import React from "react";

export interface SlotNode {
  index: number; // 1..5
  filled: boolean;
  label?: string; // e.g., first name or @username
}

interface SlotProgressProps {
  slots: SlotNode[];
  parentLabel?: string; // e.g. "Holis Ahmad · Anda" for tree mode (Mockup D)
  showTreeConnector?: boolean;
  className?: string;
}

export function SlotProgress({
  slots,
  parentLabel,
  showTreeConnector = false,
  className = "",
}: SlotProgressProps) {
  const normalized: SlotNode[] = [1, 2, 3, 4, 5].map((idx) => {
    const found = slots.find((s) => s.index === idx);
    return (
      found ?? {
        index: idx,
        filled: false,
        label: "Kosong",
      }
    );
  });

  return (
    <div className={className}>
      {showTreeConnector && parentLabel && (
        <div className="flex flex-col items-center mb-2">
          <span className="inline-flex items-center px-3.5 py-1.5 rounded-full bg-[#991B1B] text-white text-xs font-semibold">
            {parentLabel}
          </span>
          <div className="w-px h-5 bg-[#DC2626]" />
          <div className="w-[82%] h-px bg-red-200" />
        </div>
      )}

      <div className="grid grid-cols-5 gap-2">
        {normalized.map((slot) => (
          <div key={slot.index} className="flex flex-col items-center">
            {showTreeConnector && (
              <div
                className={`w-px h-3.5 mb-1.5 ${
                  slot.filled ? "bg-red-300" : "bg-zinc-200"
                }`}
              />
            )}
            <div
              className={`w-10 h-10 rounded-full flex items-center justify-center text-sm font-bold transition ${
                slot.filled
                  ? "bg-[#DC2626] text-white shadow-sm"
                  : "bg-zinc-100 text-zinc-500 border border-zinc-200"
              }`}
            >
              {slot.index}
            </div>
            <span
              className={`mt-1.5 text-[11px] text-center truncate max-w-full ${
                slot.filled
                  ? "font-semibold text-zinc-800"
                  : "font-medium text-zinc-400"
              }`}
            >
              {slot.filled ? slot.label || `Mitra ${slot.index}` : "Kosong"}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
