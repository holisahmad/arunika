import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  formatCycleStatusLabel,
  formatDepositStatusLabel,
  formatLedgerBucketLabel,
  formatPaymentMethodLabel,
  formatRoleLabel,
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
