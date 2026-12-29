import type { MetadataRoute } from "next";
import { getPublicBaseUrl } from "@/lib/landing-data";

export const dynamic = "force-dynamic";

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = getPublicBaseUrl() || "";
  const now = new Date();
  const routes = [
    { path: "/", priority: 1.0, changeFrequency: "weekly" as const },
    { path: "/ketentuan", priority: 0.6, changeFrequency: "monthly" as const },
    { path: "/help", priority: 0.7, changeFrequency: "weekly" as const },
  ];

  return routes.map((r) => ({
    url: `${baseUrl}${r.path}`,
    lastModified: now,
    changeFrequency: r.changeFrequency,
    priority: r.priority,
  }));
}
