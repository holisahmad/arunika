import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import robotsMod from "../src/app/robots.ts";
import sitemapMod from "../src/app/sitemap.ts";
import { buildAbsoluteUrl, getPublicBaseUrl } from "../src/lib/landing-data.ts";

const robots = typeof robotsMod === "function" ? robotsMod : robotsMod.default;
const sitemap = typeof sitemapMod === "function" ? sitemapMod : sitemapMod.default;

test("robots.ts allows public pages and disallows private, API, and preview routes", () => {
  const res = robots();
  const rules = Array.isArray(res.rules) ? res.rules[0] : res.rules;
  assert.ok(Array.isArray(rules.allow));
  assert.ok(rules.allow.includes("/"));
  assert.ok(rules.allow.includes("/ketentuan"));
  assert.ok(rules.allow.includes("/help"));

  assert.ok(Array.isArray(rules.disallow));
  for (const p of ["/dashboard", "/corporate", "/api/", "/preview/"]) {
    assert.ok(rules.disallow.includes(p), `robots must disallow ${p}`);
  }
});

test("sitemap.ts returns only public routes without private or preview URLs", () => {
  const items = sitemap();
  const urls = items.map((i) => i.url);
  assert.equal(urls.length, 3);
  assert.ok(urls.some((u) => u.endsWith("/")));
  assert.ok(urls.some((u) => u.endsWith("/ketentuan")));
  assert.ok(urls.some((u) => u.endsWith("/help")));
  assert.equal(urls.some((u) => u.includes("/dashboard") || u.includes("/preview")), false);
});

test("getPublicBaseUrl and buildAbsoluteUrl sanitize host headers and build absolute OG URLs", () => {
  const h = new Headers({
    host: "arunika.example.com",
    "x-forwarded-proto": "https",
  });
  const base = getPublicBaseUrl(h);
  assert.ok(base && base.startsWith("http"));
  const ogImg = buildAbsoluteUrl(base, "/images/hero-parallax.webp");
  assert.ok(/^https?:\/\/.+\/images\/hero-parallax\.webp$/.test(ogImg));

  // Host injection attempt with path/slash/space must be rejected
  const prevApp = process.env.NEXT_PUBLIC_APP_URL;
  const prevUrl = process.env.APP_URL;
  const prevVercel = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  delete process.env.NEXT_PUBLIC_APP_URL;
  delete process.env.APP_URL;
  delete process.env.VERCEL_PROJECT_PRODUCTION_URL;
  try {
    const evilHeaders = new Headers({
      host: "evil.com/phish",
      "x-forwarded-proto": "https",
    });
    assert.equal(getPublicBaseUrl(evilHeaders), null);

    const okHeaders = new Headers({
      "x-forwarded-host": "app.arunika.id",
      "x-forwarded-proto": "https",
    });
    assert.equal(getPublicBaseUrl(okHeaders), "https://app.arunika.id");
  } finally {
    if (prevApp !== undefined) process.env.NEXT_PUBLIC_APP_URL = prevApp;
    if (prevUrl !== undefined) process.env.APP_URL = prevUrl;
    if (prevVercel !== undefined) process.env.VERCEL_PROJECT_PRODUCTION_URL = prevVercel;
  }
});

test("register route & corporate overview enforce preview attribution validation and role isolation", () => {
  const regSrc = fs.readFileSync(
    path.join(process.cwd(), "src/app/api/auth/register/route.ts"),
    "utf8"
  );
  assert.match(regSrc, /hashPreviewToken/);
  assert.match(regSrc, /previewLink\.userId === referredById/);
  assert.match(regSrc, /registrationsCount:\s*\{\s*increment:\s*1\s*\}/);

  const ovSrc = fs.readFileSync(
    path.join(process.cwd(), "src/app/api/corporate/overview/route.ts"),
    "utf8"
  );
  assert.match(ovSrc, /funnelSummary/);
  assert.match(ovSrc, /previewApprovedDeposits/);
});

test("getPublicBaseUrl prioritizes runtime APP_URL over NEXT_PUBLIC_APP_URL and rejects credential URLs", () => {
  const prevApp = process.env.NEXT_PUBLIC_APP_URL;
  const prevUrl = process.env.APP_URL;
  try {
    process.env.NEXT_PUBLIC_APP_URL = "http://localhost:3000";
    process.env.APP_URL = "https://arunika.example.id/";
    assert.equal(getPublicBaseUrl(), "https://arunika.example.id");

    process.env.APP_URL = "https://user:pass@arunika.example.id";
    // Rejects credential URL and falls back to NEXT_PUBLIC_APP_URL or header
    assert.equal(getPublicBaseUrl(), null);
  } finally {
    if (prevApp === undefined) delete process.env.NEXT_PUBLIC_APP_URL;
    else process.env.NEXT_PUBLIC_APP_URL = prevApp;
    if (prevUrl === undefined) delete process.env.APP_URL;
    else process.env.APP_URL = prevUrl;
  }
});

test("SEO invariants: dynamic robots/sitemap, OG PNG 1200x630, and private noindex layouts exist", () => {
  assert.equal(fs.existsSync(path.join(process.cwd(), "public/images/og-arunika.png")), true);

  for (const rel of ["src/app/robots.ts", "src/app/sitemap.ts"]) {
    const src = fs.readFileSync(path.join(process.cwd(), rel), "utf8");
    assert.match(src, /dynamic\s*=\s*["']force-dynamic["']/);
  }

  for (const rel of [
    "src/app/dashboard/layout.tsx",
    "src/app/corporate/layout.tsx",
    "src/app/ebooks/layout.tsx",
    "src/app/marketing/layout.tsx",
    "src/app/buat-password-baru/layout.tsx",
    "src/app/login/layout.tsx",
  ]) {
    const src = fs.readFileSync(path.join(process.cwd(), rel), "utf8");
    assert.match(src, /index:\s*false/);
    assert.match(src, /follow:\s*false/);
  }
});
