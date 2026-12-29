import assert from "node:assert/strict";
import test from "node:test";
import {
  classifyTaskPriority,
  formatPriorityLabelId,
  formatQueueAgeId,
} from "../src/lib/admin-tasks.ts";

test("formatQueueAgeId memformat umur antrean ke Bahasa Indonesia", () => {
  const now = Date.parse("2026-12-30T12:00:00.000Z");
  assert.equal(formatQueueAgeId(null, now), "-");
  assert.equal(formatQueueAgeId("2026-12-30T11:45:00.000Z", now), "15 menit lalu");
  assert.equal(formatQueueAgeId("2026-12-30T09:00:00.000Z", now), "3 jam lalu");
  assert.equal(formatQueueAgeId("2026-12-28T12:00:00.000Z", now), "2 hari lalu");
});

test("classifyTaskPriority mengklasifikasikan Tinggi >= 6 jam / forceHigh dan Normal saat kosong", () => {
  const now = Date.parse("2026-12-30T12:00:00.000Z");
  assert.equal(classifyTaskPriority({ count: 0, nowMs: now }).priority, "NORMAL");
  assert.equal(
    classifyTaskPriority({
      count: 2,
      oldestIso: "2026-12-30T10:00:00.000Z",
      nowMs: now,
    }).priority,
    "SEDANG"
  );
  assert.equal(
    classifyTaskPriority({
      count: 2,
      oldestIso: "2026-12-30T05:00:00.000Z",
      nowMs: now,
    }).priority,
    "TINGGI"
  );
  assert.equal(formatPriorityLabelId("TINGGI"), "Prioritas Tinggi");
  assert.equal(formatPriorityLabelId("SEDANG"), "Prioritas Sedang");
  assert.equal(formatPriorityLabelId("NORMAL"), "Normal");
});
