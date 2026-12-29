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
  assert.match(combined, /Rp5\.000/);
  assert.match(combined, /Rp2\.000\.000/);
  assert.match(combined, /10%/);
  assert.match(combined, /20 \/ 30 \/ 50|20 eBook/i);
  assert.match(combined, /tidak ada jaminan|bukan janji/i);
  assert.equal(/7[–-]14\s*hari/i.test(combined), false);
  assert.equal(/550\.666/.test(combined), false);
  assert.ok(OBJECTION_ANSWERS.length >= 4);
});

test("Ketentuan, Help, Banner, and Landing texts remain consistent with system rules", () => {
  const filesToCheck = [
    "src/app/ketentuan/page.tsx",
    "src/app/help/page.tsx",
    "src/app/marketing/page.tsx",
    "src/components/DashboardBannerSlider.tsx",
    "src/components/LandingParallax.tsx",
    "src/lib/marketing-materials.ts",
  ];
  for (const rel of filesToCheck) {
    const content = fs.readFileSync(path.join(process.cwd(), rel), "utf8");
    assert.equal(
      /550\.666|7[–-]14\s*hari|2 referral baru|diverifikasi secara manual/i.test(
        content
      ),
      false,
      `Outdated wording found in ${rel}`
    );
  }

  const ketentuan = fs.readFileSync(
    path.join(process.cwd(), "src/app/ketentuan/page.tsx"),
    "utf8"
  );
  assert.match(ketentuan, /Rp5\.000/);
  assert.match(ketentuan, /Rp2\.000\.000/);
  assert.match(ketentuan, /QRIS/i);
  assert.match(ketentuan, /24 jam/);

  const help = fs.readFileSync(
    path.join(process.cwd(), "src/app/help/page.tsx"),
    "utf8"
  );
  assert.match(help, /Rp5\.000/);
  assert.match(help, /Rp2\.000\.000/);
  assert.match(help, /minimal 2 referral langsung aktif pada siklus berjalan/);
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
