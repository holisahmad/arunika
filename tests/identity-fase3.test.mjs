import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { isBasicProfileComplete } from "../src/lib/auth-helpers.ts";

test("Fase 3 identitas login: isBasicProfileComplete menilai kelengkapan data dasar dengan akurat", () => {
  assert.equal(
    isBasicProfileComplete({
      fullName: "Sari Wulandari",
      waNumber: "6281234567890",
      city: "Bandung",
      termsVersion: "2026-12-01",
    }),
    true
  );
  assert.equal(
    isBasicProfileComplete({
      fullName: "S",
      waNumber: "6281234567890",
      city: "Bandung",
      termsVersion: "2026-12-01",
    }),
    false
  );
  assert.equal(
    isBasicProfileComplete({
      fullName: "Sari Wulandari",
      waNumber: "123",
      city: "Bandung",
      termsVersion: "2026-12-01",
    }),
    false
  );
  assert.equal(
    isBasicProfileComplete({
      fullName: "Sari Wulandari",
      waNumber: "6281234567890",
      city: "Bandung",
      termsVersion: null,
      termsAcceptedAt: null,
    }),
    false
  );
});

test("Fase 3 identitas login: invariants manual-account, unlink Google, onboarding skip, dan audit nama", () => {
  const manualSrc = fs.readFileSync(
    path.resolve("src/app/api/auth/manual-account/route.ts"),
    "utf8"
  );
  assert.match(manualSrc, /validateManualUsername/);
  assert.match(manualSrc, /session\.impersonatorId/);
  assert.match(manualSrc, /accountType === "PROMO"/);
  assert.match(manualSrc, /user\.role !== "MEMBER"/);
  assert.match(manualSrc, /CREATE_MANUAL_ACCOUNT/);
  assert.match(manualSrc, /oldUsername/);
  assert.equal(/metadata:[\s\S]*password/.test(manualSrc), false);

  const unlinkSrc = fs.readFileSync(
    path.resolve("src/app/api/auth/google/unlink/route.ts"),
    "utf8"
  );
  assert.match(unlinkSrc, /session\.impersonatorId/);
  assert.match(unlinkSrc, /accountType === "PROMO"/);
  assert.match(unlinkSrc, /!user\.manualLoginId \|\| !user\.passwordHash/);
  assert.match(unlinkSrc, /sessionVersion:\s*\{\s*increment:\s*1\s*\}/);
  assert.match(unlinkSrc, /GOOGLE_UNLINK_MANAGEMENT/);
  assert.match(unlinkSrc, /GOOGLE_UNLINK_MEMBER/);
  assert.match(unlinkSrc, /maxAge:\s*0/);

  const profileApi = fs.readFileSync(
    path.resolve("src/app/api/profile/route.ts"),
    "utf8"
  );
  assert.match(profileApi, /nameChangedAt:\s*now/);
  assert.match(profileApi, /profileCompletedAt:\s*now/);
  assert.match(profileApi, /UPDATE_DISPLAY_NAME/);
  // Username tidak boleh diupdate melalui PATCH /api/profile
  const updateBlock = profileApi.match(
    /prisma\.user\.update\(\{[\s\S]*?data:\s*\{([\s\S]*?)\},\s*select:/
  );
  assert.ok(updateBlock, "blok prisma.user.update harus ditemukan");
  assert.equal(/\busername\b/.test(updateBlock[1]), false);

  const profileTab = fs.readFileSync(
    path.resolve("src/components/dashboard/ProfileTab.tsx"),
    "utf8"
  );
  assert.match(profileTab, /Lewati dulu, lihat Home/);
  assert.match(profileTab, /Username \(terkunci\)/);
});
