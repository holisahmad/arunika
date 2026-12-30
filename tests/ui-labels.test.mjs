import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  formatCycleStatusLabel,
  formatDateTimeId,
  formatDepositStatusLabel,
  formatLedgerBucketLabel,
  formatNumberId,
  formatPaymentMethodLabel,
  formatRoleLabel,
  formatRupiahSafe,
  formatSystemControlLabel,
  formatTicketCategoryLabel,
  formatTicketPriorityLabel,
  formatTicketStatusLabel,
  formatWithdrawalSourceLabel,
  formatWithdrawalStatusLabel,
} from "../src/lib/ui-labels.ts";

test("ui-labels translates all known roles, cycle statuses, deposit/WD statuses, sources, buckets, tickets & controls into Indonesian", () => {
  assert.equal(formatRoleLabel("COMPANY_MAIN"), "Akun Utama Perusahaan");
  assert.equal(formatRoleLabel("ADMIN_MEMBER"), "Admin Layanan Member");
  assert.equal(formatRoleLabel("CONSULTANT"), "Konsultan");
  assert.equal(formatRoleLabel("DEVELOPER"), "Pengembang Sistem");
  assert.equal(formatRoleLabel("MEMBER"), "Member");

  assert.equal(formatCycleStatusLabel("STAGE_1_ACTIVE"), "Siklus Tahap 1 Aktif");
  assert.equal(
    formatCycleStatusLabel("RESET_AWAITING_DEPOSIT"),
    "Reset Menunggu Deposit Ulang"
  );

  assert.equal(formatDepositStatusLabel("PENDING"), "Menunggu Verifikasi");
  assert.equal(formatWithdrawalStatusLabel("APPROVED"), "Disetujui");
  assert.equal(formatWithdrawalSourceLabel("CYCLE"), "Saldo Siklus");
  assert.equal(formatPaymentMethodLabel("TRANSFER_MANUAL"), "Transfer Bank Manual");
  assert.equal(formatLedgerBucketLabel("DEVELOPER_FEE"), "Biaya Pengembang");
  assert.equal(formatTicketStatusLabel("PENDING_MEMBER"), "Menunggu member");
  assert.equal(formatTicketCategoryLabel("BANK_LOCK"), "Kunci Rekening");
  assert.equal(formatTicketPriorityLabel("URGENT"), "Mendesak");
  assert.match(formatSystemControlLabel("FREEZE_ALL"), /Mode Pemeliharaan/i);
});

test("ui-labels never returns raw unknown enum strings as fallback", () => {
  assert.equal(formatRoleLabel("UNKNOWN_ROLE"), "Pengguna");
  assert.equal(
    formatCycleStatusLabel("UNKNOWN_CYCLE"),
    "Status Siklus Tidak Dikenal"
  );
  assert.equal(formatDepositStatusLabel("UNKNOWN_DEP"), "Status Deposit");
  assert.equal(formatWithdrawalStatusLabel("UNKNOWN_WD"), "Status Penarikan");
  assert.equal(formatWithdrawalSourceLabel("UNKNOWN_SRC"), "Sumber Saldo");
  assert.equal(formatLedgerBucketLabel("UNKNOWN_BUCKET"), "Mutasi Saldo");
  assert.equal(formatTicketStatusLabel("UNKNOWN_TKT"), "Status Tiket");
});

function walkTsxFiles(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walkTsxFiles(full));
    } else if (entry.isFile() && entry.name.endsWith(".tsx")) {
      out.push(full);
    }
  }
  return out;
}

test("UI TSX files do not render raw enum interpolations in JSX text", () => {
  const tsxFiles = [
    ...walkTsxFiles(path.resolve("src/app")),
    ...walkTsxFiles(path.resolve("src/components")),
  ];

  const forbiddenPatterns = [
    /\{member\.role\}/,
    /\{cycle\.status\}/,
    /\{d\.status\}/,
    /\{w\.status\}/,
    /\{w\.sourceType\}/,
    />\s*\{s\.status\}\s*</,
    />\s*\{role\}\s*</,
    />[^<{]*\bFREEZE_ALL\b[^<}]*</,
    /Ketik\s+FREEZE_ALL/,
  ];

  for (const file of tsxFiles) {
    const content = fs.readFileSync(file, "utf8");
    for (const pattern of forbiddenPatterns) {
      assert.equal(
        pattern.test(content),
        false,
        `Forbidden raw enum pattern ${pattern} found in ${file}`
      );
    }
  }
});

test("formatRupiahSafe handles NaN, undefined, null, Infinity safely and promo uses totalEstimatedCost", () => {
  assert.equal(formatRupiahSafe(undefined), "Rp0");
  assert.equal(formatRupiahSafe(null), "Rp0");
  assert.equal(formatRupiahSafe(Number.NaN), "Rp0");
  assert.equal(formatRupiahSafe(Number.POSITIVE_INFINITY), "Rp0");
  assert.equal(formatRupiahSafe(555000), "Rp555.000");
  assert.equal(formatRupiahSafe(-125000), "-Rp125.000");

  assert.equal(formatNumberId(Number.NaN), "0");
  assert.equal(formatNumberId(1250), "1.250");
  assert.equal(formatDateTimeId(null), "—");
  assert.equal(formatDateTimeId("invalid-date"), "—");
  assert.notEqual(formatDateTimeId("2026-12-30T08:00:00.000Z"), "—");

  const moneyText = fs.readFileSync(path.resolve("src/components/ui/MoneyText.tsx"), "utf8");
  assert.match(moneyText, /formatRupiahSafe/);

  const promoPage = fs.readFileSync(path.resolve("src/app/corporate/promo/page.tsx"), "utf8");
  assert.equal(promoPage.includes("requestedEstimatedCost"), false);
  assert.match(promoPage, /budget\.totalEstimatedCost/);

  const wdProofApi = fs.readFileSync(
    path.resolve("src/app/api/withdrawals/proof/[file]/route.ts"),
    "utf8"
  );
  assert.match(wdProofApi, /status:\s*401/);
  assert.match(wdProofApi, /status:\s*403/);
  assert.match(wdProofApi, /userId:\s*session\.userId/);

  const seedScript = fs.readFileSync(path.resolve("scripts/seed.mjs"), "utf8");
  assert.match(seedScript, /mustChangePassword:\s*forcePasswordChange/);
  const simScript = fs.readFileSync(path.resolve("scripts/simulate-operations.mjs"), "utf8");
  assert.match(simScript, /NODE_ENV === "production"/);

  // Pastikan manifest PWA dinamis memakai BRAND_CONFIG dan tidak ada teks user-facing hardcoded Arunika di file teraudit
  assert.equal(fs.existsSync(path.resolve("public/manifest.webmanifest")), false);
  assert.equal(fs.existsSync(path.resolve("src/app/manifest.ts")), true);
  for (const rel of [
    "src/app/ebooks/page.tsx",
    "src/app/marketing/page.tsx",
    "src/app/preview/[token]/page.tsx",
    "src/components/PreviewReaderClient.tsx",
    "src/lib/member-onboarding.ts",
    "src/lib/admin-assistance.ts",
    "src/lib/ticket-helpers.ts",
    "src/app/api/withdrawals/route.ts",
    "src/app/api/withdrawals/[id]/review/route.ts",
  ]) {
    const content = fs.readFileSync(path.resolve(rel), "utf8");
    assert.equal(
      /\b(Arunika|ARUNIKA)\b/.test(content.replace(/ArunikaLogo|og-arunika/g, "")),
      false,
      `${rel} masih mengandung teks user-facing Arunika/ARUNIKA`
    );
  }
});
