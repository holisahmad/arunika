"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { SkeletonCard } from "@/components/ui/SkeletonCard";
import { normalizeUserErrorMessage } from "@/lib/error-messages";
import { formatRoleLabel } from "@/lib/ui-labels";
import type { AdminTaskCard } from "@/lib/admin-tasks";

interface TasksPayload {
  role: string;
  generatedAt: string;
  reconciliationBalanced: boolean;
  walletVsLedgerDiff?: number;
  gateway: {
    qrisEnabled: boolean;
    vaEnabled: boolean;
    disbursementEnabled: boolean;
    isMockMode: boolean;
  };
  cards: AdminTaskCard[];
}

export default function CorporateTasksPage() {
  const [data, setData] = useState<TasksPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadTasks = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setLoadError(null);
    try {
      const res = await fetch("/api/corporate/tasks", { cache: "no-store" });
      if (res.status === 401) {
        window.location.href = "/login?next=%2Fcorporate%2Ftasks";
        return;
      }
      const json = await res.json();
      if (!res.ok) {
        throw new Error(
          normalizeUserErrorMessage(
            json.error,
            "Gagal memuat ringkasan tugas harian admin."
          )
        );
      }
      setData(json);
    } catch (err) {
      setLoadError(
        normalizeUserErrorMessage(err, "Gagal memuat dashboard tugas terpadu.")
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadTasks(false);
  }, [loadTasks]);

  const highCount =
    data?.cards.filter((c) => c.priority === "TINGGI").length ?? 0;

  return (
    <AppShell
      role={data?.role || "ADMIN_MEMBER"}
      activeSection="corporate"
      breadcrumb="Dashboard Tugas Terpadu"
    >
      <div className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <h1 className="font-heading text-2xl font-extrabold text-zinc-900 tracking-tight">
              Dashboard Tugas Terpadu Admin
            </h1>
            <p className="text-sm text-zinc-600 mt-1">
              Ringkasan antrean lintas halaman, prioritas SLA, dan tautan
              langsung ke halaman tindakan.
              {data?.generatedAt && (
                <span className="ml-2 text-xs text-zinc-500 tabular-nums">
                  · Diperbarui{" "}
                  {new Date(data.generatedAt).toLocaleTimeString("id-ID", {
                    hour: "2-digit",
                    minute: "2-digit",
                    second: "2-digit",
                  })}
                </span>
              )}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {data?.role && <Badge tone="tahap">{formatRoleLabel(data.role)}</Badge>}
            <Button
              variant="secondary"
              onClick={() => void loadTasks(true)}
              loading={refreshing}
            >
              Muat Ulang Ringkasan
            </Button>
            <Link
              href="/corporate"
              className="inline-flex items-center min-h-[44px] px-4 py-2 rounded-xl border border-[#E5E7EB] bg-white text-xs font-semibold text-zinc-800 hover:bg-zinc-50 transition"
            >
              Kembali ke Panel Korporat
            </Link>
          </div>
        </div>

        {loading ? (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <SkeletonCard />
            <SkeletonCard />
            <SkeletonCard />
          </div>
        ) : loadError ? (
          <Card padding="lg" className="space-y-3 border-red-200 bg-red-50/40">
            <div className="text-sm font-bold text-red-700">{loadError}</div>
            <Button onClick={() => void loadTasks(false)}>Coba Lagi</Button>
          </Card>
        ) : data ? (
          <>
            <Card padding="md" className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <Badge tone={highCount > 0 ? "ditolak" : "aktif"}>
                  {highCount > 0
                    ? `${highCount} Item Prioritas Tinggi`
                    : "Semua Antrean Terkendali"}
                </Badge>
                <Badge tone={data.reconciliationBalanced ? "aktif" : "ditolak"}>
                  Rekonsiliasi:{" "}
                  {data.reconciliationBalanced ? "Seimbang" : "Ada Selisih"}
                </Badge>
                <Badge tone="netral">
                  Gateway:{" "}
                  {data.gateway.isMockMode
                    ? "Mode Simulasi"
                    : data.gateway.qrisEnabled || data.gateway.vaEnabled
                    ? "Aktif"
                    : "Manual Saja"}
                </Badge>
              </div>
              <span className="text-[11px] text-zinc-500">
                Diperbarui:{" "}
                {new Date(data.generatedAt).toLocaleTimeString("id-ID", {
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </span>
            </Card>

            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {data.cards.map((card) => (
                <Card
                  key={card.id}
                  padding="lg"
                  className="flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <h2 className="font-heading text-base font-bold text-zinc-900">
                        {card.title}
                      </h2>
                      <Badge
                        tone={
                          card.priority === "TINGGI"
                            ? "ditolak"
                            : card.priority === "SEDANG"
                            ? "menunggu"
                            : "aktif"
                        }
                      >
                        {card.priorityLabel}
                      </Badge>
                    </div>
                    <div className="text-sm font-mono font-bold text-zinc-900">
                      {card.countLabel}
                    </div>
                    <div className="text-xs text-zinc-500">
                      Umur / Status: <span className="font-semibold text-zinc-700">{card.oldestAgeLabel}</span>
                    </div>
                    <p className="text-xs text-zinc-600 leading-relaxed">
                      {card.description}
                    </p>
                  </div>

                  <Link
                    href={card.href}
                    className="inline-flex items-center justify-center min-h-[44px] px-4 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-semibold transition"
                  >
                    {card.actionLabel}
                  </Link>
                </Card>
              ))}
            </div>
          </>
        ) : null}
      </div>
    </AppShell>
  );
}
