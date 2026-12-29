"use client";

import React, { useId } from "react";
import { X } from "lucide-react";
import { useDialogA11y } from "@/lib/use-dialog-a11y";

interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  eyebrow?: string;
  closeOnBackdrop?: boolean;
  children: React.ReactNode;
}

/**
 * Mobile: Bottom-Up Sheet ala Android Material 3
 * Desktop: Centered Dialog Modal
 */
export function BottomSheet({
  open,
  onClose,
  title,
  eyebrow,
  closeOnBackdrop = true,
  children,
}: BottomSheetProps) {
  const titleId = useId();
  const dialogRef = useDialogA11y(open, onClose);
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/50 backdrop-blur-[2px]"
      onClick={closeOnBackdrop ? onClose : undefined}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="w-full md:max-w-lg bg-white rounded-t-3xl md:rounded-2xl border border-[#E5E7EB] shadow-2xl max-h-[88vh] overflow-y-auto animate-sheet-up md:animate-bottom-up focus:outline-none"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drag handle khusus mobile */}
        <div className="flex justify-center pt-3 pb-1 md:hidden">
          <div className="w-10 h-1 rounded-full bg-zinc-300" />
        </div>

        <div className="flex items-start justify-between px-5 py-3.5 border-b border-zinc-100">
          <div>
            {eyebrow && (
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#991B1B] mb-0.5">
                {eyebrow}
              </div>
            )}
            <h3 id={titleId} className="font-heading text-base font-bold text-zinc-900">
              {title}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center -mr-2 -mt-1 rounded-full text-zinc-600 hover:bg-zinc-100 active:scale-95 transition"
            aria-label="Tutup"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}
