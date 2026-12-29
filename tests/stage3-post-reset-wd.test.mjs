import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { execFileSync, execSync } from "node:child_process";
import { PrismaClient } from "@prisma/client";
import { computeFinanceReconciliation } from "../src/lib/finance-helpers.ts";

test("Regression: Stage 3 completed with 4 refs + auto-reset unlocks CYCLE WD after 5th referral & approves cleanly", async () => {
  const dbName = `arunika_reg_s3_${Date.now()}`;
  const baseUrl = new URL(
    process.env.DATABASE_URL ||
      "postgresql://postgres:postgres@127.0.0.1:5436/arunika"
  );
  const testUrl = new URL(baseUrl.toString());
  testUrl.pathname = `/${dbName}`;
  const testDbUrl = testUrl.toString();

  const rootPrisma = new PrismaClient();
  await rootPrisma.$executeRawUnsafe(`DROP DATABASE IF EXISTS ${dbName}`);
  await rootPrisma.$executeRawUnsafe(`CREATE DATABASE ${dbName}`);

  try {
    const schemaSql = execSync(
      "npx prisma migrate diff --from-empty --to-schema-datamodel prisma/schema.prisma --script",
      { encoding: "utf8" }
    );
    const isoPrisma = new PrismaClient({
      datasources: { db: { url: testDbUrl } },
    });
    for (const stmt of schemaSql
      .split(/;\s*\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean)) {
      await isoPrisma.$executeRawUnsafe(stmt);
    }
    await isoPrisma.$disconnect();

    const prismaUrl = pathToFileURL(path.resolve("src/lib/prisma.ts")).href;
    const matrixUrl = pathToFileURL(path.resolve("src/lib/matrix-engine.ts")).href;
    const walletUrl = pathToFileURL(path.resolve("src/lib/wallet-service.ts")).href;

    const childScript = `
      import assert from "node:assert/strict";
      import { prisma } from ${JSON.stringify(prismaUrl)};
      import { approveDepositAndPlaceSlot } from ${JSON.stringify(matrixUrl)};
      import { requestWithdrawal, reviewWithdrawal } from ${JSON.stringify(walletUrl)};

      const company = await prisma.user.create({
        data: { username: "reg_comp", email: "c@reg.local", fullName: "Comp", waNumber: "628199000001", city: "Jakarta", role: "COMPANY_MAIN", referralCode: "RC1", passwordHash: "h", wallet: { create: {} } },
      });
      const dev = await prisma.user.create({
        data: { username: "reg_dev", email: "d@reg.local", fullName: "Dev", waNumber: "628199000002", city: "Jakarta", role: "DEVELOPER", referralCode: "RD1", passwordHash: "h", wallet: { create: {} } },
      });
      const admin = await prisma.user.create({
        data: { username: "reg_adm", email: "a@reg.local", fullName: "Adm", waNumber: "628199000003", city: "Jakarta", role: "ADMIN_MEMBER", referralCode: "RA1", passwordHash: "h", wallet: { create: {} } },
      });
      const member = await prisma.user.create({
        data: {
          username: "reg_mem", email: "m@reg.local", fullName: "Mem", waNumber: "628199000004", city: "Surabaya", role: "MEMBER", referralCode: "RM1", passwordHash: "h",
          wallet: { create: { cycleWithdrawableBalance: 12500000 } },
          bankAccount: { create: { bankName: "BCA", accountNumber: "1231231234", accountHolderName: "Mem", isLocked: true, lockedAt: new Date() } },
        },
      });
      const ref5 = await prisma.user.create({
        data: {
          username: "reg_ref5", email: "r5@reg.local", fullName: "Ref5", waNumber: "628199000005", city: "Surabaya", role: "MEMBER", referralCode: "RR5", referredById: member.id, passwordHash: "h",
          wallet: { create: {} },
          cycles: { create: { cycleNumber: 1, status: "REGISTERED_UNPAID", currentStage: 0 } },
        },
      });

      await prisma.matrixCycle.createMany({
        data: [
          { userId: member.id, cycleNumber: 1, status: "STAGE_3_COMPLETED", currentStage: 3, stage1RefCount: 4, stage2RefCount: 4, stage3RefCount: 4, completedAt: new Date() },
          { userId: member.id, cycleNumber: 2, status: "RESET_AWAITING_DEPOSIT", currentStage: 0 },
        ],
      });

      await assert.rejects(() => requestWithdrawal(member.id, "CYCLE", 1000000), /minimal 5 referral Tahap 1/);

      const dep = await prisma.deposit.create({
        data: { userId: ref5.id, cycleNumber: 1, baseAmount: 500000, activationFee: 50000, uniqueCode: 444, totalAmount: 550444, paymentMethod: "TRANSFER_MANUAL", proofImageUrl: "/api/deposits/proof/reg.webp", status: "PENDING" },
      });
      await approveDepositAndPlaceSlot(dep.id, admin.id);
      await assert.rejects(() => approveDepositAndPlaceSlot(dep.id, admin.id));

      const prevCycle = await prisma.matrixCycle.findUnique({ where: { userId_cycleNumber: { userId: member.id, cycleNumber: 1 } } });
      assert.equal(prevCycle?.stage3RefCount, 5);

      const wd = await requestWithdrawal(member.id, "CYCLE", 1000000);
      assert.equal(wd.feeAmount, 100000);
      assert.equal(wd.netAmount, 900000);

      await reviewWithdrawal(wd.id, admin.id, "APPROVED");
      const devWallet = await prisma.wallet.findUnique({ where: { userId: dev.id } });
      // 444 (unique code) + 20,000 (20% of 100,000 WD fee)
      assert.equal(devWallet?.developerBalance, 20444);
      await prisma.$disconnect();
    `;

    const tmpFile = path.join(os.tmpdir(), `arunika-reg-s3-${Date.now()}.mts`);
    fs.writeFileSync(tmpFile, childScript, "utf8");
    try {
      execFileSync(
        process.execPath,
        [path.resolve("node_modules/tsx/dist/cli.mjs"), tmpFile],
        {
          env: { ...process.env, DATABASE_URL: testDbUrl },
          stdio: "inherit",
        }
      );
    } finally {
      fs.rmSync(tmpFile, { force: true });
    }
  } finally {
    await rootPrisma.$executeRawUnsafe(
      `DROP DATABASE IF EXISTS ${dbName} WITH (FORCE)`
    );
    await rootPrisma.$disconnect();
  }
});

test("Regression: Finance reconciliation counts UNIQUE_CODE_POOL & DEVELOPER_FEE into balanced wallet vs ledger", () => {
  const src = fs.readFileSync(
    path.join(process.cwd(), "src/app/api/corporate/finance/route.ts"),
    "utf8"
  );
  assert.match(src, /UNIQUE_CODE_POOL/);
  assert.match(src, /DEVELOPER_FEE/);
  assert.match(src, /DEVELOPER_BACKFILL_INITIAL/);

  // Simulasi: Deposit 550.444 (500k + 50k aktivasi + 444 kode unik) + WD 1.000.000 (fee 100k -> 80k company, 20k dev)
  const rec = computeFinanceReconciliation({
    depositApprovedTotal: 550_444,
    depositBaseTotal: 500_000,
    depositActivationTotal: 50_000,
    depositUniqueCodeTotal: 444,
    wdApprovedGross: 1_000_000,
    wdApprovedFee: 100_000,
    wdApprovedNet: 900_000,
    wdCompanySharePct: 80,
    walletSumTotal: 11_570_444, // 11.5M member + 50k cons + 20,444 dev
    ledgerNetSumTotal: 11_570_444,
    negativeWalletCount: 0,
  });
  assert.equal(rec.isBalanced, true);
  assert.equal(rec.statusLabel, "Seimbang");
  assert.equal(rec.walletVsLedgerDiff, 0);
});
