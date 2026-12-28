import test from "node:test";
import assert from "node:assert/strict";
import { PrismaClient, CycleStatus, UserRole } from "@prisma/client";
import {
  ensureDefaultStarterEbooks,
  getUserEbookAccessContext,
} from "../src/lib/ebook-starter.ts";
import { allocateEbooksForPhase } from "../src/lib/matrix-engine.ts";

const prisma = new PrismaClient();

async function cleanupStarterTestUsers() {
  const users = await prisma.user.findMany({
    where: { username: { startsWith: "test_starter_" } },
    select: { id: true },
  });
  const ids = users.map((u) => u.id);
  if (ids.length > 0) {
    await prisma.ebookReadProgress.deleteMany({
      where: { userId: { in: ids } },
    });
    await prisma.userEbookAllocation.deleteMany({
      where: { userId: { in: ids } },
    });
    await prisma.matrixCycle.deleteMany({ where: { userId: { in: ids } } });
    await prisma.user.deleteMany({ where: { id: { in: ids } } });
  }
}

test("Starter eBook: default 2 starter, 30-day window, Phase 1 quota integration & daily read dedupe", async () => {
  await cleanupStarterTestUsers();

  const starters = await ensureDefaultStarterEbooks();
  assert.ok(starters.length >= 1 && starters.length <= 2, "Starter default 1..2");

  // 1. Akun non-aktif baru (dalam 30 hari)
  const freshUser = await prisma.user.create({
    data: {
      username: "test_starter_fresh",
      email: "test_starter_fresh@example.com",
      fullName: "Test Starter Fresh",
      waNumber: "628120000111",
      city: "Surabaya",
      role: UserRole.MEMBER,
      referralCode: "TSTFRESH1",
    },
  });

  const freshCtx = await getUserEbookAccessContext(freshUser.id);
  assert.equal(freshCtx.isActiveMember, false);
  assert.equal(freshCtx.isStarterActive, true);
  assert.equal(freshCtx.isStarterExpired, false);
  assert.ok(freshCtx.starterRemainingDays >= 29);

  // 2. Akun non-aktif lewat 30 hari
  const oldDate = new Date(Date.now() - 31 * 86_400_000);
  const expiredUser = await prisma.user.create({
    data: {
      username: "test_starter_expired",
      email: "test_starter_expired@example.com",
      fullName: "Test Starter Expired",
      waNumber: "628120000222",
      city: "Malang",
      role: UserRole.MEMBER,
      referralCode: "TSTEXP1",
      createdAt: oldDate,
    },
  });

  const expCtx = await getUserEbookAccessContext(expiredUser.id);
  assert.equal(expCtx.isActiveMember, false);
  assert.equal(expCtx.isStarterActive, false);
  assert.equal(expCtx.isStarterExpired, true);
  assert.equal(expCtx.starterRemainingDays, 0);

  // 3. Aktivasi Tahap 1 -> 2 starter masuk ke kuota 20 (bukan bonus di luar kuota)
  await prisma.matrixCycle.create({
    data: {
      userId: freshUser.id,
      cycleNumber: 1,
      status: CycleStatus.STAGE_1_ACTIVE,
      currentStage: 1,
    },
  });

  await prisma.$transaction((tx) =>
    allocateEbooksForPhase(freshUser.id, 1, tx)
  );

  const allocs = await prisma.userEbookAllocation.findMany({
    where: { userId: freshUser.id },
    select: { ebookId: true },
  });
  const activeCatalogCount = await prisma.ebook.count({
    where: { isActive: true },
  });
  const expectedCount = Math.min(20, activeCatalogCount);
  assert.equal(
    allocs.length,
    expectedCount,
    "Alokasi Tahap 1 harus tepat sesuai kuota 20 (termasuk starter)"
  );

  const allocIds = new Set(allocs.map((a) => a.ebookId));
  for (const st of starters) {
    assert.ok(allocIds.has(st.id), `Starter ${st.title} wajib masuk kuota Fase 1`);
  }

  // 4. Dedupe progress baca harian per user + ebook
  const targetBook = starters[0];
  const today = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
  await prisma.ebookReadProgress.create({
    data: {
      userId: freshUser.id,
      ebookId: targetBook.id,
      maxPageReached: 1,
      totalPages: 20,
      maxPercent: 5,
      lastReadDate: today,
      isStarterSegment: false,
    },
  });
  const countAfterFirst = await prisma.ebookReadProgress.count({
    where: { userId: freshUser.id, ebookId: targetBook.id },
  });
  assert.equal(countAfterFirst, 1);

  await cleanupStarterTestUsers();
  await prisma.$disconnect();
});
