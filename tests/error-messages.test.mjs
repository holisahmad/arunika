import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  normalizeUserErrorMessage,
  SETTING_KEY_LABELS,
} from "../src/lib/error-messages.ts";

function walkFiles(dir, ext) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walkFiles(full, ext));
    } else if (entry.name.endsWith(ext)) {
      out.push(full);
    }
  }
  return out;
}

test("normalizeUserErrorMessage translates raw English/HTTP errors to natural Indonesian", () => {
  assert.match(normalizeUserErrorMessage("Unauthorized"), /Sesi Anda telah berakhir/i);
  assert.match(normalizeUserErrorMessage("Forbidden"), /tidak memiliki izin/i);
  assert.match(normalizeUserErrorMessage("Invalid path"), /Lokasi berkas tidak valid/i);
  assert.match(normalizeUserErrorMessage("Invalid file name"), /Nama berkas tidak valid/i);
  assert.match(normalizeUserErrorMessage("Not found"), /tidak ditemukan/i);
  assert.match(normalizeUserErrorMessage("Failed to fetch"), /Koneksi ke server terputus/i);
});

test("normalizeUserErrorMessage replaces raw setting keys, technical jargon, and stack traces", () => {
  const settingErr = normalizeUserErrorMessage("Gagal menyimpan WD_FEE_PERCENT.");
  assert.ok(!settingErr.includes("WD_FEE_PERCENT"));
  assert.ok(settingErr.includes(SETTING_KEY_LABELS.WD_FEE_PERCENT));

  const techErr = normalizeUserErrorMessage("Akun disuspend karena freeze.");
  assert.doesNotMatch(techErr, /\bdisuspend\b|\bfreeze\b/i);
  assert.match(techErr, /ditangguhkan/i);
  assert.match(techErr, /pembekuan/i);

  const stackErr = normalizeUserErrorMessage(
    "Error: PrismaClient failed at foo (src/lib/x.ts:10:2)",
    "Gagal memproses data."
  );
  assert.equal(stackErr, "Gagal memproses data.");
  assert.equal(normalizeUserErrorMessage("", "Fallback aman."), "Fallback aman.");
});

test("API routes do not return raw English Unauthorized/Forbidden/Invalid path/Not found errors", () => {
  const apiFiles = walkFiles(path.resolve("src/app/api"), ".ts");
  const forbiddenApiStrings = [
    'error: "Unauthorized"',
    'error: "Forbidden"',
    'error: "Invalid path"',
    'error: "Invalid file name"',
    'error: "Not found"',
  ];

  for (const file of apiFiles) {
    const content = fs.readFileSync(file, "utf8");
    for (const pattern of forbiddenApiStrings) {
      assert.equal(
        content.includes(pattern),
        false,
        `Raw English API error ${pattern} found in ${file}`
      );
    }
  }
});

test("Corporate & eBook UI pages do not emit generic or raw-key toasts", () => {
  const corp = fs.readFileSync(path.resolve("src/app/corporate/page.tsx"), "utf8");
  assert.equal(corp.includes("Gagal menyimpan ${key}"), false);
  assert.equal(corp.includes("Pengaturan ${key} diubah"), false);

  const ebooks = fs.readFileSync(
    path.resolve("src/app/corporate/ebooks/page.tsx"),
    "utf8"
  );
  assert.equal(ebooks.includes('"Aksi gagal dijalankan."'), false);
  assert.equal(ebooks.includes('"Status aktif eBook diperbarui."'), false);
});
