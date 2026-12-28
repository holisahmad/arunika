import { CycleStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export const STARTER_MAX_COUNT = 2;
export const STARTER_WINDOW_DAYS = 30;
const DAY_MS = 86_400_000;

export function clampProgressPage(rawPage: number, totalPages: number): {
  page: number;
  percent: number;
} {
  const safeTotal = Math.max(1, Math.floor(totalPages) || 1);
  const safePage = Math.min(safeTotal, Math.max(1, Math.floor(rawPage) || 1));
  const percent = Math.min(100, Math.round((safePage / safeTotal) * 100));
  return { page: safePage, percent };
}

/**
 * Memastikan ada maksimal 2 eBook starter default bila admin belum menandai.
 * Hanya dipanggil oleh skrip seed/admin, bukan pada GET publik/katalog.
 */
export async function ensureDefaultStarterEbooks() {
  const existing = await prisma.ebook.findMany({
    where: { isStarter: true, isActive: true },
    select: { id: true, title: true },
  });
  if (existing.length > 0) return existing;

  const activeBooks = await prisma.ebook.findMany({
    where: { isActive: true },
    orderBy: { createdAt: "asc" },
    select: { id: true, title: true },
  });
  if (activeBooks.length === 0) return [];

  const mindset =
    activeBooks.find((b) =>
      /langkah pertama|belajar saham|mengenal/i.test(b.title)
    ) ?? activeBooks[0];

  const strategy =
    activeBooks.find(
      (b) =>
        b.id !== mindset.id &&
        /strategi|analisis|rahasia/i.test(b.title)
    ) ?? activeBooks.find((b) => b.id !== mindset.id);

  const pickedIds = [mindset.id, ...(strategy ? [strategy.id] : [])];
  await prisma.ebook.updateMany({
    where: { id: { in: pickedIds } },
    data: { isStarter: true },
  });

  return activeBooks.filter((b) => pickedIds.includes(b.id));
}

export interface UserEbookAccessContext {
  isActiveMember: boolean;
  maxStage: number;
  isStarterActive: boolean;
  isStarterExpired: boolean;
  starterRemainingDays: number;
  starterExpiresAt: string;
}

/**
 * Memeriksa status aktivasi siklus dan masa berlaku 30 hari eBook starter
 * berdasarkan `user.createdAt` dan siklus yang sudah pernah aktif (`status != REGISTERED_UNPAID`).
 * Akun REGISTERED_UNPAID selalu dianggap non-aktif walau currentStage >= 1.
 * Akun RESET_AWAITING_DEPOSIT tetap mempertahankan akses fase tertinggi dari siklus sebelumnya.
 */
export async function getUserEbookAccessContext(
  userId: string
): Promise<UserEbookAccessContext> {
  const [user, maxStageAgg] = await Promise.all([
    prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { createdAt: true },
    }),
    prisma.matrixCycle.aggregate({
      where: {
        userId,
        status: { not: CycleStatus.REGISTERED_UNPAID },
      },
      _max: { currentStage: true },
    }),
  ]);

  const maxStage = maxStageAgg._max.currentStage ?? 0;
  const isActiveMember = maxStage >= 1;
  const expiresAtMs = user.createdAt.getTime() + STARTER_WINDOW_DAYS * DAY_MS;
  const now = Date.now();
  const remainingDays = Math.max(0, Math.ceil((expiresAtMs - now) / DAY_MS));

  return {
    isActiveMember,
    maxStage,
    isStarterActive: !isActiveMember && now <= expiresAtMs,
    isStarterExpired: !isActiveMember && now > expiresAtMs,
    starterRemainingDays: remainingDays,
    starterExpiresAt: new Date(expiresAtMs).toISOString(),
  };
}
