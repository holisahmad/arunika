import test from "node:test";
import assert from "node:assert/strict";
import { PrismaClient, UserRole, WithdrawalSource } from "@prisma/client";
import { approveDepositAndPlaceSlot } from "../src/lib/matrix-engine.ts";
import {
  requestWithdrawal,
  updateOrLockBankAccount,
} from "../src/lib/wallet-service.ts";

const prisma = new PrismaClient();
const PREFIX = `it_${Date.now()}`;

async function cleanup() {
  await prisma.user.deleteMany({
    where: { username: { startsWith: "it_" } },
  });
}

test("Integration: FIFO 5-slot spillover, Stage 2 auto-upgrade, Bank Lock & Concurrent WD Race", async () => {
  await cleanup();

  // Isolasi sementara slot terbuka yang berasal dari data seed/simulasi
  const preExistingOpen = await prisma.matrixSlot.findMany({
    where: { isFull: false },
    select: { id: true },
  });
  const preIds = preExistingOpen.map((s) => s.id);
  if (preIds.length > 0) {
    await prisma.matrixSlot.updateMany({
      where: { id: { in: preIds } },
      data: { isFull: true },
    });
  }

  try {

  const reviewer = await prisma.user.findFirstOrThrow({
    where: { role: UserRole.ADMIN_MEMBER },
    select: { id: true },
  });

  // 1. Buat Akun A + 6 Member (M1 direferensikan oleh A)
  const createMember = async (suffix, referredById) =>
    prisma.user.create({
      data: {
        username: `${PREFIX}_${suffix}`,
        email: `${PREFIX}_${suffix}@test.local`,
        fullName: `Test ${suffix}`,
        waNumber: "628123456789",
        city: "Jakarta",
        referralCode: `${PREFIX}_${suffix}`.toUpperCase(),
        referredById,
        wallet: { create: {} },
        cycles: { create: { cycleNumber: 1 } },
      },
    });

  const userA = await createMember("a");
  const m1 = await createMember("m1", userA.id);
  const m2 = await createMember("m2");
  const m3 = await createMember("m3");
  const m4 = await createMember("m4");
  const m5 = await createMember("m5");
  const m6 = await createMember("m6");

  const all = [userA, m1, m2, m3, m4, m5, m6];
  for (let i = 0; i < all.length; i++) {
    const dep = await prisma.deposit.create({
      data: {
        userId: all[i].id,
        cycleNumber: 1,
        uniqueCode: 100 + i,
        totalAmount: 550_100 + i,
        proofImageUrl: "/api/deposits/proof/test.webp",
      },
    });
    await approveDepositAndPlaceSlot(dep.id, reviewer.id);
  }

  // Verifikasi A punya 5 anak di Tahap 1 & sudah Auto-Upgrade ke Tahap 2
  const slotAStage1 = await prisma.matrixSlot.findFirstOrThrow({
    where: { userId: userA.id, stage: 1 },
  });
  assert.equal(slotAStage1.childrenCount, 5);
  assert.equal(slotAStage1.isFull, true);

  const cycleA = await prisma.matrixCycle.findFirstOrThrow({
    where: { userId: userA.id },
  });
  assert.equal(cycleA.currentStage, 2);
  assert.equal(cycleA.status, "STAGE_2_ACTIVE");

  // Verifikasi M6 melimpah ke bawah M1 (bukan double ke A)
  const slotM1 = await prisma.matrixSlot.findFirstOrThrow({
    where: { userId: m1.id, stage: 1 },
  });
  const slotM6 = await prisma.matrixSlot.findFirstOrThrow({
    where: { userId: m6.id, stage: 1 },
  });
  assert.equal(slotM6.parentSlotId, slotM1.id);

  // Verifikasi saldo A: 1jt cycleWithdrawable, 1jt locked, 100rb referral
  const walletA = await prisma.wallet.findUniqueOrThrow({
    where: { userId: userA.id },
  });
  assert.equal(walletA.cycleWithdrawableBalance, 1_000_000);
  assert.equal(walletA.lockedStageBalance, 1_000_000);
  assert.equal(walletA.referralBalance, 100_000);

  // 2. Uji Bank Lock
  await updateOrLockBankAccount(userA.id, {
    bankName: "BCA",
    accountNumber: "1234567890",
    accountHolderName: "Test A",
    lockNow: true,
  });
  await assert.rejects(
    () =>
      updateOrLockBankAccount(userA.id, {
        bankName: "BRI",
        accountNumber: "9999999",
        accountHolderName: "Hacker",
      }),
    /terkunci/
  );

  // 3. Uji Concurrency Race-Condition: 2 WD paralel 1jt pada saldo 1jt
  const wdResults = await Promise.allSettled([
    requestWithdrawal(userA.id, WithdrawalSource.CYCLE, 1_000_000),
    requestWithdrawal(userA.id, WithdrawalSource.CYCLE, 1_000_000),
  ]);
  const succeeded = wdResults.filter((r) => r.status === "fulfilled");
  const failed = wdResults.filter((r) => r.status === "rejected");
  assert.equal(succeeded.length, 1);
  assert.equal(failed.length, 1);

  const walletAfterWd = await prisma.wallet.findUniqueOrThrow({
    where: { userId: userA.id },
  });
  assert.equal(walletAfterWd.cycleWithdrawableBalance, 0);
  } finally {
    await cleanup();
    if (preIds.length > 0) {
      await prisma.matrixSlot.updateMany({
        where: { id: { in: preIds } },
        data: { isFull: false },
      });
    }
    await prisma.$disconnect();
  }
});
