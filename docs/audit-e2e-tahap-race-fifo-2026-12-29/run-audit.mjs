import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { spawn, execSync } from "node:child_process";

const require = createRequire("d:/project-code/www/arunika/package.json");
const { PrismaClient } = require("@prisma/client");
const bcrypt = require("bcryptjs");
const { SignJWT } = require("jose");

const EVIDENCE_PATH = path.resolve(
  "docs/audit-e2e-tahap-race-fifo-2026-12-29/evidence.json"
);
const DB_NAME = "arunika_audit_tahap_race";
const baseUrl = new URL(
  process.env.DATABASE_URL || "postgresql://postgres:postgres@127.0.0.1:5436/arunika"
);
const auditUrl = new URL(baseUrl.toString());
auditUrl.pathname = `/${DB_NAME}`;
const TEST_DB_URL = auditUrl.toString();
const PORT = 3014;
const BASE_URL = `http://127.0.0.1:${PORT}`;

const setupPrisma = new PrismaClient();
await setupPrisma.$executeRawUnsafe(`DROP DATABASE IF EXISTS ${DB_NAME}`);
await setupPrisma.$executeRawUnsafe(`CREATE DATABASE ${DB_NAME}`);
await setupPrisma.$disconnect();

const schemaSql = execSync(
  "npx prisma migrate diff --from-empty --to-schema-datamodel prisma/schema.prisma --script",
  { encoding: "utf8" }
);

const prisma = new PrismaClient({ datasources: { db: { url: TEST_DB_URL } } });
for (const stmt of schemaSql.split(/;\s*\r?\n/).map((s) => s.trim()).filter(Boolean)) {
  await prisma.$executeRawUnsafe(stmt);
}

const secret = new TextEncoder().encode(
  process.env.JWT_SECRET && process.env.JWT_SECRET.length >= 32
    ? process.env.JWT_SECRET
    : "arunika-dev-secret-change-in-production-64-chars-minimum-0123456789abcdef"
);

async function signCookie(user) {
  return new SignJWT({
    userId: user.id,
    role: user.role,
    username: user.username,
    sessionVersion: user.sessionVersion ?? 0,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("2h")
    .sign(secret);
}

// Minimal valid 1x1 WebP binary for deposit proof upload
const TINY_WEBP = Buffer.from(
  "UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA",
  "base64"
);

let serverProc;

async function submitAndApproveDeposit(memberUser, adminCookie, uniqueCode) {
  const memberCookie = await signCookie(memberUser);
  const fd = new FormData();
  fd.append("proof", new Blob([TINY_WEBP], { type: "image/webp" }), "bukti.webp");
  fd.append("uniqueCode", String(uniqueCode));
  fd.append("paymentMethod", "TRANSFER_MANUAL");

  const postRes = await fetch(`${BASE_URL}/api/deposits`, {
    method: "POST",
    headers: { Cookie: `arunika_session=${memberCookie}` },
    body: fd,
  });
  const postJson = await postRes.json();
  if (!postRes.ok) {
    throw new Error(`POST /api/deposits failed (${postRes.status}): ${JSON.stringify(postJson)}`);
  }

  const revRes = await fetch(`${BASE_URL}/api/deposits/${postJson.deposit.id}/review`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: `arunika_session=${adminCookie}`,
    },
    body: JSON.stringify({ action: "APPROVED" }),
  });
  const revJson = await revRes.json();
  if (!revRes.ok) {
    throw new Error(`POST /api/deposits/${postJson.deposit.id}/review failed (${revRes.status}): ${JSON.stringify(revJson)}`);
  }
  return { postStatus: postRes.status, reviewStatus: revRes.status, revJson, depositId: postJson.deposit.id };
}

try {
  const pwHash = await bcrypt.hash("AuditPass123!", 10);

  // Create 50 active eBooks (2 starter)
  for (let i = 1; i <= 50; i++) {
    await prisma.ebook.create({
      data: {
        title: `eBook Audit ${i}`,
        synopsis: `Sinopsis materi ${i}`,
        filePath: `storage/ebooks/audit-${i}.pdf`,
        coverWebpUrl: "/images/ebook-placeholder.webp",
        isActive: true,
        isStarter: i <= 2,
      },
    });
  }

  const companyMain = await prisma.user.create({
    data: {
      username: "aud_company",
      email: "aud_company@local",
      fullName: "Perusahaan Audit",
      waNumber: "628150000001",
      city: "Jakarta",
      role: "COMPANY_MAIN",
      referralCode: "AUD-COMP",
      passwordHash: pwHash,
      wallet: { create: {} },
    },
  });
  const admin = await prisma.user.create({
    data: {
      username: "aud_admin",
      email: "aud_admin@local",
      fullName: "Admin Audit",
      waNumber: "628150000002",
      city: "Jakarta",
      role: "ADMIN_MEMBER",
      referralCode: "AUD-ADM",
      passwordHash: pwHash,
      wallet: { create: {} },
    },
  });
  const consultant = await prisma.user.create({
    data: {
      username: "aud_consultant",
      email: "aud_cons@local",
      fullName: "Konsultan Audit",
      waNumber: "628150000003",
      city: "Surabaya",
      role: "CONSULTANT",
      referralCode: "AUD-CONS",
      passwordHash: pwHash,
      wallet: { create: {} },
    },
  });
  const developer = await prisma.user.create({
    data: {
      username: "aud_developer",
      email: "aud_dev@local",
      fullName: "Developer Audit",
      waNumber: "628150000004",
      city: "Bandung",
      role: "DEVELOPER",
      referralCode: "AUD-DEV",
      passwordHash: pwHash,
      wallet: { create: {} },
    },
  });

  // --- SCENARIO 1 SETUP: Member A in Stage 2 with 4 Stage 2 children & 1 Stage 2 ref (needs 2) ---
  const memberA = await prisma.user.create({
    data: {
      username: "aud_member_a",
      email: "aud_a@local",
      fullName: "Member A Tahap 2",
      waNumber: "628150000010",
      city: "Surabaya",
      role: "MEMBER",
      referralCode: "AUD-MA",
      passwordHash: pwHash,
      wallet: {
        create: {
          cycleWithdrawableBalance: 500000,
          lockedStageBalance: 500000,
        },
      },
      bankAccount: {
        create: {
          bankName: "BCA",
          accountNumber: "1112223334",
          accountHolderName: "Member A Tahap 2",
          isLocked: true,
          lockedAt: new Date(),
        },
      },
    },
  });
  await prisma.ledgerTransaction.createMany({
    data: [
      {
        userId: memberA.id,
        type: "STAGE_1_QUALIFIED_WITHDRAWABLE",
        bucket: "CYCLE_WITHDRAWABLE",
        amount: 500000,
        description: "Seed Tahap 1 siap WD",
      },
      {
        userId: memberA.id,
        type: "STAGE_1_LOCKED_UPGRADE",
        bucket: "LOCKED_STAGE",
        amount: 500000,
        description: "Seed Tahap 1 terkunci",
      },
    ],
  });
  const cycleA = await prisma.matrixCycle.create({
    data: {
      userId: memberA.id,
      cycleNumber: 1,
      status: "STAGE_2_ACTIVE",
      currentStage: 2,
      stage1RefCount: 1,
      stage2RefCount: 1,
    },
  });
  const slotA2 = await prisma.matrixSlot.create({
    data: {
      userId: memberA.id,
      cycleId: cycleA.id,
      stage: 2,
      qualifiedAt: new Date(Date.now() - 100000),
      childrenCount: 4,
      isFull: false,
    },
  });
  for (let i = 1; i <= 4; i++) {
    const ch = await prisma.user.create({
      data: {
        username: `aud_a_ch2_${i}`,
        email: `a_ch2_${i}@local`,
        fullName: `Child 2.${i}`,
        waNumber: `62815000010${i}`,
        city: "Malang",
        role: "MEMBER",
        referralCode: `AUD-A2-${i}`,
        passwordHash: pwHash,
        wallet: { create: {} },
      },
    });
    const chCyc = await prisma.matrixCycle.create({
      data: { userId: ch.id, cycleNumber: 1, status: "STAGE_2_ACTIVE", currentStage: 2, stage1RefCount: 1 },
    });
    await prisma.matrixSlot.create({
      data: { userId: ch.id, cycleId: chCyc.id, stage: 2, parentSlotId: slotA2.id },
    });
  }

  // 5th Stage 2 child is currently in Stage 1 with 4 children & 1 ref; 1 deposit will graduate it to Stage 2 under Member A!
  const child2_5 = await prisma.user.create({
    data: {
      username: "aud_a_ch2_5",
      email: "a_ch2_5@local",
      fullName: "Child 2.5",
      waNumber: "628150000105",
      city: "Sidoarjo",
      role: "MEMBER",
      referralCode: "AUD-A2-5",
      passwordHash: pwHash,
      wallet: { create: {} },
    },
  });
  const cyc2_5 = await prisma.matrixCycle.create({
    data: { userId: child2_5.id, cycleNumber: 1, status: "STAGE_1_ACTIVE", currentStage: 1, stage1RefCount: 1 },
  });
  const slot2_5_s1 = await prisma.matrixSlot.create({
    data: { userId: child2_5.id, cycleId: cyc2_5.id, stage: 1, qualifiedAt: new Date(Date.now() - 200000), childrenCount: 4, isFull: false },
  });
  for (let i = 1; i <= 4; i++) {
    const u = await prisma.user.create({
      data: {
        username: `aud_c25_s1_${i}`,
        email: `c25_s1_${i}@local`,
        fullName: `Sub ${i}`,
        waNumber: `62815000020${i}`,
        city: "Gresik",
        role: "MEMBER",
        referralCode: `AUD-C25-${i}`,
        passwordHash: pwHash,
        wallet: { create: {} },
      },
    });
    const uc = await prisma.matrixCycle.create({
      data: { userId: u.id, cycleNumber: 1, status: "STAGE_1_ACTIVE", currentStage: 1 },
    });
    await prisma.matrixSlot.create({
      data: { userId: u.id, cycleId: uc.id, stage: 1, parentSlotId: slot2_5_s1.id, isFull: true },
    });
  }

  // Two unpaid referrals for Scenario 1
  const refA_trigger = await prisma.user.create({
    data: {
      username: "aud_ref_a_trig",
      email: "ref_a_trig@local",
      fullName: "Trigger S1->S2",
      waNumber: "628150000211",
      city: "Surabaya",
      role: "MEMBER",
      referralCode: "AUD-RAT",
      passwordHash: pwHash,
      wallet: { create: {} },
      cycles: { create: { cycleNumber: 1, status: "REGISTERED_UNPAID", currentStage: 0 } },
    },
  });
  const refA_second = await prisma.user.create({
    data: {
      username: "aud_ref_a_2",
      email: "ref_a_2@local",
      fullName: "Referral Ke-2 Member A",
      waNumber: "628150000212",
      city: "Surabaya",
      role: "MEMBER",
      referralCode: "AUD-RA2",
      referredById: memberA.id,
      passwordHash: pwHash,
      wallet: { create: {} },
      cycles: { create: { cycleNumber: 1, status: "REGISTERED_UNPAID", currentStage: 0 } },
    },
  });

  // Start isolated server
  serverProc = spawn("node", ["node_modules/next/dist/bin/next", "start", "-p", String(PORT), "-H", "127.0.0.1"], {
    env: { ...process.env, DATABASE_URL: TEST_DB_URL, PORT: String(PORT) },
    stdio: "ignore",
  });
  for (let i = 0; i < 40; i++) {
    await new Promise((r) => setTimeout(r, 350));
    try {
      const r = await fetch(`${BASE_URL}/api/auth/me`);
      if (r.ok) break;
    } catch {}
  }

  const adminCookie = await signCookie(admin);
  const memberACookie = await signCookie(memberA);

  // --- EXECUTE SCENARIO 1 ---
  await submitAndApproveDeposit(refA_trigger, adminCookie, 101);
  const aAfter5Slots = await prisma.matrixCycle.findUnique({ where: { id: cycleA.id } });
  const aWalletAfter5Slots = await prisma.wallet.findUnique({ where: { userId: memberA.id } });
  const aEbooksBeforeRef2 = await prisma.userEbookAllocation.count({ where: { userId: memberA.id } });

  // Now approve Member A's 2nd referral -> triggers Stage 2 -> Stage 3 upgrade!
  await submitAndApproveDeposit(refA_second, adminCookie, 102);
  const aAfterRef2 = await prisma.matrixCycle.findUnique({ where: { id: cycleA.id } });
  const aWalletAfterRef2 = await prisma.wallet.findUnique({ where: { userId: memberA.id } });
  const aEbooksAfterRef2 = await prisma.userEbookAllocation.count({ where: { userId: memberA.id } });
  const aDashRes = await fetch(`${BASE_URL}/api/member/dashboard`, {
    headers: { Cookie: `arunika_session=${memberACookie}` },
  }).then((r) => r.json());

  // --- SCENARIO 2 SETUP: Member B in Stage 3 with 4 Stage 3 children & 4 Stage 3 referrals ---
  const memberB = await prisma.user.create({
    data: {
      username: "aud_member_b",
      email: "aud_b@local",
      fullName: "Member B Tahap 3",
      waNumber: "628150000300",
      city: "Bandung",
      role: "MEMBER",
      referralCode: "AUD-MB",
      passwordHash: pwHash,
      wallet: {
        create: {
          cycleWithdrawableBalance: 3000000,
          lockedStageBalance: 3000000,
        },
      },
      bankAccount: {
        create: {
          bankName: "Mandiri",
          accountNumber: "5556667778",
          accountHolderName: "Member B Tahap 3",
          isLocked: true,
          lockedAt: new Date(),
        },
      },
    },
  });
  await prisma.ledgerTransaction.createMany({
    data: [
      { userId: memberB.id, type: "STAGE_1_QUALIFIED_WITHDRAWABLE", bucket: "CYCLE_WITHDRAWABLE", amount: 500000, description: "Seed S1" },
      { userId: memberB.id, type: "STAGE_1_LOCKED_UPGRADE", bucket: "LOCKED_STAGE", amount: 500000, description: "Seed S1 lock" },
      { userId: memberB.id, type: "STAGE_2_QUALIFIED_WITHDRAWABLE", bucket: "CYCLE_WITHDRAWABLE", amount: 2500000, description: "Seed S2" },
      { userId: memberB.id, type: "STAGE_2_LOCKED_UPGRADE", bucket: "LOCKED_STAGE", amount: 2500000, description: "Seed S2 lock" },
    ],
  });
  const cycleB = await prisma.matrixCycle.create({
    data: {
      userId: memberB.id,
      cycleNumber: 1,
      status: "STAGE_3_ACTIVE",
      currentStage: 3,
      stage1RefCount: 4,
      stage2RefCount: 4,
      stage3RefCount: 4, // Deliberately 4 (< 5) to test WD rejection & post-reset ref bug!
    },
  });
  const slotB3 = await prisma.matrixSlot.create({
    data: {
      userId: memberB.id,
      cycleId: cycleB.id,
      stage: 3,
      qualifiedAt: new Date(Date.now() - 100000),
      childrenCount: 4,
      isFull: false,
    },
  });
  for (let i = 1; i <= 4; i++) {
    const ch = await prisma.user.create({
      data: {
        username: `aud_b_ch3_${i}`,
        email: `b_ch3_${i}@local`,
        fullName: `B Child 3.${i}`,
        waNumber: `62815000031${i}`,
        city: "Bandung",
        role: "MEMBER",
        referralCode: `AUD-B3-${i}`,
        passwordHash: pwHash,
        wallet: { create: {} },
      },
    });
    const chCyc = await prisma.matrixCycle.create({
      data: { userId: ch.id, cycleNumber: 1, status: "STAGE_3_ACTIVE", currentStage: 3, stage1RefCount: 2, stage2RefCount: 2 },
    });
    await prisma.matrixSlot.create({
      data: { userId: ch.id, cycleId: chCyc.id, stage: 3, parentSlotId: slotB3.id },
    });
  }

  // Graduate 5th Stage 3 child from Stage 2 -> Stage 3 via Stage 1->2->3 trigger
  // Make sure slotA2 is already full, so next Stage 2->3 graduates go to slotB3!
  const child3_5 = await prisma.user.create({
    data: {
      username: "aud_b_ch3_5",
      email: "b_ch3_5@local",
      fullName: "B Child 3.5",
      waNumber: "628150000315",
      city: "Cimahi",
      role: "MEMBER",
      referralCode: "AUD-B3-5",
      passwordHash: pwHash,
      wallet: { create: {} },
    },
  });
  const cycB3_5 = await prisma.matrixCycle.create({
    data: { userId: child3_5.id, cycleNumber: 1, status: "STAGE_2_ACTIVE", currentStage: 2, stage1RefCount: 2, stage2RefCount: 2 },
  });
  const slotB3_5_s2 = await prisma.matrixSlot.create({
    data: { userId: child3_5.id, cycleId: cycB3_5.id, stage: 2, qualifiedAt: new Date(Date.now() - 200000), childrenCount: 4, isFull: false },
  });
  for (let i = 1; i <= 4; i++) {
    const u = await prisma.user.create({
      data: {
        username: `aud_b35_s2_${i}`,
        email: `b35_s2_${i}@local`,
        fullName: `B Sub ${i}`,
        waNumber: `62815000032${i}`,
        city: "Garut",
        role: "MEMBER",
        referralCode: `AUD-B35-${i}`,
        passwordHash: pwHash,
        wallet: { create: {} },
      },
    });
    const uc = await prisma.matrixCycle.create({
      data: { userId: u.id, cycleNumber: 1, status: "STAGE_2_ACTIVE", currentStage: 2, stage1RefCount: 1 },
    });
    await prisma.matrixSlot.create({
      data: { userId: u.id, cycleId: uc.id, stage: 2, parentSlotId: slotB3_5_s2.id, isFull: true },
    });
  }
  const childB_s1 = await prisma.user.create({
    data: {
      username: "aud_b_s1_grad",
      email: "b_s1_grad@local",
      fullName: "Grad S1->S2",
      waNumber: "628150000330",
      city: "Tasik",
      role: "MEMBER",
      referralCode: "AUD-BS1G",
      passwordHash: pwHash,
      wallet: { create: {} },
    },
  });
  const cycBs1 = await prisma.matrixCycle.create({
    data: { userId: childB_s1.id, cycleNumber: 1, status: "STAGE_1_ACTIVE", currentStage: 1, stage1RefCount: 1 },
  });
  const slotBs1 = await prisma.matrixSlot.create({
    data: { userId: childB_s1.id, cycleId: cycBs1.id, stage: 1, qualifiedAt: new Date(Date.now() - 300000), childrenCount: 4, isFull: false },
  });
  for (let i = 1; i <= 4; i++) {
    const u = await prisma.user.create({
      data: {
        username: `aud_bs1_sub_${i}`,
        email: `bs1_sub_${i}@local`,
        fullName: `BS1 Sub ${i}`,
        waNumber: `62815000034${i}`,
        city: "Bogor",
        role: "MEMBER",
        referralCode: `AUD-BS1-${i}`,
        passwordHash: pwHash,
        wallet: { create: {} },
      },
    });
    const uc = await prisma.matrixCycle.create({
      data: { userId: u.id, cycleNumber: 1, status: "STAGE_1_ACTIVE", currentStage: 1 },
    });
    await prisma.matrixSlot.create({
      data: { userId: u.id, cycleId: uc.id, stage: 1, parentSlotId: slotBs1.id, isFull: true },
    });
  }
  const refB_trig = await prisma.user.create({
    data: {
      username: "aud_ref_b_trig",
      email: "ref_b_trig@local",
      fullName: "Trigger B S3",
      waNumber: "628150000350",
      city: "Bandung",
      role: "MEMBER",
      referralCode: "AUD-RBT",
      passwordHash: pwHash,
      wallet: { create: {} },
      cycles: { create: { cycleNumber: 1, status: "REGISTERED_UNPAID", currentStage: 0 } },
    },
  });

  // Make sure slotB3 is the earliest unfilled Stage 3 slot, slotB3_5_s2 is earliest unfilled Stage 2, and slotBs1 is earliest unfilled Stage 1
  await prisma.matrixSlot.updateMany({ where: { stage: 3, isFull: false, id: { not: slotB3.id } }, data: { isFull: true } });
  await prisma.matrixSlot.updateMany({ where: { stage: 2, isFull: false, id: { not: slotB3_5_s2.id } }, data: { isFull: true } });
  await prisma.matrixSlot.updateMany({ where: { stage: 1, isFull: false, id: { not: slotBs1.id } }, data: { isFull: true } });

  await submitAndApproveDeposit(refB_trig, adminCookie, 201);

  const bCyclesAfterReset = await prisma.matrixCycle.findMany({
    where: { userId: memberB.id },
    orderBy: { cycleNumber: "asc" },
  });
  const bWalletAfterReset = await prisma.wallet.findUnique({ where: { userId: memberB.id } });

  // Attempt WD CYCLE with only 4 Stage 3 referrals -> must be rejected!
  const memberBCookie = await signCookie(memberB);
  const wdBeforeRef5 = await fetch(`${BASE_URL}/api/withdrawals`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: `arunika_session=${memberBCookie}`,
    },
    body: JSON.stringify({ sourceType: "CYCLE", grossAmount: 1000000 }),
  });
  const wdBeforeRef5Json = await wdBeforeRef5.json();

  // Member B gets 5th referral AFTER auto-reset (test whether CYCLE WD unlocks or stays blocked!)
  const refB_fifth = await prisma.user.create({
    data: {
      username: "aud_ref_b_5",
      email: "ref_b_5@local",
      fullName: "Referral Ke-5 Member B",
      waNumber: "628150000355",
      city: "Bandung",
      role: "MEMBER",
      referralCode: "AUD-RB5",
      referredById: memberB.id,
      passwordHash: pwHash,
      wallet: { create: {} },
      cycles: { create: { cycleNumber: 1, status: "REGISTERED_UNPAID", currentStage: 0 } },
    },
  });
  await submitAndApproveDeposit(refB_fifth, adminCookie, 202);

  const devBeforeWd = await prisma.wallet.findUnique({ where: { userId: developer.id } });
  const wdAfterRef5 = await fetch(`${BASE_URL}/api/withdrawals`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: `arunika_session=${memberBCookie}`,
    },
    body: JSON.stringify({ sourceType: "CYCLE", grossAmount: 1000000 }),
  });
  const wdAfterRef5Json = await wdAfterRef5.json();
  let wdReviewStatus = null;
  if (wdAfterRef5.ok && wdAfterRef5Json?.withdrawal?.id) {
    const revWdRes = await fetch(
      `${BASE_URL}/api/withdrawals/${wdAfterRef5Json.withdrawal.id}/review`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `arunika_session=${adminCookie}`,
        },
        body: JSON.stringify({ action: "APPROVED" }),
      }
    );
    wdReviewStatus = revWdRes.status;
  }
  const devAfterWd = await prisma.wallet.findUnique({ where: { userId: developer.id } });
  const bWalletAfterWd = await prisma.wallet.findUnique({ where: { userId: memberB.id } });

  // Also test Member B reactivation deposit (Cycle 2)!
  console.log("DEBUG_B_CYCLES_BEFORE_REACT:", JSON.stringify(bCyclesAfterReset));
  let reactRes;
  try {
    reactRes = await submitAndApproveDeposit(memberB, adminCookie, 203);
  } catch (e) {
    reactRes = { postStatus: 409, reviewStatus: null, error: e.message };
  }
  const bCyclesAfterReact = await prisma.matrixCycle.findMany({
    where: { userId: memberB.id },
    orderBy: { cycleNumber: "asc" },
  });

  // --- SCENARIO 3: Concurrent Race for Last FIFO Slot (3 rounds) ---
  const raceRounds = [];
  for (let round = 1; round <= 3; round++) {
    // Ensure a dedicated earliest unfilled Stage 1 parent with 4 children (1 slot left)
    // Mark any older unfilled Stage 1 slots as full so our target parent is the earliest unfilled!
    await prisma.matrixSlot.updateMany({
      where: { stage: 1, isFull: false },
      data: { isFull: true },
    });

    const raceParent = await prisma.user.create({
      data: {
        username: `aud_race_p_${round}`,
        email: `race_p_${round}@local`,
        fullName: `Race Parent ${round}`,
        waNumber: `6281500004${round}0`,
        city: "Jakarta",
        role: "MEMBER",
        referralCode: `AUD-RP-${round}`,
        passwordHash: pwHash,
        wallet: { create: {} },
      },
    });
    const rpCyc = await prisma.matrixCycle.create({
      data: { userId: raceParent.id, cycleNumber: 1, status: "STAGE_1_ACTIVE", currentStage: 1, stage1RefCount: 1 },
    });
    const rpSlot = await prisma.matrixSlot.create({
      data: {
        userId: raceParent.id,
        cycleId: rpCyc.id,
        stage: 1,
        qualifiedAt: new Date(Date.now() - 500000),
        childrenCount: 4,
        isFull: false,
      },
    });

    const u1 = await prisma.user.create({
      data: {
        username: `aud_race_u1_${round}`,
        email: `race_u1_${round}@local`,
        fullName: `Race U1 ${round}`,
        waNumber: `6281500004${round}1`,
        city: "Jakarta",
        role: "MEMBER",
        referralCode: `AUD-RU1-${round}`,
        passwordHash: pwHash,
        wallet: { create: {} },
        cycles: { create: { cycleNumber: 1, status: "REGISTERED_UNPAID", currentStage: 0 } },
      },
    });
    const u2 = await prisma.user.create({
      data: {
        username: `aud_race_u2_${round}`,
        email: `race_u2_${round}@local`,
        fullName: `Race U2 ${round}`,
        waNumber: `6281500004${round}2`,
        city: "Jakarta",
        role: "MEMBER",
        referralCode: `AUD-RU2-${round}`,
        passwordHash: pwHash,
        wallet: { create: {} },
        cycles: { create: { cycleNumber: 1, status: "REGISTERED_UNPAID", currentStage: 0 } },
      },
    });

    const c1 = await signCookie(u1);
    const c2 = await signCookie(u2);
    const fd1 = new FormData();
    fd1.append("proof", new Blob([TINY_WEBP], { type: "image/webp" }), "b1.webp");
    fd1.append("uniqueCode", String(300 + round * 2));
    fd1.append("paymentMethod", "TRANSFER_MANUAL");
    const fd2 = new FormData();
    fd2.append("proof", new Blob([TINY_WEBP], { type: "image/webp" }), "b2.webp");
    fd2.append("uniqueCode", String(301 + round * 2));
    fd2.append("paymentMethod", "TRANSFER_MANUAL");

    const d1 = await fetch(`${BASE_URL}/api/deposits`, {
      method: "POST",
      headers: { Cookie: `arunika_session=${c1}` },
      body: fd1,
    }).then((r) => r.json());
    const d2 = await fetch(`${BASE_URL}/api/deposits`, {
      method: "POST",
      headers: { Cookie: `arunika_session=${c2}` },
      body: fd2,
    }).then((r) => r.json());

    const [r1, r2] = await Promise.all([
      fetch(`${BASE_URL}/api/deposits/${d1.deposit.id}/review`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: `arunika_session=${adminCookie}` },
        body: JSON.stringify({ action: "APPROVED" }),
      }),
      fetch(`${BASE_URL}/api/deposits/${d2.deposit.id}/review`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: `arunika_session=${adminCookie}` },
        body: JSON.stringify({ action: "APPROVED" }),
      }),
    ]);

    const updatedParent = await prisma.matrixSlot.findUnique({ where: { id: rpSlot.id } });
    const childrenInDb = await prisma.matrixSlot.count({ where: { parentSlotId: rpSlot.id } });
    const parentWallet = await prisma.wallet.findUnique({ where: { userId: raceParent.id } });
    raceRounds.push({
      round,
      status1: r1.status,
      status2: r2.status,
      parentChildrenCount: updatedParent?.childrenCount,
      parentIsFull: updatedParent?.isFull,
      actualChildRows: childrenInDb,
      parentWithdrawable: parentWallet?.cycleWithdrawableBalance,
    });
  }

  // --- SCENARIO 4: RECONCILIATION & ROLE ISOLATION ---
  const [overfullSlots, negWallets, devFin, compFin] = await Promise.all([
    prisma.matrixSlot.count({ where: { childrenCount: { gt: 5 } } }),
    prisma.wallet.count({
      where: {
        OR: [
          { referralBalance: { lt: 0 } },
          { cycleWithdrawableBalance: { lt: 0 } },
          { lockedStageBalance: { lt: 0 } },
          { consultantBalance: { lt: 0 } },
          { developerBalance: { lt: 0 } },
        ],
      },
    }),
    fetch(`${BASE_URL}/api/corporate/finance?period=all&status=ALL`, {
      headers: { Cookie: `arunika_session=${await signCookie(developer)}` },
    }).then((r) => r.json()),
    fetch(`${BASE_URL}/api/corporate/finance?period=all&status=ALL`, {
      headers: { Cookie: `arunika_session=${await signCookie(companyMain)}` },
    }).then((r) => r.json()),
  ]);

  const evidence = {
    scenario1_stage2_to_3: {
      after5Slots: {
        status: aAfter5Slots?.status,
        currentStage: aAfter5Slots?.currentStage,
        withdrawable: aWalletAfter5Slots?.cycleWithdrawableBalance,
        locked: aWalletAfter5Slots?.lockedStageBalance,
        ebooks: aEbooksBeforeRef2,
      },
      after2ndReferral: {
        status: aAfterRef2?.status,
        currentStage: aAfterRef2?.currentStage,
        stage2RefCount: aAfterRef2?.stage2RefCount,
        withdrawable: aWalletAfterRef2?.cycleWithdrawableBalance,
        locked: aWalletAfterRef2?.lockedStageBalance,
        ebooks: aEbooksAfterRef2,
        dashboardStage: aDashRes?.activeCycle?.currentStage,
      },
    },
    scenario2_stage3_reset_and_wd: {
      cyclesAfterReset: bCyclesAfterReset.map((c) => ({
        cycleNumber: c.cycleNumber,
        status: c.status,
        currentStage: c.currentStage,
        stage3RefCount: c.stage3RefCount,
      })),
      walletAfterReset: {
        withdrawable: bWalletAfterReset?.cycleWithdrawableBalance,
        locked: bWalletAfterReset?.lockedStageBalance,
      },
      wdBeforeRef5: { status: wdBeforeRef5.status, error: wdBeforeRef5Json.error },
      wdAfterRef5PostReset: {
        status: wdAfterRef5.status,
        reviewStatus: wdReviewStatus,
        grossAmount: wdAfterRef5Json?.withdrawal?.grossAmount ?? null,
        feeAmount: wdAfterRef5Json?.withdrawal?.feeAmount ?? null,
        netAmount: wdAfterRef5Json?.withdrawal?.netAmount ?? null,
        devBalanceDelta:
          (devAfterWd?.developerBalance ?? 0) - (devBeforeWd?.developerBalance ?? 0),
        memberBWithdrawableAfterWd: bWalletAfterWd?.cycleWithdrawableBalance ?? null,
        error: wdAfterRef5Json.error || null,
      },
      reactivationDeposit: {
        postStatus: reactRes.postStatus,
        reviewStatus: reactRes.reviewStatus,
        cyclesAfterReact: bCyclesAfterReact.map((c) => ({
          cycleNumber: c.cycleNumber,
          status: c.status,
          currentStage: c.currentStage,
        })),
      },
    },
    scenario3_fifo_race: raceRounds,
    scenario4_reconciliation: {
      overfullSlots,
      negativeWallets: negWallets,
      developerReconciliation: devFin.reconciliation,
      companyMainSeesUniqueCode: "depositUniqueCodeTotal" in (compFin.summary || {}),
      companyMainSeesActivation: "depositActivationTotal" in (compFin.summary || {}),
    },
  };

  // --- SCENARIO 5: VISUAL 414x896 & 1440x900 (Dashboard, Wallet, Finance) ---
  const CHROME_PATH = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
  const SHOT_DIR =
    "C:\\Users\\ahmad\\.gemini\\antigravity\\brain\\32dc06ec-92c8-4e6e-8d1f-97076d0aa42f\\scratch\\fix-audit-screenshots";
  const USER_DATA_DIR = "C:\\Temp\\chrome-fix-audit";
  fs.mkdirSync(SHOT_DIR, { recursive: true });
  fs.mkdirSync(USER_DATA_DIR, { recursive: true });

  const chromeProc = spawn(
    CHROME_PATH,
    [
      "--headless=new",
      "--disable-gpu",
      "--no-sandbox",
      "--remote-debugging-port=9239",
      `--user-data-dir=${USER_DATA_DIR}`,
      "about:blank",
    ],
    { stdio: "ignore", detached: true }
  );

  let ws;
  const visualChecks = [];
  try {
    let wsUrl = null;
    for (let i = 0; i < 30; i++) {
      await new Promise((r) => setTimeout(r, 300));
      try {
        const list = await fetch("http://127.0.0.1:9239/json/list").then((r) => r.json());
        const p = list.find((t) => t.type === "page");
        if (p?.webSocketDebuggerUrl) { wsUrl = p.webSocketDebuggerUrl; break; }
      } catch {}
    }
    ws = new WebSocket(wsUrl);
    await new Promise((r) => ws.addEventListener("open", r));
    let mid = 0;
    const pending = new Map();
    ws.addEventListener("message", (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && pending.has(msg.id)) {
        pending.get(msg.id)(msg.result);
        pending.delete(msg.id);
      }
    });
    const send = (method, params = {}) =>
      new Promise((res) => {
        const id = ++mid;
        pending.set(id, res);
        ws.send(JSON.stringify({ id, method, params }));
      });
    const evalExpr = async (expr) => {
      const r = await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true });
      return r.result?.value;
    };
    await send("Page.enable");
    await send("Runtime.enable");
    await send("Network.enable");

    const checkView = async (cookie, route, vp, shotFile) => {
      await send("Network.setCookie", {
        name: "arunika_session",
        value: cookie,
        domain: "127.0.0.1",
        path: "/",
        httpOnly: true,
        sameSite: "Lax",
      });
      await send("Emulation.setDeviceMetricsOverride", {
        width: vp.w,
        height: vp.h,
        deviceScaleFactor: 1,
        mobile: vp.w < 768,
        hasTouch: vp.w < 768,
      });
      await send("Page.navigate", { url: `${BASE_URL}${route}` });
      await new Promise((r) => setTimeout(r, 1200));
      const m = await evalExpr(`({
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
        overflow: document.documentElement.scrollWidth > window.innerWidth,
        hasRawEnum: /\\b(STAGE_1_ACTIVE|STAGE_2_ACTIVE|STAGE_3_COMPLETED|RESET_AWAITING_DEPOSIT|COMPANY_MAIN|ADMIN_MEMBER|DEVELOPER)\\b/.test(document.body.innerText),
      })`);
      if (shotFile) {
        const s = await send("Page.captureScreenshot", { format: "png", fromSurface: true });
        fs.writeFileSync(path.join(SHOT_DIR, shotFile), Buffer.from(s.data, "base64"));
      }
      visualChecks.push({ route, viewport: `${vp.w}x${vp.h}`, ...m });
    };

    const devCookie = await signCookie(developer);
    await checkView(memberBCookie, "/dashboard", { w: 414, h: 896 }, "dashboard-414.png");
    await checkView(memberBCookie, "/dashboard", { w: 1440, h: 900 }, "dashboard-1440.png");
    await checkView(memberBCookie, "/dashboard?tab=wallet", { w: 414, h: 896 }, "wallet-414.png");
    await checkView(memberBCookie, "/dashboard?tab=wallet", { w: 1440, h: 900 }, "wallet-1440.png");
    await checkView(devCookie, "/corporate/finance", { w: 414, h: 896 }, "finance-414.png");
    await checkView(devCookie, "/corporate/finance", { w: 1440, h: 900 }, "finance-1440.png");
  } finally {
    ws?.close();
    try { process.kill(chromeProc.pid); } catch {}
  }

  evidence.scenario5_visual = visualChecks;

  fs.mkdirSync(path.dirname(EVIDENCE_PATH), { recursive: true });
  fs.writeFileSync(EVIDENCE_PATH, JSON.stringify(evidence, null, 2));
  console.log("AUDIT_E2E_TAHAP_RACE_DONE", JSON.stringify(evidence, null, 2));
} finally {
  try {
    if (serverProc?.pid) execSync(`taskkill /PID ${serverProc.pid} /T /F`, { stdio: "ignore" });
  } catch {}
  await prisma.$disconnect();
  const cleanup = new PrismaClient();
  await cleanup.$executeRawUnsafe(`DROP DATABASE IF EXISTS ${DB_NAME} WITH (FORCE)`);
  await cleanup.$disconnect();
}
