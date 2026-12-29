"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bell, HelpCircle, Search, X } from "lucide-react";
import { BRAND_CONFIG } from "@/config/brand";
import { BottomSheet } from "./BottomSheet";
import type { NotificationItem } from "@/app/api/notifications/route";

const HELP_TOPICS = [
  { label: "Siklus & Tahapan", query: "siklus" },
  { label: "Deposit & Kode Unik", query: "deposit" },
  { label: "Penarikan (WD) & Biaya 10%", query: "wd" },
  { label: "Bonus Referral", query: "referral" },
  { label: "Perpustakaan eBook", query: "ebook" },
  { label: "Lock Rekening", query: "rekening" },
  { label: "Keamanan Akun", query: "keamanan" },
];

export function TopbarSearchButton({
  compact = false,
}: {
  role?: string;
  compact?: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  function goHelp(qText: string) {
    const clean = qText.trim();
    setOpen(false);
    setQuery("");
    router.push(clean ? `/help?q=${encodeURIComponent(clean)}` : "/help");
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    goHelp(query);
  }

  const qLower = query.trim().toLowerCase();
  const matchedTopics = HELP_TOPICS.filter(
    (t) =>
      !qLower ||
      t.label.toLowerCase().includes(qLower) ||
      t.query.includes(qLower)
  );

  return (
    <>
      {compact ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-full text-zinc-600 hover:bg-zinc-100 transition"
          aria-label={`Cari informasi sistem di ${BRAND_CONFIG.name}`}
        >
          <Search className="w-4 h-4" />
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="flex items-center gap-2 min-h-[40px] px-3 py-1.5 rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] text-xs text-zinc-500 hover:border-zinc-300 transition"
        >
          <Search className="w-3.5 h-3.5" />
          <span>Cari di {BRAND_CONFIG.name}</span>
          <kbd className="hidden lg:inline-block px-1.5 py-0.5 rounded bg-white border border-zinc-200 font-mono text-[10px] text-zinc-400">
            Ctrl K
          </kbd>
        </button>
      )}

      <BottomSheet
        open={open}
        onClose={() => setOpen(false)}
        eyebrow="PUSAT INFORMASI SISTEM"
        title={`Cari panduan di ${BRAND_CONFIG.name}`}
      >
        <div className="space-y-4">
          <form onSubmit={handleSubmit} className="flex gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Cari deposit, WD, referral, eBook, rekening..."
                className="w-full min-h-[44px] pl-10 pr-9 py-2 rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] text-sm text-zinc-900 focus:outline-none focus:ring-2 focus:ring-[#DC2626]/20 focus:border-[#DC2626]"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700"
                  aria-label="Hapus kata kunci"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
            <button
              type="submit"
              className="min-h-[44px] px-4 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-semibold shrink-0 transition"
            >
              Cari
            </button>
          </form>

          <div className="space-y-1.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 px-1">
              Topik Pusat Bantuan
            </div>
            {matchedTopics.map((topic) => (
              <button
                key={topic.query}
                type="button"
                onClick={() => goHelp(topic.query)}
                className="w-full text-left px-3 py-2.5 rounded-xl hover:bg-zinc-50 border border-transparent hover:border-[#E5E7EB] flex items-center gap-2.5 text-xs font-medium text-zinc-800 transition"
              >
                <HelpCircle className="w-4 h-4 text-[#991B1B] shrink-0" />
                <span>{topic.label}</span>
              </button>
            ))}
            {matchedTopics.length === 0 && (
              <button
                type="button"
                onClick={() => goHelp(query)}
                className="w-full text-left px-3 py-2.5 rounded-xl bg-red-50/70 border border-red-100 text-xs font-semibold text-[#991B1B]"
              >
                Cari &ldquo;{query.trim()}&rdquo; di Pusat Bantuan &rarr;
              </button>
            )}
          </div>
        </div>
      </BottomSheet>
    </>
  );
}

export function TopbarNotificationBell({
  userScope,
}: {
  userScope?: string;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [desktopOpen, setDesktopOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [viewerKey, setViewerKey] = useState(userScope || "anon");
  const [loaded, setLoaded] = useState(false);
  const [loadingNotif, setLoadingNotif] = useState(true);
  const [notifError, setNotifError] = useState<string | null>(null);
  const [unreadCount, setUnreadCount] = useState(0);

  const storageKey = `arunika_notif_seen_at_${viewerKey}`;

  const computeUnread = useCallback(
    (list: NotificationItem[], key: string) => {
      try {
        const seenAt = localStorage.getItem(`arunika_notif_seen_at_${key}`);
        const seenMs = seenAt ? new Date(seenAt).getTime() : 0;
        const count = list.filter(
          (n) => new Date(n.createdAt).getTime() > seenMs
        ).length;
        setUnreadCount(count);
      } catch {
        setUnreadCount(0);
      }
    },
    []
  );

  // Ambil sekali saat shell dimuat (tanpa polling berkala)
  const loadNotifications = useCallback(async () => {
    setLoadingNotif(true);
    setNotifError(null);
    try {
      const res = await fetch("/api/notifications");
      if (!res.ok) {
        setNotifError("Gagal memuat notifikasi.");
        return;
      }
      const data = await res.json();
      const list: NotificationItem[] = data.notifications || [];
      const key = String(data.viewerKey || userScope || "anon");
      setViewerKey(key);
      setItems(list);
      setLoaded(true);
      computeUnread(list, key);
    } catch {
      setNotifError("Koneksi bermasalah saat memuat notifikasi.");
    } finally {
      setLoadingNotif(false);
    }
  }, [computeUnread, userScope]);

  useEffect(() => {
    void loadNotifications();
  }, [loadNotifications]);

  // Close desktop dropdown on outside click or Escape
  useEffect(() => {
    if (!desktopOpen) return;
    const onDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setDesktopOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setDesktopOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [desktopOpen]);

  function markAllSeen() {
    setUnreadCount(0);
    try {
      const latestMs = items.reduce((max, n) => {
        const ts = new Date(n.createdAt).getTime();
        return Number.isFinite(ts) && ts > max ? ts : max;
      }, Date.now());
      localStorage.setItem(storageKey, new Date(latestMs).toISOString());
    } catch {
      // ignore
    }
  }

  function handleBellClick() {
    if (!loaded || notifError) {
      void loadNotifications();
    }
    markAllSeen();
    if (typeof window !== "undefined" && window.innerWidth >= 768) {
      setDesktopOpen((v) => !v);
    } else {
      setMobileOpen(true);
    }
  }

  const listMarkup = loadingNotif && !loaded ? (
    <div className="text-xs text-zinc-500 text-center py-6">
      Memuat notifikasi...
    </div>
  ) : notifError ? (
    <div className="text-center py-5 space-y-2">
      <div className="text-xs text-[#DC2626]">{notifError}</div>
      <button
        type="button"
        onClick={() => void loadNotifications()}
        className="min-h-[36px] px-3 py-1.5 rounded-lg border border-[#E5E7EB] text-xs font-semibold text-zinc-700 hover:bg-zinc-50"
      >
        Coba lagi
      </button>
    </div>
  ) : items.length === 0 ? (
      <div className="text-xs text-zinc-500 text-center py-6">
        Belum ada pembaruan notifikasi.
      </div>
    ) : (
      <div className="space-y-2 max-h-80 overflow-y-auto">
        {items.map((n) => (
          <Link
            key={n.id}
            href={n.href}
            onClick={() => {
              setDesktopOpen(false);
              setMobileOpen(false);
            }}
            className="block p-3 rounded-xl bg-[#FAFAFA] hover:bg-zinc-100 border border-[#E5E7EB] transition space-y-1"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-zinc-900">
                {n.title}
              </span>
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${
                  n.tone === "success"
                    ? "bg-emerald-500"
                    : n.tone === "error"
                    ? "bg-[#DC2626]"
                    : n.tone === "warning"
                    ? "bg-amber-500"
                    : "bg-zinc-400"
                }`}
              />
            </div>
            <div className="text-[11px] text-zinc-600">{n.description}</div>
          </Link>
        ))}
      </div>
    );

  return (
    <div ref={wrapRef} className="relative">
      <button
        type="button"
        onClick={handleBellClick}
        className="relative min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-full text-zinc-600 hover:bg-zinc-100 transition"
        aria-label="Notifikasi"
      >
        <Bell className="w-4 h-4" />
        {unreadCount > 0 && (
          <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-[#DC2626] text-white font-mono text-[10px] font-bold flex items-center justify-center ring-2 ring-white">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {/* DESKTOP DROPDOWN */}
      {desktopOpen && (
        <div className="hidden md:block absolute right-0 mt-2 w-80 bg-white rounded-2xl border border-[#E5E7EB] shadow-xl p-4 z-50 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#991B1B]">
                PEMBARUAN AKUN
              </div>
              <div className="font-heading font-bold text-sm text-zinc-900">
                Notifikasi
              </div>
            </div>
            {items.length > 0 && (
              <button
                type="button"
                onClick={markAllSeen}
                className="text-[11px] font-semibold text-zinc-500 hover:text-zinc-900"
              >
                Tandai terbaca
              </button>
            )}
          </div>
          {listMarkup}
        </div>
      )}

      {/* MOBILE BOTTOM SHEET */}
      <BottomSheet
        open={mobileOpen}
        onClose={() => setMobileOpen(false)}
        eyebrow="PEMBARUAN AKUN"
        title="Notifikasi"
      >
        {listMarkup}
      </BottomSheet>
    </div>
  );
}
