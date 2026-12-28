import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  STARTER_MAX_COUNT,
  STARTER_WINDOW_DAYS,
  clampProgressPage,
} from "../src/lib/ebook-starter.ts";
import { MATRIX_CONSTANTS } from "../src/lib/matrix-math.ts";

test("clampProgressPage clamps out-of-range pages to [1..totalPages] and computes percent", () => {
  assert.deepEqual(clampProgressPage(0, 50), { page: 1, percent: 2 });
  assert.deepEqual(clampProgressPage(-5, 50), { page: 1, percent: 2 });
  assert.deepEqual(clampProgressPage(25, 50), { page: 25, percent: 50 });
  assert.deepEqual(clampProgressPage(999, 50), { page: 50, percent: 100 });
  assert.deepEqual(clampProgressPage(10, 0), { page: 1, percent: 100 });
});

test("Starter & Phase quota constants match specification", () => {
  assert.equal(STARTER_MAX_COUNT, 2);
  assert.equal(STARTER_WINDOW_DAYS, 30);
  assert.deepEqual(MATRIX_CONSTANTS.EBOOK_QUOTA_BY_PHASE, {
    1: 20,
    2: 30,
    3: 50,
  });
});

test("Phase 5 security & read-only GET invariants across ebook endpoints", () => {
  const starterSrc = fs.readFileSync(
    path.resolve("src/lib/ebook-starter.ts"),
    "utf8"
  );
  assert.ok(starterSrc.includes("REGISTERED_UNPAID"));

  const ebooksSrc = fs.readFileSync(
    path.resolve("src/app/api/ebooks/route.ts"),
    "utf8"
  );
  assert.equal(ebooksSrc.includes("ensureDefaultStarterEbooks"), false);
  assert.ok(ebooksSrc.includes("UPLOAD_EBOOK"));

  const detailSrc = fs.readFileSync(
    path.resolve("src/app/api/ebooks/[id]/route.ts"),
    "utf8"
  );
  assert.ok(detailSrc.includes("SET_EBOOK_STARTER"));
  assert.ok(detailSrc.includes("FOR UPDATE"));

  const pagesSrc = fs.readFileSync(
    path.resolve("src/app/api/ebooks/[id]/pages/[page]/route.ts"),
    "utf8"
  );
  assert.ok(pagesSrc.includes("pageNum > manifest.pageCount"));
  assert.ok(pagesSrc.includes("!ebook.isActive"));

  const coverSrc = fs.readFileSync(
    path.resolve("src/app/api/ebooks/[id]/cover/route.ts"),
    "utf8"
  );
  assert.ok(coverSrc.includes("!ebook.isActive"));

  const progSrc = fs.readFileSync(
    path.resolve("src/app/api/ebooks/[id]/read-progress/route.ts"),
    "utf8"
  );
  assert.ok(progSrc.includes("session.impersonatorId"));

  const streamSrc = fs.readFileSync(
    path.resolve("src/app/api/ebooks/[id]/stream/route.ts"),
    "utf8"
  );
  assert.ok(streamSrc.includes("ADMIN_VIEW_EBOOK_PDF"));
});
