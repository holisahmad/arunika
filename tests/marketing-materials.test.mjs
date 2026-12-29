import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  buildMarketingTemplates,
  buildWhatsAppShareUrl,
  canAccessCorporatePresentation,
  OBJECTION_ANSWERS,
  PRESENTATION_SLIDES,
} from "../src/lib/marketing-materials.ts";

test("canAccessCorporatePresentation permits COMPANY_MAIN, ADMIN_MEMBER, DEVELOPER only", () => {
  assert.equal(canAccessCorporatePresentation("COMPANY_MAIN"), true);
  assert.equal(canAccessCorporatePresentation("ADMIN_MEMBER"), true);
  assert.equal(canAccessCorporatePresentation("DEVELOPER"), true);
  assert.equal(canAccessCorporatePresentation("CONSULTANT"), false);
  assert.equal(canAccessCorporatePresentation("MEMBER"), false);
  assert.equal(canAccessCorporatePresentation(null), false);
});

test("PRESENTATION_SLIDES covers 7 ordered sections with honest disclaimers", () => {
  assert.equal(PRESENTATION_SLIDES.length, 7);
  assert.deepEqual(
    PRESENTATION_SLIDES.map((s) => s.number),
    [1, 2, 3, 4, 5, 6, 7]
  );

  const combined = PRESENTATION_SLIDES.map(
    (s) => `${s.title} ${s.summary} ${s.points.join(" ")} ${s.honestNote || ""}`
  ).join(" ");

  assert.match(combined, /FIFO/i);
  assert.match(combined, /Rp500\.000/);
  assert.match(combined, /10%/);
  assert.match(combined, /20 \/ 30 \/ 50|20 eBook/i);
  assert.match(combined, /tidak ada jaminan|bukan janji/i);
  assert.ok(OBJECTION_ANSWERS.length >= 4);
});

test("buildMarketingTemplates injects user referral URL and builds safe WhatsApp share URL", () => {
  const templates = buildMarketingTemplates({
    fullName: "Budi Santoso",
    username: "budi_s",
    referralUrl: "https://arunika.test/r/budi_s",
  });

  assert.equal(templates.length, 5);
  for (const tpl of templates) {
    assert.ok(
      tpl.body.includes("https://arunika.test/r/budi_s"),
      `Template ${tpl.id} must include referralUrl`
    );
  }

  const waUrl = buildWhatsAppShareUrl(templates[0].body);
  assert.ok(waUrl.startsWith("https://wa.me/?text="));
  assert.ok(decodeURIComponent(waUrl.split("?text=")[1]).includes("@budi_s"));
});

test("API /api/marketing enforces session auth and excludes internal fee secrets", () => {
  const apiSrc = fs.readFileSync(
    path.join(process.cwd(), "src/app/api/marketing/route.ts"),
    "utf8"
  );
  assert.match(apiSrc, /status:\s*401/);
  assert.match(apiSrc, /mustChangePassword/);
  assert.equal(apiSrc.includes("activationFee"), false);
  assert.equal(apiSrc.includes("uniqueCode"), false);
  assert.equal(apiSrc.includes("developerFee"), false);
});
