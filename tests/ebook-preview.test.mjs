import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  computePreviewExpiryDate,
  computePreviewMaxPages,
  generatePreviewToken,
  hashPreviewToken,
  isPreviewLinkActive,
  userCanShareEbook,
} from "../src/lib/ebook-preview.ts";

test("computePreviewMaxPages caps at min(15, 15%) and at least 1 when pages exist", () => {
  assert.equal(computePreviewMaxPages(0), 0);
  assert.equal(computePreviewMaxPages(5), 1);
  assert.equal(computePreviewMaxPages(20), 3);
  assert.equal(computePreviewMaxPages(100), 15);
  assert.equal(computePreviewMaxPages(250), 15);
});

test("generatePreviewToken produces strong token and hashPreviewToken stores SHA-256 hex", () => {
  const raw = generatePreviewToken();
  const hashed = hashPreviewToken(raw);
  assert.ok(raw.length >= 24);
  assert.notEqual(raw, hashed);
  assert.equal(hashed.length, 64);
  assert.equal(hashed, hashPreviewToken(raw));
});

test("isPreviewLinkActive checks 7-day expiry and revokedAt", () => {
  const now = new Date("2026-12-29T10:00:00.000Z");
  const expires = computePreviewExpiryDate(now);
  assert.equal(
    Math.round((expires.getTime() - now.getTime()) / 86_400_000),
    7
  );

  assert.equal(
    isPreviewLinkActive({ revokedAt: null, expiresAt: expires }, now),
    true
  );
  assert.equal(
    isPreviewLinkActive({ revokedAt: now, expiresAt: expires }, now),
    false
  );
  assert.equal(
    isPreviewLinkActive(
      { revokedAt: null, expiresAt: new Date("2026-12-29T09:59:59.000Z") },
      now
    ),
    false
  );
});

test("userCanShareEbook enforces admin share toggle, member allocation, and starter 30-day rule", () => {
  assert.equal(
    userCanShareEbook({
      isAdmin: false,
      ebookIsActive: true,
      ebookIsShareable: false,
      isActiveMember: true,
      hasAllocation: true,
      isStarter: true,
      isStarterActive: true,
      pageCount: 20,
    }).allowed,
    false
  );

  assert.equal(
    userCanShareEbook({
      isAdmin: false,
      ebookIsActive: true,
      ebookIsShareable: true,
      isActiveMember: true,
      hasAllocation: false,
      isStarter: false,
      isStarterActive: false,
      pageCount: 20,
    }).allowed,
    false
  );

  assert.equal(
    userCanShareEbook({
      isAdmin: false,
      ebookIsActive: true,
      ebookIsShareable: true,
      isActiveMember: true,
      hasAllocation: true,
      isStarter: false,
      isStarterActive: false,
      pageCount: 20,
    }).allowed,
    true
  );

  assert.equal(
    userCanShareEbook({
      isAdmin: false,
      ebookIsActive: true,
      ebookIsShareable: true,
      isActiveMember: false,
      hasAllocation: false,
      isStarter: true,
      isStarterActive: false,
      pageCount: 20,
    }).allowed,
    false
  );

  assert.equal(
    userCanShareEbook({
      isAdmin: false,
      ebookIsActive: true,
      ebookIsShareable: true,
      isActiveMember: false,
      hasAllocation: false,
      isStarter: true,
      isStarterActive: true,
      pageCount: 20,
    }).allowed,
    true
  );
});

test("Public preview page & API enforce noindex and never expose PDF stream", () => {
  const pageSrc = fs.readFileSync(
    path.join(process.cwd(), "src/app/preview/[token]/page.tsx"),
    "utf8"
  );
  const apiPageSrc = fs.readFileSync(
    path.join(process.cwd(), "src/app/api/preview/[token]/pages/[page]/route.ts"),
    "utf8"
  );
  assert.match(pageSrc, /index:\s*false/);
  assert.match(apiPageSrc, /X-Robots-Tag.*noindex/);
  assert.match(apiPageSrc, /previewMaxPages/);
  assert.equal(apiPageSrc.includes("application/pdf"), false);
});
