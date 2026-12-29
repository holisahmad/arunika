import type { MetadataRoute } from "next";
import { getPublicBaseUrl } from "@/lib/landing-data";

export const dynamic = "force-dynamic";

export default function robots(): MetadataRoute.Robots {
  const baseUrl = getPublicBaseUrl();
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/ketentuan", "/help"],
        disallow: [
          "/dashboard",
          "/corporate",
          "/marketing",
          "/ebooks",
          "/buat-password-baru",
          "/api/",
          "/preview/",
        ],
      },
    ],
    ...(baseUrl ? { sitemap: `${baseUrl}/sitemap.xml` } : {}),
  };
}
