import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

test("Fase 1 identitas login: schema & baseline migration expand-and-contract tetap aman", () => {
  const schema = fs.readFileSync(path.resolve("prisma/schema.prisma"), "utf8");
  const baseline = fs.readFileSync(
    path.resolve("prisma/migrations/0001_baseline/migration.sql"),
    "utf8"
  );

  // Kolom lama tetap dipertahankan pada Fase 1 (expand-only)
  assert.match(schema, /username\s+String\s+@unique/);
  assert.match(schema, /email\s+String\s+@unique/);
  assert.match(schema, /googleId\s+String\?\s+@unique/);
  assert.match(schema, /referralCode\s+String\s+@unique/);

  // Kolom baru nullable ditambahkan beserta constraint unik yang diperlukan
  for (const col of [
    "manualLoginId",
    "googleEmail",
    "contactEmail",
    "waVerifiedAt",
    "profileCompletedAt",
    "nameChangedAt",
    "googleLinkedAt",
    "manualLoginCreatedAt",
  ]) {
    assert.ok(schema.includes(col), `schema.prisma harus memiliki kolom ${col}`);
    assert.ok(
      baseline.includes(`"${col}"`),
      `0001_baseline/migration.sql harus memiliki kolom "${col}"`
    );
  }

  assert.match(schema, /manualLoginId\s+String\?\s+@unique/);
  assert.match(schema, /googleEmail\s+String\?\s+@unique/);
  assert.match(baseline, /CREATE UNIQUE INDEX "User_manualLoginId_key"/);
  assert.match(baseline, /CREATE UNIQUE INDEX "User_googleEmail_key"/);
});

test("Fase 1 identitas login: script backfill default dry-run & tidak menebak googleId", () => {
  const backfill = fs.readFileSync(
    path.resolve("scripts/backfill-login-identity.mjs"),
    "utf8"
  );
  assert.match(backfill, /process\.argv\.includes\("--apply"\)/);
  assert.match(backfill, /role:\s*\{\s*not:\s*UserRole\.MEMBER\s*\}/);
  assert.equal(backfill.includes("deleteMany"), false);
  assert.equal(backfill.includes("passwordHash"), false);
  assert.match(backfill, /myfifoglobal\.com/);
});
