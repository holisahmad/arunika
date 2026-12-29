"use client";

import React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Home,
  LogIn,
  UserPlus,
  HelpCircle,
  FileText,
  Search,
} from "lucide-react";
import { BRAND_CONFIG } from "@/config/brand";
import { ArunikaLogo } from "./ui/ArunikaLogo";

interface PublicShellProps {
  activeKey: "landing" | "auth" | "help" | "ketentuan";
  breadcrumb: string;
  children: React.ReactNode;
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

export function PublicShell({
  activeKey,
  breadcrumb,
  children,
}: PublicShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [todayLabel, setTodayLabel] = React.useState("");
  const [searchQuery, setSearchQuery] = React.useState("");

  React.useEffect(() => {
    setTodayLabel(formatTodayId());
  }, []);

  const navItems = [
    { key: "landing" as const, href: "/", label: "Beranda", icon: Home },
    { key: "login" as const, href: "/login", label: "Masuk", icon: LogIn },
    { key: "register" as const, href: "/register", label: "Daftar", icon: UserPlus },
    { key: "help" as const, href: "/help", label: "Bantuan", icon: HelpCircle },
    { key: "ketentuan" as const, href: "/ketentuan", label: "Ketentuan", icon: FileText },
  ];

  const isNavActive = (key: (typeof navItems)[number]["key"]) => {
    if (key === "login") return pathname === "/login";
    if (key === "register") return pathname === "/register";
    if (key === "ketentuan") return pathname === "/ketentuan" || activeKey === "ketentuan";
    if (key === "help") return pathname === "/help" || activeKey === "help";
    return pathname === "/" || activeKey === "landing";
  };

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    const q = searchQuery.trim();
    router.push(q ? `/help?q=${encodeURIComponent(q)}` : "/help");
  }

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-[#FAFAFA]">
      {/* DESKTOP SIDEBAR */}
      <aside className="hidden md:flex md:w-64 md:flex-col md:fixed md:inset-y-0 bg-[#18181B] text-white border-r border-zinc-800 z-30">
        <div className="flex items-center px-5 h-14 border-b border-zinc-800/80">
          <Link href="/" className="min-h-[44px] flex items-center">
            <ArunikaLogo size="md" showText tone="light" />
          </Link>
        </div>

        <nav aria-label="Navigasi publik" className="flex-1 px-3 py-4 space-y-1">
          <div className="px-3 pb-2 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
            AREA PUBLIK
          </div>
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = isNavActive(item.key);
            return (
              <Link
                key={item.key}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`flex items-center gap-3 min-h-[44px] px-3 py-2.5 rounded-xl text-sm font-medium transition ${
                  active
                    ? "bg-[#991B1B] text-white shadow-sm"
                    : "text-zinc-300 hover:bg-white/5 hover:text-white"
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}

          <div className="pt-3">
            <div className="px-3.5 py-3 rounded-xl bg-zinc-900 border border-zinc-800">
              <div className="text-xs font-semibold text-white">Akses Publik</div>
              <div className="text-[11px] text-zinc-400 mt-0.5">
                Komunitas 3-tahap
              </div>
            </div>
          </div>
        </nav>
      </aside>

      {/* MOBILE TOP HEADER */}
      <header className="md:hidden sticky top-0 z-30 flex items-center justify-between px-4 h-14 bg-white border-b border-[#E5E7EB]">
        <Link href="/" className="min-h-[44px] flex items-center">
          <ArunikaLogo size="sm" showText tone="dark" />
        </Link>
        <div className="flex items-center gap-1.5">
          <Link
            href="/help"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full text-zinc-600 hover:bg-zinc-100"
            aria-label="Pusat bantuan"
          >
            <HelpCircle className="w-5 h-5" />
          </Link>
          <Link
            href="/login"
            className="min-h-[44px] px-3.5 rounded-xl bg-red-50 text-[#991B1B] border border-red-100 flex items-center justify-center text-xs font-bold"
          >
            Masuk
          </Link>
        </div>
      </header>

      {/* MAIN AREA */}
      <div className="flex-1 min-w-0 flex flex-col md:pl-64">
        <header className="hidden md:flex items-center justify-between h-14 px-8 bg-white border-b border-[#E5E7EB] sticky top-0 z-20">
          <div className="text-xs font-medium text-zinc-500 flex items-center gap-2">
            <span className="font-semibold text-zinc-900">
              {BRAND_CONFIG.name}
            </span>
            <span>/</span>
            <span>{breadcrumb}</span>
          </div>
          <div className="flex items-center gap-3">
            <form onSubmit={handleSearchSubmit} className="relative">
              <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={`Cari bantuan ${BRAND_CONFIG.name}...`}
                aria-label="Cari bantuan"
                className="min-h-[38px] w-56 pl-8 pr-3 py-1 rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] text-xs text-zinc-800 focus:outline-none focus:ring-2 focus:ring-[#DC2626]/20 focus:border-[#DC2626]"
              />
            </form>
            <Link
              href="/help"
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full text-zinc-500 hover:bg-zinc-100 transition"
              aria-label="Pusat bantuan"
            >
              <HelpCircle className="w-4 h-4" />
            </Link>
            <span className="text-xs text-zinc-500 tabular-nums">
              {todayLabel}
            </span>
          </div>
        </header>

        <main className="flex-1 min-w-0 overflow-x-hidden pb-24 md:pb-12">
          <div className="max-w-5xl mx-auto px-4 py-5 md:p-8">{children}</div>
        </main>
      </div>

      {/* MOBILE BOTTOM NAV */}
      <nav
        aria-label="Navigasi bawah publik"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur border-t border-[#E5E7EB] flex items-center justify-around min-h-[64px] pb-[env(safe-area-inset-bottom)] px-1"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = isNavActive(item.key);
          return (
            <Link
              key={item.key}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className="flex flex-col items-center justify-center flex-1 min-h-[44px] h-full"
            >
              <div
                className={`flex flex-col items-center justify-center px-2.5 py-1 rounded-xl gap-0.5 text-[11px] font-semibold transition ${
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
