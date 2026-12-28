import { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getFromCache, setIntoCache } from "@/lib/cache";
import { getEbookManifest } from "@/lib/ebook-pages";

export interface LandingStarterItem {
  id: string;
  title: string;
  synopsis: string;
  coverUrl: string | null;
  pageCount: number;
}

export interface LandingPublicData {
  memberCount: number;
  cityCount: number;
  activeEbookCount: number;
  useSystemFactsFallback: boolean;
  starters: LandingStarterItem[];
}

const LANDING_CACHE_KEY = "landing:public:summary";
const LANDING_CACHE_TTL_MS = 5 * 60 * 1000; // 5 menit

const CITY_PLACEHOLDERS = new Set(["", "-", "indonesia", "n/a", "unknown"]);

/**
 * Mengambil data agregat publik untuk landing page secara READ-ONLY (tanpa menulis DB)
 * dengan cache in-memory 5 menit.
 * Hanya menghitung member aktif ber-role MEMBER (bukan admin/company/developer)
 * serta menormalkan kapitalisasi & mengabaikan kota placeholder.
 */
export async function getLandingPublicData(): Promise<LandingPublicData> {
  const cached = getFromCache<LandingPublicData>(LANDING_CACHE_KEY);
  if (cached) return cached;

  try {
    const [memberCount, cityRows, activeEbookCount, starterRows] =
      await Promise.all([
        prisma.user.count({
          where: { role: UserRole.MEMBER, isSuspended: false },
        }),
        prisma.user.findMany({
          where: { role: UserRole.MEMBER, isSuspended: false },
          select: { city: true },
          distinct: ["city"],
        }),
        prisma.ebook.count({ where: { isActive: true } }),
        prisma.ebook.findMany({
          where: { isStarter: true, isActive: true },
          orderBy: { createdAt: "asc" },
          take: 2,
          select: {
            id: true,
            title: true,
            synopsis: true,
            filePath: true,
          },
        }),
      ]);

    const normalizedCities = new Set(
      cityRows
        .map((r) => r.city.trim().toLowerCase())
        .filter((c) => !CITY_PLACEHOLDERS.has(c))
    );

    const starters: LandingStarterItem[] = starterRows.map((s) => {
      const manifest = getEbookManifest(s.filePath);
      return {
        id: s.id,
        title: s.title,
        synopsis: s.synopsis,
        coverUrl: manifest?.hasCover ? `/api/public/starter-cover/${s.id}` : null,
        pageCount: manifest?.pageCount ?? 0,
      };
    });

    const data: LandingPublicData = {
      memberCount,
      cityCount: normalizedCities.size,
      activeEbookCount,
      useSystemFactsFallback: memberCount < 100,
      starters,
    };

    setIntoCache(LANDING_CACHE_KEY, data, LANDING_CACHE_TTL_MS);
    return data;
  } catch (err) {
    console.warn("getLandingPublicData fallback (DB unreachable):", err);
    return {
      memberCount: 0,
      cityCount: 0,
      activeEbookCount: 0,
      useSystemFactsFallback: true,
      starters: [],
    };
  }
}

export function getPublicBaseUrl(): string | null {
  const raw =
    process.env.NEXT_PUBLIC_APP_URL ||
    process.env.APP_URL ||
    process.env.VERCEL_PROJECT_PRODUCTION_URL ||
    "";
  if (!raw.trim()) return null;
  return raw.startsWith("http")
    ? raw.replace(/\/+$/, "")
    : `https://${raw.replace(/\/+$/, "")}`;
}
