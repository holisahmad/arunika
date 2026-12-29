export type TaskPriorityLevel = "TINGGI" | "SEDANG" | "NORMAL";

export interface AdminTaskCard {
  id: string;
  title: string;
  count: number;
  countLabel: string;
  oldestAgeLabel: string;
  priority: TaskPriorityLevel;
  priorityLabel: string;
  description: string;
  href: string;
  actionLabel: string;
}

export function formatQueueAgeId(
  isoDate: string | null | undefined,
  nowMs = Date.now()
): string {
  if (!isoDate) return "-";
  const ts = new Date(isoDate).getTime();
  if (!Number.isFinite(ts)) return "-";
  const diffMin = Math.max(0, Math.floor((nowMs - ts) / 60_000));
  if (diffMin < 1) return "Baru saja";
  if (diffMin < 60) return `${diffMin} menit lalu`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours} jam lalu`;
  const diffDays = Math.floor(diffHours / 24);
  return `${diffDays} hari lalu`;
}

export function classifyTaskPriority(params: {
  count: number;
  oldestIso?: string | null;
  forceHigh?: boolean;
  nowMs?: number;
}): { priority: TaskPriorityLevel; label: string } {
  if (params.forceHigh && params.count > 0) {
    return { priority: "TINGGI", label: "Prioritas Tinggi" };
  }
  if (params.count <= 0) {
    return { priority: "NORMAL", label: "Normal" };
  }
  if (params.oldestIso) {
    const ts = new Date(params.oldestIso).getTime();
    if (Number.isFinite(ts)) {
      const hours = ((params.nowMs ?? Date.now()) - ts) / 3_600_000;
      if (hours >= 6) {
        return { priority: "TINGGI", label: "Prioritas Tinggi" };
      }
      if (hours >= 1) {
        return { priority: "SEDANG", label: "Prioritas Sedang" };
      }
    }
  }
  return { priority: "SEDANG", label: "Prioritas Sedang" };
}

export function formatPriorityLabelId(priority: TaskPriorityLevel): string {
  if (priority === "TINGGI") return "Prioritas Tinggi";
  if (priority === "SEDANG") return "Prioritas Sedang";
  return "Normal";
}
