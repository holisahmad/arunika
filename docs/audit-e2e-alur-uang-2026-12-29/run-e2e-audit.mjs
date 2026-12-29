import fs from "node:fs";
import path from "node:path";
import { execSync, spawn } from "node:child_process";
import { createRequire } from "node:module";

const require = createRequire("d:/project-code/www/arunika/package.json");
const { PrismaClient } = require("@prisma/client");
const { SignJWT } = require("jose");
const bcrypt = require("bcryptjs");
const sharp = require("sharp");

const EVIDENCE_PATH =
  "d:/project-code/www/arunika/docs/audit-e2e-alur-uang-2026-12-29/evidence.json";
const BASE_URL = "http://127.0.0.1:3003";

const baseUrl = new URL(process.env.DATABASE_URL);
const auditUrl = new URL(baseUrl.toString());
auditUrl.pathname = "/arunika_audit_e2e";
const AUDIT_DB_URL = auditUrl.toString();

// 1. Ensure isolated DB exists and has schema
const rootPrisma = new PrismaClient();
await rootPrisma.$executeRawUnsafe("DROP DATABASE IF EXISTS arunika_audit_e2e");
await rootPrisma.$executeRawUnsafe("CREATE DATABASE arunika_audit_e2e");
await rootPrisma.$disconnect();

const schemaSql = execSync(
  "npx prisma migrate diff --from-empty --to-schema-datamodel prisma/schema.prisma --script",
  { encoding: "utf8" }
);

const auditPrisma = new PrismaClient({
  datasources: { db: { url: AUDIT_DB_URL } },
});

// Split SQL statements safely (Prisma migrate diff outputs semicolon-delimited DDL)
const statements = schemaSql
  .split(/;\s*\r?\n/)
  .map((s) => s.trim())
  .filter(Boolean);
for (const stmt of statements) {
  await auditPrisma.$executeRawUnsafe(stmt);
}

// 2. Start isolated Next.js server on port 3003 pointing to arunika_audit_e2e
const serverProc = spawn(
  "node",
  ["node_modules/next/dist/bin/next", "start", "-p", "3003", "-H", "127.0.0.1"],
  {
    cwd: "d:/project-code/www/arunika",
    env: { ...process.env, DATABASE_URL: AUDIT_DB_URL },
    stdio: "ignore",
    detached: false,
  }
);

for (let i = 0; i < 40; i++) {
  await new Promise((r) => setTimeout(r, 300));
  try {
    const r = await fetch(`${BASE_URL}/api/auth/me`);
    if (r.ok) break;
  } catch {}
}

async function signCookie(user) {
  const secret = new TextEncoder().encode(process.env.JWT_SECRET);
  return new SignJWT({
    userId: user.id,
    role: user.role,
    username: user.username,
    sessionVersion: user.sessionVersion ?? 1,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("2h")
    .sign(secret);
}

async function api(urlPath, { method = "GET", cookie = "", jsonBody, formData } = {}) {
  const headers = {};
  if (cookie) headers["Cookie"] = `arunika_session=${cookie}`;
  if (jsonBody !== undefined) headers["Content-Type"] = "application/json";
  const res = await fetch(`${BASE_URL}${urlPath}`, {
    method,
    headers,
    body: jsonBody !== undefined ? JSON.stringify(jsonBody) : formData,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, ok: res.ok, data };
}

const evidence = {
  scenarios: {},
  reconciliation: [],
  concurrency: {},
  errors: [],
};

try {
  // Seed corporate users + settings in isolated DB
  const pwHash = await bcrypt.hash("AuditPass!2026", 10);
  const corpDefs = [
    { username: "perusahaan", email: "corp@audit.local", fullName: "Akun Utama Perusahaan", waNumber: "628110000001", city: "Jakarta", role: "COMPANY_MAIN", referralCode: "CORP-MAIN" },
    { username: "adminmember", email: "admin@audit.local", fullName: "Admin Layanan Member", waNumber: "628110000002", city: "Jakarta", role: "ADMIN_MEMBER", referralCode: "CORP-ADMIN" },
    { username: "konsultan", email: "konsultan@audit.local", fullName: "Konsultan Resmi", waNumber: "628110000003", city: "Bandung", role: "CONSULTANT", referralCode: "CORP-KONSULTAN" },
    { username: "developer", email: "dev@audit.local", fullName: "Pengembang Sistem", waNumber: "628110000004", city: "Surabaya", role: "DEVELOPER", referralCode: "CORP-DEV" },
  ];
  const corp = {};
  for (const u of corpDefs) {
    corp[u.username] = await auditPrisma.user.create({
      data: { ...u, passwordHash: pwHash, wallet: { create: {} } },
    });
  }
  const settings = [
    ["APP_NAME", "ARUNIKA"],
    ["FREEZE_ALL", "false"],
    ["FREEZE_REGISTER", "false"],
    ["FREEZE_DEPOSIT", "false"],
    ["FREEZE_WD", "false"],
    ["WD_FEE_PERCENT", "10"],
    ["WD_COMPANY_SHARE_PERCENT", "80"],
    ["WD_DEVELOPER_SHARE_PERCENT", "20"],
    ["COMPANY_BANK_NAME", "BCA"],
    ["COMPANY_BANK_ACCOUNT", "1122334455"],
    ["COMPANY_BANK_HOLDER", "PT ARUNIKA AUDIT"],
  ];
  for (const [key, value] of settings) {
    await auditPrisma.systemSetting.create({ data: { key, value } });
  }

  const webpBuf = await sharp({
    create: { width: 100, height: 100, channels: 3, background: { r: 220, g: 38, b: 38 } },
  }).webp().toBuffer();

  const adminCookie = await signCookie(corp.adminmember);
  const devCookie = await signCookie(corp.developer);
  const konsCookie = await signCookie(corp.konsultan);
  const compCookie = await signCookie(corp.perusahaan);

  async function registerAndDepositApprove(username, referralCode, approve = true) {
    const reg = await api("/api/auth/register", {
      method: "POST",
      jsonBody: {
        username,
        email: `${username}@audit.local`,
        password: "AuditPass!2026",
        fullName: `Member ${username}`,
        waNumber: `0812${String(Math.floor(10000000 + Math.random() * 89999999))}`,
        city: "Surabaya",
        referralCode,
        agreed: true,
      },
    });
    if (!reg.ok) {
      throw new Error(`Register failed for ${username}: ${reg.status} ${JSON.stringify(reg.data)}`);
    }
    const user = await auditPrisma.user.findUniqueOrThrow({ where: { username } });
    const cookie = await signCookie(user);
    const inv1 = await api("/api/deposits/invoice", { cookie });
    const inv2 = await api("/api/deposits/invoice", { cookie }); // verify stability
    const fd = new FormData();
    fd.append("proof", new File([webpBuf], "bukti.webp", { type: "image/webp" }));
    fd.append("uniqueCode", String(inv1.data.invoice.uniqueCode));
    fd.append("paymentMethod", "TRANSFER_MANUAL");
    const depRes = await api("/api/deposits", { method: "POST", cookie, formData: fd });
    let reviewRes = null;
    if (approve) {
      reviewRes = await api(`/api/deposits/${depRes.data.deposit.id}/review`, {
        method: "POST",
        cookie: adminCookie,
        jsonBody: { action: "APPROVED" },
      });
    }
    return { user, cookie, reg, inv1, inv2, depRes, reviewRes };
  }

  // SKENARIO 1 & 3: referrer1 (root) + 5 members (member_01..member_05) to trigger Stage 1 -> Stage 2
  const root = await registerAndDepositApprove("referrer1", "CORP-DEV", true);
  const m1 = await registerAndDepositApprove("member_01", root.user.referralCode, true);

  // Concurrent double-approve test on m1's already-approved deposit
  const [dupApp1, dupApp2] = await Promise.all([
    api(`/api/deposits/${m1.depRes.data.deposit.id}/review`, {
      method: "POST", cookie: adminCookie, jsonBody: { action: "APPROVED" },
    }),
    api(`/api/deposits/${m1.depRes.data.deposit.id}/review`, {
      method: "POST", cookie: adminCookie, jsonBody: { action: "APPROVED" },
    }),
  ]);
  evidence.concurrency.doubleApproveDeposit = {
    status1: dupApp1.status, err1: dupApp1.data.error,
    status2: dupApp2.status, err2: dupApp2.data.error,
  };

  // Fill remaining 4 slots under root (member_02..member_05)
  const m2 = await registerAndDepositApprove("member_02", root.user.referralCode, true);
  const m3 = await registerAndDepositApprove("member_03", root.user.referralCode, true);
  const m4 = await registerAndDepositApprove("member_04", root.user.referralCode, true);
  const m5 = await registerAndDepositApprove("member_05", root.user.referralCode, true);

  const rootAfterStage1 = await auditPrisma.user.findUniqueOrThrow({
    where: { id: root.user.id },
    include: { wallet: true, cycles: { orderBy: { cycleNumber: "desc" }, take: 1 } },
  });

  evidence.scenarios.s1_referral_and_deposit_approve = {
    invoiceStable: m1.inv1.data.invoice.uniqueCode === m1.inv2.data.invoice.uniqueCode,
    m1UniqueCode: m1.inv1.data.invoice.uniqueCode,
    m1TotalAmount: m1.inv1.data.invoice.totalAmount,
    m1DepositStatus: m1.reviewRes.data.status,
    rootReferralBalanceAfter5Refs: rootAfterStage1.wallet.referralBalance, // 5 * 100k = 500k
  };
  evidence.scenarios.s3_stage1_completion_and_locked = {
    rootCycleStatus: rootAfterStage1.cycles[0].status,
    rootCurrentStage: rootAfterStage1.cycles[0].currentStage,
    rootCycleWithdrawable: rootAfterStage1.wallet.cycleWithdrawableBalance, // 1,000,000
    rootLockedStageBalance: rootAfterStage1.wallet.lockedStageBalance, // 1,000,000
  };

  // SKENARIO 2: Deposit Reject
  const mReject = await registerAndDepositApprove("m_reject", root.user.referralCode, false);
  const rejectDepRes = await api(`/api/deposits/${mReject.depRes.data.deposit.id}/review`, {
    method: "POST",
    cookie: adminCookie,
    jsonBody: { action: "REJECTED", rejectReason: "Nominal tidak sesuai kode unik audit" },
  });
  const mRejectDash = await api("/api/member/dashboard", { cookie: mReject.cookie });
  const mRejectNewInv = await api("/api/deposits/invoice", { cookie: mReject.cookie });
  evidence.scenarios.s2_deposit_reject = {
    rejectStatus: rejectDepRes.status,
    depositStatusAfter: mRejectDash.data.deposits?.[0]?.status,
    rejectReasonVisible: mRejectDash.data.deposits?.[0]?.rejectReason,
    canCreateNewInvoice: mRejectNewInv.status === 200,
  };

  // SKENARIO 4: WD Member Referral & Cycle (unlocked bank fail -> lock -> reject refund -> approve + concurrent)
  const wdNoBank = await api("/api/withdrawals", {
    method: "POST", cookie: root.cookie, jsonBody: { sourceType: "REFERRAL", grossAmount: 50000 },
  });
  const lockRootBank = await api("/api/bank-account", {
    method: "PUT", cookie: root.cookie,
    jsonBody: { bankName: "BCA", accountNumber: "9988776655", accountHolderName: "Referrer Satu", lockNow: true },
  });
  const wdRefReq = await api("/api/withdrawals", {
    method: "POST", cookie: root.cookie, jsonBody: { sourceType: "REFERRAL", grossAmount: 50000 },
  });
  const wdRefReject = await api(`/api/withdrawals/${wdRefReq.data.withdrawal.id}/review`, {
    method: "POST", cookie: adminCookie, jsonBody: { action: "REJECTED", rejectReason: "Uji audit tolak WD" },
  });
  const wdCycReq = await api("/api/withdrawals", {
    method: "POST", cookie: root.cookie, jsonBody: { sourceType: "CYCLE", grossAmount: 500000 },
  });
  const [wdCycApp1, wdCycApp2] = await Promise.all([
    api(`/api/withdrawals/${wdCycReq.data.withdrawal.id}/review`, {
      method: "POST", cookie: adminCookie, jsonBody: { action: "APPROVED" },
    }),
    api(`/api/withdrawals/${wdCycReq.data.withdrawal.id}/review`, {
      method: "POST", cookie: adminCookie, jsonBody: { action: "APPROVED" },
    }),
  ]);
  // Concurrent two WDs exceeding remaining referral balance (500k)
  const [raceWd1, raceWd2] = await Promise.all([
    api("/api/withdrawals", { method: "POST", cookie: root.cookie, jsonBody: { sourceType: "REFERRAL", grossAmount: 300000 } }),
    api("/api/withdrawals", { method: "POST", cookie: root.cookie, jsonBody: { sourceType: "REFERRAL", grossAmount: 300000 } }),
  ]);
  // Reject the winning race WD so root referralBalance stays clean for ledger check
  const winningRaceWd = raceWd1.ok ? raceWd1.data.withdrawal : raceWd2.ok ? raceWd2.data.withdrawal : null;
  if (winningRaceWd) {
    await api(`/api/withdrawals/${winningRaceWd.id}/review`, {
      method: "POST", cookie: adminCookie, jsonBody: { action: "REJECTED", rejectReason: "Bersihkan uji race" },
    });
  }

  evidence.scenarios.s4_member_wd = {
    noBankStatus: wdNoBank.status,
    lockBankOk: lockRootBank.ok,
    refRejectStatus: wdRefReject.status,
    cycApproveFee: wdCycReq.data.withdrawal.feeAmount,
    cycApproveNet: wdCycReq.data.withdrawal.netAmount,
  };
  evidence.concurrency.doubleApproveWd = {
    s1: wdCycApp1.status, s2: wdCycApp2.status,
  };
  evidence.concurrency.doubleExceedingWd = {
    okCount: [raceWd1.ok, raceWd2.ok].filter(Boolean).length,
    s1: raceWd1.status, s2: raceWd2.status,
  };

  // SKENARIO 5: WD Konsultan
  await api("/api/bank-account", {
    method: "PUT", cookie: konsCookie,
    jsonBody: { bankName: "Mandiri", accountNumber: "1234567890", accountHolderName: "Konsultan Audit", lockNow: true },
  });
  const konsBelowMin = await api("/api/withdrawals", {
    method: "POST", cookie: konsCookie, jsonBody: { sourceType: "CONSULTANT", grossAmount: 20000 },
  });
  const konsWd1 = await api("/api/withdrawals", {
    method: "POST", cookie: konsCookie, jsonBody: { sourceType: "CONSULTANT", grossAmount: 50000 },
  });
  await api(`/api/withdrawals/${konsWd1.data.withdrawal.id}/review`, {
    method: "POST", cookie: adminCookie, jsonBody: { action: "REJECTED", rejectReason: "Uji audit tolak konsultan" },
  });
  const konsWd2 = await api("/api/withdrawals", {
    method: "POST", cookie: konsCookie, jsonBody: { sourceType: "CONSULTANT", grossAmount: 200000 },
  });
  const konsApp2 = await api(`/api/withdrawals/${konsWd2.data.withdrawal.id}/review`, {
    method: "POST", cookie: adminCookie, jsonBody: { action: "APPROVED" },
  });
  evidence.scenarios.s5_consultant_wd = {
    belowMinStatus: konsBelowMin.status,
    belowMinErr: konsBelowMin.data.error,
    approvedFee: konsWd2.data.withdrawal.feeAmount,
    approvedNet: konsWd2.data.withdrawal.netAmount,
    approveStatus: konsApp2.status,
  };

  // SKENARIO 6: WD Saldo Pengembang (role guard + fee 0% + reject + approve)
  const memberTriesDev = await api("/api/withdrawals", {
    method: "POST", cookie: root.cookie, jsonBody: { sourceType: "DEVELOPER", grossAmount: 10000 },
  });
  const konsTriesDev = await api("/api/withdrawals", {
    method: "POST", cookie: konsCookie, jsonBody: { sourceType: "DEVELOPER", grossAmount: 10000 },
  });
  await api("/api/bank-account", {
    method: "PUT", cookie: devCookie,
    jsonBody: { bankName: "BNI", accountNumber: "5544332211", accountHolderName: "Pengembang Audit", lockNow: true },
  });
  const devWd1 = await api("/api/withdrawals", {
    method: "POST", cookie: devCookie, jsonBody: { sourceType: "DEVELOPER", grossAmount: 10000 },
  });
  if (!devWd1.ok) {
    throw new Error(`devWd1 failed: ${devWd1.status} ${JSON.stringify(devWd1.data)}`);
  }
  await api(`/api/withdrawals/${devWd1.data.withdrawal.id}/review`, {
    method: "POST", cookie: adminCookie, jsonBody: { action: "REJECTED", rejectReason: "Uji audit tolak dev" },
  });
  const devWd2 = await api("/api/withdrawals", {
    method: "POST", cookie: devCookie, jsonBody: { sourceType: "DEVELOPER", grossAmount: 10000 },
  });
  if (!devWd2.ok) {
    throw new Error(`devWd2 failed: ${devWd2.status} ${JSON.stringify(devWd2.data)}`);
  }
  const devApp2 = await api(`/api/withdrawals/${devWd2.data.withdrawal.id}/review`, {
    method: "POST", cookie: adminCookie, jsonBody: { action: "APPROVED" },
  });
  const devDash = await api("/api/member/dashboard", { cookie: devCookie });
  const compOverview = await api("/api/corporate/overview", { cookie: compCookie });
  const devOverview = await api("/api/corporate/overview", { cookie: devCookie });

  evidence.scenarios.s6_developer_balance_wd = {
    memberTriesDevStatus: memberTriesDev.status,
    konsTriesDevStatus: konsTriesDev.status,
    feePercent: devWd2.data.withdrawal.feePercent,
    feeAmount: devWd2.data.withdrawal.feeAmount,
    netAmount: devWd2.data.withdrawal.netAmount,
    approveStatus: devApp2.status,
    devDashboardBreakdown: devDash.data.developerBreakdown,
    devDashboardWallet: devDash.data.wallet,
    companyOverviewKeys: Object.keys(compOverview.data),
    devOverviewMetrics: devOverview.data.developerMetrics,
  };

  // SKENARIO 7: Chat lintas role (public reply vs internal note with ?ticketId=)
  const tFd = new FormData();
  tFd.append("category", "WITHDRAWAL");
  tFd.append("subject", "Audit Tiket Lintas Role");
  tFd.append("message", "Mohon cek pencairan WD audit.");
  const tCreate = await api("/api/tickets", { method: "POST", cookie: root.cookie, formData: tFd });
  const tid = tCreate.data.ticket.id;

  const cInt = new FormData();
  cInt.append("ticketId", tid);
  cInt.append("message", "INTERNAL_AUDIT_ONLY_SECRET");
  cInt.append("isInternal", "true");
  await api("/api/chat", { method: "POST", cookie: adminCookie, formData: cInt });

  const cPub = new FormData();
  cPub.append("ticketId", tid);
  cPub.append("message", "Balasan publik admin audit sudah terkirim.");
  cPub.append("isInternal", "false");
  await api("/api/chat", { method: "POST", cookie: adminCookie, formData: cPub });

  const memberChat = await api(`/api/chat?ticketId=${encodeURIComponent(tid)}`, { cookie: root.cookie });
  const rawChat = JSON.stringify(memberChat.data);
  evidence.scenarios.s7_cross_role_chat = {
    ticketId: tid,
    seesPublicReply: rawChat.includes("Balasan publik admin audit sudah terkirim."),
    leaksInternalNote: rawChat.includes("INTERNAL_AUDIT_ONLY_SECRET"),
  };

  // SKENARIO 8: Full Ledger Reconciliation across all users
  const allUsers = await auditPrisma.user.findMany({
    include: {
      wallet: true,
      ledgerEntries: true,
      withdrawals: true,
    },
    orderBy: { createdAt: "asc" },
  });

  for (const u of allUsers) {
    const ledgerByBucket = {};
    for (const l of u.ledgerEntries) {
      ledgerByBucket[l.bucket] = (ledgerByBucket[l.bucket] || 0) + l.amount;
    }
    const pendingWd = u.withdrawals
      .filter((w) => w.status === "PENDING")
      .reduce((s, w) => s + w.grossAmount, 0);
    const approvedWd = u.withdrawals
      .filter((w) => w.status === "APPROVED")
      .reduce((s, w) => s + w.grossAmount, 0);

    const w = u.wallet;
    const negativeField =
      (w?.referralBalance ?? 0) < 0 ||
      (w?.cycleWithdrawableBalance ?? 0) < 0 ||
      (w?.lockedStageBalance ?? 0) < 0 ||
      (w?.consultantBalance ?? 0) < 0 ||
      (w?.developerBalance ?? 0) < 0;

    // For DEVELOPER, developerBalance = UNIQUE_CODE_POOL + DEVELOPER_FEE - approvedDevWd - pendingDevWd
    let devReconcileDiff = null;
    if (u.role === "DEVELOPER") {
      const devIn = (ledgerByBucket.UNIQUE_CODE_POOL || 0) + (ledgerByBucket.DEVELOPER_FEE || 0);
      const devOut = u.withdrawals
        .filter((x) => x.sourceType === "DEVELOPER" && (x.status === "APPROVED" || x.status === "PENDING"))
        .reduce((s, x) => s + x.grossAmount, 0);
      devReconcileDiff = (w?.developerBalance ?? 0) - (devIn - devOut);
    }

    evidence.reconciliation.push({
      username: u.username,
      role: u.role,
      referralBalance: w?.referralBalance ?? 0,
      cycleWithdrawableBalance: w?.cycleWithdrawableBalance ?? 0,
      lockedStageBalance: w?.lockedStageBalance ?? 0,
      consultantBalance: w?.consultantBalance ?? 0,
      developerBalance: w?.developerBalance ?? 0,
      totalWithdrawn: w?.totalWithdrawn ?? 0,
      approvedWdSum: approvedWd,
      pendingWdSum: pendingWd,
      ledgerByBucket,
      negativeField,
      devReconcileDiff,
    });
  }

  fs.writeFileSync(EVIDENCE_PATH, JSON.stringify(evidence, null, 2));
  console.log("E2E_MONEY_AUDIT_DONE");
} finally {
  try { serverProc.kill(); } catch {}
  await auditPrisma.$disconnect();
  const cleanupPrisma = new PrismaClient();
  await cleanupPrisma.$executeRawUnsafe("DROP DATABASE IF EXISTS arunika_audit_e2e");
  await cleanupPrisma.$disconnect();
}
