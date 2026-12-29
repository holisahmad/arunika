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

const SAFE_HOST_RE = /^[a-z0-9.-]+(:\d{1,5})?$/i;

export function getPublicBaseUrl(reqHeaders?: Headers | null): string | null {
  // Prioritaskan APP_URL runtime server-side di atas NEXT_PUBLIC_APP_URL (yang di-inline saat build)
  const raw =
    process.env.APP_URL ||
    process.env.NEXT_PUBLIC_APP_URL ||
    process.env.VERCEL_PROJECT_PRODUCTION_URL ||
    "";
  const trimmed = raw.trim();
  if (trimmed) {
    try {
      const normalized = trimmed.startsWith("http")
        ? trimmed.replace(/\/+$/, "")
        : `https://${trimmed.replace(/\/+$/, "")}`;
      const u = new URL(normalized);
      if (
        (u.protocol === "http:" || u.protocol === "https:") &&
        !u.username &&
        !u.password
      ) {
        return u.origin;
      }
    } catch {
      // Abaikan env URL yang tidak valid
    }
  }

  if (reqHeaders) {
    const rawHost = (
      reqHeaders.get("x-forwarded-host") ||
      reqHeaders.get("host") ||
      ""
    )
      .split(",")[0]
      .trim();
    if (rawHost && SAFE_HOST_RE.test(rawHost)) {
      const rawProto = (reqHeaders.get("x-forwarded-proto") || "")
        .split(",")[0]
        .trim()
        .toLowerCase();
      const proto =
        rawProto === "http" || rawProto === "https"
          ? rawProto
          : rawHost.startsWith("localhost") || rawHost.startsWith("127.0.0.1")
          ? "http"
          : "https";
      return `${proto}://${rawHost}`;
    }
  }

  return null;
}

export function buildAbsoluteUrl(
  baseUrl: string | null,
  pathOrUrl: string
): string {
  if (/^https?:\/\//i.test(pathOrUrl)) return pathOrUrl;
  const cleanPath = pathOrUrl.startsWith("/") ? pathOrUrl : `/${pathOrUrl}`;
  return baseUrl ? `${baseUrl}${cleanPath}` : cleanPath;
}
