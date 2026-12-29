"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Home,
  Network,
  Wallet,
  ArrowDownToLine,
  BookOpen,
  UserCheck,
  HelpCircle,
  ShieldCheck,
  LogOut,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  Presentation,
  BarChart3,
} from "lucide-react";
import { BRAND_CONFIG } from "@/config/brand";
import { formatRoleLabel } from "@/lib/ui-labels";
import { ArunikaLogo } from "./ui/ArunikaLogo";
import { LiveActivityToast } from "./LiveActivityToast";
import {
  TopbarNotificationBell,
  TopbarSearchButton,
  type NotificationItem,
  type SharedNotificationState,
} from "./TopbarSearchAndNotif";

export type AppSection =
  | "overview"
  | "network"
  | "wallet"
  | "deposit"
  | "ebooks"
  | "profile"
  | "help"
  | "corporate"
  | "finance"
  | "marketing";

interface AppShellProps {
  role?: string;
  username?: string;
  fullName?: string;
  city?: string;
  impersonatorId?: string | null;
  activeSection?: AppSection;
  breadcrumb?: string;
  preferDepositNav?: boolean;
  onOpenChat?: () => void;
  children: React.ReactNode;
}

function getInitials(name?: string, username?: string): string {
  const src = (name || username || "AR").trim();
  const parts = src.split(/\s+/);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return src.slice(0, 2).toUpperCase();
}

function formatTodayId(): string {
  try {
    return new Intl.DateTimeFormat("id-ID", {
      day: "numeric",
      month: "short",
      year: "numeric",
    }).format(new Date());
  } catch {
    return "Hari ini";
  }
}

export function AppShell({
  role = "MEMBER",
  username,
  fullName,
  city,
  impersonatorId,
  activeSection,
  breadcrumb,
  preferDepositNav = false,
  onOpenChat,
  children,
}: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(false);
  const [todayLabel, setTodayLabel] = useState("");
  const [shellError, setShellError] = useState<string | null>(null);
  const [notifItems, setNotifItems] = useState<NotificationItem[]>([]);
  const [notifLoaded, setNotifLoaded] = useState(false);
  const [notifLoading, setNotifLoading] = useState(true);
  const [notifError, setNotifError] = useState<string | null>(null);
  const [notifUnreadCount, setNotifUnreadCount] = useState(0);

  const notifScopeKey = `${username ?? ""}::${impersonatorId ?? ""}`;
  const lastNotifScopeRef = useRef<{ user: string; imp: string } | null>(null);

  const loadNotifications = useCallback(async () => {
    setNotifLoading(true);
    setNotifError(null);
    try {
      const res = await fetch("/api/notifications", { cache: "no-store" });
      if (!res.ok) {
        setNotifError("Gagal memuat notifikasi.");
        return;
      }
      const data = await res.json();
      const list: NotificationItem[] = data.notifications || [];
      setNotifItems(list);
      setNotifLoaded(true);
      if (typeof data.unreadCount === "number") {
        setNotifUnreadCount(data.unreadCount);
      } else {
        setNotifUnreadCount(list.filter((n) => n.isUnread).length);
      }
    } catch {
      setNotifError("Koneksi bermasalah saat memuat notifikasi.");
    } finally {
      setNotifLoading(false);
    }
  }, []);

  useEffect(() => {
    const nextUser = username ?? "";
    const nextImp = impersonatorId ?? "";
    const prev = lastNotifScopeRef.current;

    if (!prev) {
      lastNotifScopeRef.current = { user: nextUser, imp: nextImp };
      void loadNotifications();
      return;
    }

    const impChanged = prev.imp !== nextImp;
    const userSwitched = prev.user !== "" && nextUser !== "" && prev.user !== nextUser;
    lastNotifScopeRef.current = { user: nextUser || prev.user, imp: nextImp };

    if (impChanged || userSwitched) {
      setNotifItems([]);
      setNotifLoaded(false);
      setNotifUnreadCount(0);
      void loadNotifications();
    }
  }, [username, impersonatorId, loadNotifications]);

  const markAllNotifSeen = useCallback(() => {
    setNotifUnreadCount(0);
    setNotifItems((prev) => prev.map((n) => ({ ...n, isUnread: false })));
    const latestMs = notifItems.reduce((max, n) => {
      const ts = new Date(n.createdAt).getTime();
      return Number.isFinite(ts) && ts > max ? ts : max;
    }, Date.now());
    void fetch("/api/notifications/read", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ seenAt: new Date(latestMs).toISOString() }),
    }).catch(() => null);
  }, [notifItems]);

  const sharedNotifState: SharedNotificationState = useMemo(
    () => ({
      items: notifItems,
      loaded: notifLoaded,
      loadingNotif: notifLoading,
      notifError,
      unreadCount: notifUnreadCount,
      reload: loadNotifications,
      markAllSeen: markAllNotifSeen,
    }),
    [
      notifItems,
      notifLoaded,
      notifLoading,
      notifError,
      notifUnreadCount,
      loadNotifications,
      markAllNotifSeen,
    ]
  );

  React.useEffect(() => {
    setTodayLabel(formatTodayId());
  }, []);

  const isCorporate =
    role === "COMPANY_MAIN" ||
    role === "ADMIN_MEMBER" ||
    role === "CONSULTANT" ||
    role === "DEVELOPER";

  const canSeeFinance =
    role === "COMPANY_MAIN" ||
    role === "ADMIN_MEMBER" ||
    role === "DEVELOPER";

  const currentSection: AppSection =
    activeSection ??
    (pathname.startsWith("/corporate/finance")
      ? "finance"
      : pathname.startsWith("/corporate")
      ? "corporate"
      : pathname.startsWith("/ebooks")
      ? "ebooks"
      : pathname.startsWith("/help")
      ? "help"
      : pathname.startsWith("/marketing")
      ? "marketing"
      : "overview");

  const sectionLabels: Record<AppSection, string> = {
    overview: "Ruang member",
    network: "Jaringan FIFO",
    wallet: "Dompet member",
    deposit: "Aktivasi tahap",
    ebooks: "Perpustakaan",
    profile: "Pengaturan akun",
    help: "Pusat bantuan",
    corporate: "Ruang korporat",
    finance: "Panel keuangan",
    marketing: "Materi & promosi",
  };

  const sidebarItems: {
    key: AppSection;
    href: string;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    corporateOnly?: boolean;
    financeOnly?: boolean;
  }[] = [
    { key: "overview", href: "/dashboard", label: "Beranda", icon: Home },
    {
      key: "network",
      href: "/dashboard?tab=network",
      label: "Jaringan",
      icon: Network,
    },
    {
      key: "wallet",
      href: "/dashboard?tab=wallet",
      label: "Dompet & WD",
      icon: Wallet,
    },
    {
      key: "deposit",
      href: "/dashboard?tab=deposit",
      label: "Deposit",
      icon: ArrowDownToLine,
    },
    { key: "ebooks", href: "/ebooks", label: "Perpustakaan", icon: BookOpen },
    { key: "marketing", href: "/marketing", label: "Materi & promosi", icon: Presentation },
    {
      key: "profile",
      href: "/dashboard?tab=profile",
      label: "Profil & rekening",
      icon: UserCheck,
    },
    { key: "help", href: "/help", label: "Bantuan", icon: HelpCircle },
    {
      key: "corporate",
      href: "/corporate",
      label: "Panel korporat",
      icon: ShieldCheck,
      corporateOnly: true,
    },
    {
      key: "finance",
      href: "/corporate/finance",
      label: "Panel keuangan",
      icon: BarChart3,
      financeOnly: true,
    },
  ];

  const mobileBottomItems: {
    key: AppSection;
    href: string;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { key: "overview", href: "/dashboard", label: "Beranda", icon: Home },
    {
      key: "network",
      href: "/dashboard?tab=network",
      label: "Jaringan",
      icon: Network,
    },
    preferDepositNav
      ? {
          key: "deposit",
          href: "/dashboard?tab=deposit",
          label: "Deposit",
          icon: ArrowDownToLine,
        }
      : {
          key: "wallet",
          href: "/dashboard?tab=wallet",
          label: "Dompet",
          icon: Wallet,
        },
    { key: "ebooks", href: "/ebooks", label: "eBook", icon: BookOpen },
    {
      key: "profile",
      href: "/dashboard?tab=profile",
      label: "Profil",
      icon: UserCheck,
    },
  ];

  async function handleLogout() {
    setShellError(null);
    try {
      const res = await fetch("/api/auth/logout", { method: "POST" });
      if (!res.ok) {
        setShellError("Gagal keluar dari sesi. Silakan coba lagi.");
        return;
      }
      router.push("/login");
      router.refresh();
    } catch {
      setShellError("Koneksi bermasalah saat mencoba keluar.");
    }
  }

  async function handleStopImpersonate() {
    setShellError(null);
    try {
      const res = await fetch("/api/admin/controls", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "IMPERSONATE_STOP" }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setShellError(d.error || "Gagal mengakhiri mode impersonasi.");
        return;
      }
      router.refresh();
      window.location.href = "/corporate";
    } catch {
      setShellError("Koneksi bermasalah saat mengakhiri impersonasi.");
    }
  }

  const initials = getInitials(fullName, username);

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-[#FAFAFA]">
      {/* DESKTOP SIDEBAR (Dark #18181B, collapsible) */}
      <aside
        className={`hidden md:flex md:flex-col md:fixed md:inset-y-0 bg-[#18181B] text-white border-r border-zinc-800 z-30 transition-all duration-200 ${
          collapsed ? "md:w-[76px]" : "md:w-64"
        }`}
      >
        <div className="flex items-center justify-between px-4 h-14 border-b border-zinc-800/80">
          <Link href="/dashboard" className="overflow-hidden">
            <ArunikaLogo size="md" showText={!collapsed} tone="light" />
          </Link>
          <button
            type="button"
            onClick={() => setCollapsed((v) => !v)}
            aria-expanded={!collapsed}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-zinc-400 hover:text-white hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 transition"
            aria-label={collapsed ? "Perluas sidebar" : "Perkecil sidebar"}
            title={collapsed ? "Perluas sidebar" : "Perkecil sidebar"}
          >
            {collapsed ? (
              <PanelLeftOpen className="w-4 h-4" />
            ) : (
              <PanelLeftClose className="w-4 h-4" />
            )}
          </button>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {!collapsed && (
            <div className="px-3 pb-2 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
              RUANG KERJA
            </div>
          )}
          {sidebarItems
            .filter(
              (item) =>
                (!item.corporateOnly || isCorporate) &&
                (!item.financeOnly || canSeeFinance)
            )
            .map((item) => {
              const Icon = item.icon;
              const active = currentSection === item.key;
              return (
                <Link
                  key={item.key}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  title={collapsed ? item.label : undefined}
                  className={`flex items-center gap-3 px-3 min-h-[44px] py-2 rounded-xl text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 ${
                    active
                      ? "bg-[#991B1B] text-white shadow-sm"
                      : "text-zinc-300 hover:bg-white/5 hover:text-white"
                  } ${collapsed ? "justify-center" : ""}`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  {!collapsed && <span className="truncate">{item.label}</span>}
                </Link>
              );
            })}
        </nav>

        <div className="p-3 border-t border-zinc-800/80 space-y-2">
          {!collapsed ? (
            <div className="px-3 py-2.5 rounded-xl bg-zinc-900 border border-zinc-800">
              <div className="text-xs font-semibold text-white truncate">
                {fullName || (username ? `@${username}` : formatRoleLabel(role))}
              </div>
              <div className="text-[11px] text-zinc-400 truncate mt-0.5">
                {username ? `@${username}` : formatRoleLabel(role)}
                {city ? ` · ${city}` : ""}
              </div>
            </div>
          ) : (
            <div className="flex justify-center">
              <div className="w-9 h-9 rounded-full bg-zinc-800 text-zinc-200 flex items-center justify-center text-xs font-bold">
                {initials}
              </div>
            </div>
          )}
          <button
            type="button"
            onClick={handleLogout}
            title="Keluar"
            className={`w-full min-h-[44px] flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-zinc-300 hover:text-white hover:bg-white/5 transition ${
              collapsed ? "justify-center" : "justify-center"
            }`}
          >
            <LogOut className="w-4 h-4 shrink-0" />
            {!collapsed && <span>Keluar</span>}
          </button>
        </div>
      </aside>

      {/* MOBILE TOP HEADER (Clean white, Logo + Bell + Initials Avatar) */}
      <header className="md:hidden sticky top-0 z-30 flex items-center justify-between px-4 h-14 bg-white border-b border-[#E5E7EB]">
        <Link href="/dashboard" className="min-h-[44px] inline-flex items-center">
          <ArunikaLogo size="sm" showText tone="dark" />
        </Link>
        <div className="flex items-center gap-1.5">
          {isCorporate && (
            <Link
              href="/corporate"
              className="min-h-[44px] inline-flex items-center px-3 py-1.5 rounded-full bg-red-50 text-[#991B1B] text-[11px] font-semibold border border-red-100"
            >
              Korporat
            </Link>
          )}
          {onOpenChat ? (
            <button
              type="button"
              onClick={onOpenChat}
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full text-zinc-700 hover:bg-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DC2626]/50 transition"
              aria-label="Chat Admin Member"
              title="Chat Admin Member"
            >
              <MessageSquare className="w-4 h-4" />
            </button>
          ) : (
            <Link
              href="/help"
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full text-zinc-700 hover:bg-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DC2626]/50 transition"
              aria-label="Chat Admin Member"
              title="Chat Admin Member"
            >
              <MessageSquare className="w-4 h-4" />
            </Link>
          )}
          <TopbarSearchButton role={role} compact />
          <TopbarNotificationBell userScope={notifScopeKey} shared={sharedNotifState} />
          <Link
            href="/dashboard?tab=profile"
            className="min-w-[44px] min-h-[44px] rounded-full bg-red-50 text-[#991B1B] border border-red-100 flex items-center justify-center text-xs font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DC2626]/50"
            aria-label="Profil & Rekening"
          >
            {initials}
          </Link>
        </div>
      </header>

      {/* MAIN WORKSPACE */}
      <div
        className={`flex-1 min-w-0 flex flex-col transition-all duration-200 ${
          collapsed ? "md:pl-[76px]" : "md:pl-64"
        }`}
      >
        {/* DESKTOP TOPBAR */}
        <header className="hidden md:flex items-center justify-between h-14 px-8 bg-white border-b border-[#E5E7EB] sticky top-0 z-20">
          <div className="text-xs font-medium text-zinc-500 flex items-center gap-2">
            <span className="font-semibold text-zinc-900">
              {BRAND_CONFIG.name}
            </span>
            <span>/</span>
            <span>{breadcrumb || sectionLabels[currentSection]}</span>
          </div>
          <div className="flex items-center gap-3">
            {onOpenChat && (
              <button
                type="button"
                onClick={onOpenChat}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-xl border border-[#E5E7EB] bg-white hover:bg-zinc-50 text-xs font-semibold text-zinc-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DC2626]/50 transition"
              >
                <MessageSquare className="w-3.5 h-3.5 text-[#991B1B]" />
                <span>Chat Admin</span>
              </button>
            )}
            <TopbarSearchButton role={role} />
            <TopbarNotificationBell userScope={notifScopeKey} shared={sharedNotifState} />
            <span className="text-xs text-zinc-500 tabular-nums">
              {todayLabel}
            </span>
          </div>
        </header>

        {/* MODE BANTUAN BANNER */}
        {impersonatorId && (
          <div className="bg-amber-500 text-white px-4 md:px-8 py-2 text-xs font-semibold flex items-center justify-between gap-2">
            <span>
              Mode Bantuan Admin aktif (hanya baca) pada @{username}
            </span>
            <button
              type="button"
              onClick={handleStopImpersonate}
              className="min-h-[44px] px-2.5 underline font-bold shrink-0"
            >
              Keluar Mode Bantuan
            </button>
          </div>
        )}

        {shellError && (
          <div
            role="alert"
            className="bg-red-50 border-b border-red-200 text-[#991B1B] px-4 md:px-8 py-2 text-xs font-semibold flex items-center justify-between gap-2"
          >
            <span>{shellError}</span>
            <button
              type="button"
              onClick={() => setShellError(null)}
              className="font-bold px-2"
            >
              ×
            </button>
          </div>
        )}

        {/* CONTENT */}
        <main className="flex-1 min-w-0 overflow-x-hidden pb-24 md:pb-10">
          <div className="max-w-6xl mx-auto px-4 py-5 md:p-8">{children}</div>
        </main>
      </div>

      {/* LIVE ACTIVITY TOAST (Member only) */}
      <LiveActivityToast role={role} />

      {/* MOBILE BOTTOM NAVIGATION (5 tabs: Beranda, Jaringan, Dompet, eBook, Profil) */}
      <nav
        aria-label="Navigasi bawah member"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur border-t border-[#E5E7EB] flex items-center justify-around min-h-[64px] pb-[env(safe-area-inset-bottom)] px-1.5"
      >
        {mobileBottomItems.map((item) => {
          const Icon = item.icon;
          const active = currentSection === item.key;
          return (
            <Link
              key={item.key}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className="flex flex-col items-center justify-center flex-1 min-h-[44px] h-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#DC2626]/50"
            >
              <div
                className={`flex flex-col items-center justify-center px-3 py-1 rounded-xl gap-0.5 text-[11px] font-semibold transition ${
                  active
                    ? "bg-red-50 text-[#991B1B]"
                    : "text-zinc-600 hover:text-zinc-900"
                }`}
              >
                <Icon className={`w-4 h-4 ${active ? "stroke-[2.3]" : ""}`} />
                <span>{item.label}</span>
              </div>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
