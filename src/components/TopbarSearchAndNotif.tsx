"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bell, HelpCircle, Search, X } from "lucide-react";
import { BRAND_CONFIG } from "@/config/brand";
import { BottomSheet } from "./BottomSheet";
import type { NotificationItem } from "@/app/api/notifications/route";
export type { NotificationItem };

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

export interface SharedNotificationState {
  items: NotificationItem[];
  loaded: boolean;
  loadingNotif: boolean;
  notifError: string | null;
  unreadCount: number;
  reload: () => Promise<void>;
  markAllSeen: () => void;
}

export function TopbarNotificationBell({
  userScope,
  shared,
}: {
  userScope?: string;
  shared?: SharedNotificationState;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [desktopOpen, setDesktopOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [localItems, setLocalItems] = useState<NotificationItem[]>([]);
  const [localLoaded, setLocalLoaded] = useState(false);
  const [localLoadingNotif, setLocalLoadingNotif] = useState(!shared);
  const [localNotifError, setLocalNotifError] = useState<string | null>(null);
  const [localUnreadCount, setLocalUnreadCount] = useState(0);

  // Ambil sekali saat shell dimuat bila tidak memakai state bersama dari AppShell
  const loadLocalNotifications = useCallback(async () => {
    setLocalLoadingNotif(true);
    setLocalNotifError(null);
    try {
      const res = await fetch("/api/notifications", { cache: "no-store" });
      if (!res.ok) {
        setLocalNotifError("Gagal memuat notifikasi.");
        return;
      }
      const data = await res.json();
      const list: NotificationItem[] = data.notifications || [];
      setLocalItems(list);
      setLocalLoaded(true);
      if (typeof data.unreadCount === "number") {
        setLocalUnreadCount(data.unreadCount);
      } else {
        setLocalUnreadCount(list.filter((n) => n.isUnread).length);
      }
    } catch {
      setLocalNotifError("Koneksi bermasalah saat memuat notifikasi.");
    } finally {
      setLocalLoadingNotif(false);
    }
  }, []);

  useEffect(() => {
    if (shared) return;
    void loadLocalNotifications();
  }, [shared, loadLocalNotifications, userScope]);

  const items = shared ? shared.items : localItems;
  const loaded = shared ? shared.loaded : localLoaded;
  const loadingNotif = shared ? shared.loadingNotif : localLoadingNotif;
  const notifError = shared ? shared.notifError : localNotifError;
  const unreadCount = shared ? shared.unreadCount : localUnreadCount;
  const loadNotifications = shared ? shared.reload : loadLocalNotifications;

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
    if (shared) {
      shared.markAllSeen();
      return;
    }
    setLocalUnreadCount(0);
    setLocalItems((prev) => prev.map((n) => ({ ...n, isUnread: false })));
    const latestMs = items.reduce((max, n) => {
      const ts = new Date(n.createdAt).getTime();
      return Number.isFinite(ts) && ts > max ? ts : max;
    }, Date.now());
    void fetch("/api/notifications/read", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ seenAt: new Date(latestMs).toISOString() }),
    }).catch(() => null);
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
              <span className="inline-flex items-center gap-1 shrink-0">
                {n.isUnread && (
                  <span className="text-[10px] font-bold text-[#DC2626]">
                    Baru
                  </span>
                )}
                <span
                  className={`w-2 h-2 rounded-full ${
                    n.tone === "success"
                      ? "bg-emerald-500"
                      : n.tone === "error"
                      ? "bg-[#DC2626]"
                      : n.tone === "warning"
                      ? "bg-amber-500"
                      : "bg-zinc-400"
                  }`}
                />
              </span>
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
