"use client";

import React, { useEffect, useRef, useState } from "react";
import { CheckCircle2, X } from "lucide-react";

interface StageToastEvent {
  id: string;
  stage: number;
  label: string;
  city: string;
  text: string;
}

const DISMISS_SESSION_KEY = "arunika_motivation_toast_dismissed";
const DISPLAY_MS = 2000;
const FADE_MS = 350;
const GAP_MS = 850;

/**
 * Toast aktivitas member masuk siklus Tahap 1/2/3.
 * - Fetch 1x saat masuk aplikasi (tanpa polling berkala).
 * - Antrean maksimal 3, tampil penuh ~2 detik lalu memudar, dengan jeda antar toast.
 * - Pojok kanan bawah desktop & mobile (di atas bottom nav), soft transparan.
 * - Menghormati prefers-reduced-motion.
 */
export function LiveActivityToast({ role = "MEMBER" }: { role?: string }) {
  const [queue, setQueue] = useState<StageToastEvent[]>([]);
  const [current, setCurrent] = useState<StageToastEvent | null>(null);
  const [visible, setVisible] = useState(false);
  const closedRef = useRef(false);

  useEffect(() => {
    if (role !== "MEMBER") return;
    try {
      if (sessionStorage.getItem(DISMISS_SESSION_KEY) === "1") {
        closedRef.current = true;
        return;
      }
    } catch {
      // ignore
    }

    let active = true;
    fetch("/api/activity/live")
      .then((r) => (r.ok ? r.json() : { events: [] }))
      .then((data: { events?: StageToastEvent[] }) => {
        if (!active || closedRef.current) return;
        const list = (data.events || []).slice(0, 3);
        if (list.length > 0) {
          setQueue(list);
        }
      })
      .catch(() => null);

    return () => {
      active = false;
    };
  }, [role]);

  useEffect(() => {
    if (closedRef.current || current || queue.length === 0) return;

    const [next, ...rest] = queue;
    setCurrent(next);
    setQueue(rest);

    let fadeTimer: ReturnType<typeof setTimeout> | null = null;
    let clearTimer: ReturnType<typeof setTimeout> | null = null;

    // Sedikit delay frame agar transisi naik + fade-in berjalan mulus
    const enterTimer = setTimeout(() => {
      setVisible(true);
      fadeTimer = setTimeout(() => {
        setVisible(false);
        clearTimer = setTimeout(() => {
          setCurrent(null);
        }, FADE_MS + GAP_MS);
      }, DISPLAY_MS);
    }, 30);

    return () => {
      clearTimeout(enterTimer);
      if (fadeTimer) clearTimeout(fadeTimer);
      if (clearTimer) clearTimeout(clearTimer);
    };
  }, [current, queue]);

  function handleDismiss() {
    closedRef.current = true;
    setVisible(false);
    setCurrent(null);
    setQueue([]);
    try {
      sessionStorage.setItem(DISMISS_SESSION_KEY, "1");
    } catch {
      // ignore
    }
  }

  if (!current) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed z-40 bottom-20 right-4 md:bottom-6 md:right-6 max-w-[290px] sm:max-w-xs pointer-events-auto transition-all duration-300 ease-out motion-reduce:transition-none motion-reduce:transform-none ${
        visible
          ? "opacity-100 translate-y-0"
          : "opacity-0 translate-y-2 pointer-events-none"
      }`}
    >
      <div className="bg-white/85 backdrop-blur-md border border-[#E5E7EB]/90 shadow-md rounded-2xl px-3.5 py-2.5 flex items-center gap-2.5">
        <div className="w-8 h-8 rounded-xl bg-red-50 text-[#991B1B] flex items-center justify-center shrink-0">
          <CheckCircle2 className="w-4 h-4" />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-zinc-900">
            <span className="truncate">
              {current.label} · {current.city}
            </span>
          </div>
          <p className="text-[11px] text-zinc-600 truncate">
            {current.text || `Masuk siklus Tahap ${current.stage}`}
          </p>
        </div>

        <button
          type="button"
          onClick={handleDismiss}
          className="min-w-[44px] min-h-[44px] -my-2 -mr-2 inline-flex items-center justify-center rounded-xl text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100 shrink-0"
          aria-label="Tutup notifikasi aktivitas"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
