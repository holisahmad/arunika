import fs from "node:fs";
import { execSync, spawn } from "node:child_process";
import { createRequire } from "node:module";

const require = createRequire("d:/project-code/www/arunika/package.json");
const { PrismaClient } = require("@prisma/client");
const { SignJWT } = require("jose");
const bcrypt = require("bcryptjs");
const sharp = require("sharp");

const EVIDENCE_PATH =
  "d:/project-code/www/arunika/docs/audit-keamanan-2026-12-29/security-evidence.json";
const BASE_URL = "http://127.0.0.1:3004";

const baseUrl = new URL(process.env.DATABASE_URL);
const auditUrl = new URL(baseUrl.toString());
auditUrl.pathname = "/arunika_audit_sec";
const AUDIT_DB_URL = auditUrl.toString();

const rootPrisma = new PrismaClient();
await rootPrisma.$executeRawUnsafe("DROP DATABASE IF EXISTS arunika_audit_sec");
await rootPrisma.$executeRawUnsafe("CREATE DATABASE arunika_audit_sec");
await rootPrisma.$disconnect();

const schemaSql = execSync(
  "npx prisma migrate diff --from-empty --to-schema-datamodel prisma/schema.prisma --script",
  { encoding: "utf8" }
);

const auditPrisma = new PrismaClient({
  datasources: { db: { url: AUDIT_DB_URL } },
});
for (const stmt of schemaSql.split(/;\s*\r?\n/).map((s) => s.trim()).filter(Boolean)) {
  await auditPrisma.$executeRawUnsafe(stmt);
}

const serverProc = spawn(
  "node",
  ["node_modules/next/dist/bin/next", "start", "-p", "3004", "-H", "127.0.0.1"],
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

async function signCookie(user, extra = {}) {
  const secret = new TextEncoder().encode(process.env.JWT_SECRET);
  return new SignJWT({
    userId: user.id,
    role: user.role,
    username: user.username,
    sessionVersion: user.sessionVersion ?? 1,
    ...extra,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("2h")
    .sign(secret);
}

async function req(urlPath, { method = "GET", cookie = "", jsonBody, formData, headers: extraHeaders = {} } = {}) {
  const headers = { ...extraHeaders };
  if (cookie) headers["Cookie"] = `arunika_session=${cookie}`;
  if (jsonBody !== undefined) headers["Content-Type"] = "application/json";
  const res = await fetch(`${BASE_URL}${urlPath}`, {
    method,
    headers,
    body: jsonBody !== undefined ? JSON.stringify(jsonBody) : formData,
  });
  const text = await res.text();
  let data = null;
  try { data = JSON.parse(text); } catch { data = text.slice(0, 120); }
  return { status: res.status, ok: res.ok, headers: Object.fromEntries(res.headers.entries()), data };
}

const results = {
  headersCheck: {},
  unauthChecks: {},
  massAssignment: {},
  bruteForceLogin: [],
  sessionInvalidation: {},
  idorChecks: {},
  impersonateRestrictions: {},
  fileAndTraversal: {},
  criticalControlsServer: {},
  roleIsolation: {},
};

try {
  // Seed users in isolated DB
  const pwHash = await bcrypt.hash("SecAuditPass!2026", 10);
  const dev = await auditPrisma.user.create({
    data: { username: "sec_dev", email: "secdev@audit.local", fullName: "Dev Sec", waNumber: "628110000010", city: "Jakarta", role: "DEVELOPER", referralCode: "SEC-DEV", passwordHash: pwHash, wallet: { create: {} } },
  });
  const admin = await auditPrisma.user.create({
    data: { username: "sec_admin", email: "secadmin@audit.local", fullName: "Admin Sec", waNumber: "628110000011", city: "Jakarta", role: "ADMIN_MEMBER", referralCode: "SEC-ADM", passwordHash: pwHash, wallet: { create: {} } },
  });
  const comp = await auditPrisma.user.create({
    data: { username: "sec_comp", email: "seccomp@audit.local", fullName: "Comp Sec", waNumber: "628110000012", city: "Jakarta", role: "COMPANY_MAIN", referralCode: "SEC-CMP", passwordHash: pwHash, wallet: { create: {} } },
  });
  const memberA = await auditPrisma.user.create({
    data: { username: "sec_member_a", email: "seca@audit.local", fullName: "Member A", waNumber: "628110000013", city: "Jakarta", role: "MEMBER", referralCode: "SEC-A", passwordHash: pwHash, wallet: { create: {} } },
  });
  const memberB = await auditPrisma.user.create({
    data: { username: "sec_member_b", email: "secb@audit.local", fullName: "Member B", waNumber: "628110000014", city: "Bandung", role: "MEMBER", referralCode: "SEC-B", passwordHash: pwHash, wallet: { create: {} } },
  });
  await auditPrisma.systemSetting.createMany({
    data: [
      { key: "FREEZE_ALL", value: "false" },
      { key: "FREEZE_REGISTER", value: "false" },
      { key: "FREEZE_DEPOSIT", value: "false" },
      { key: "FREEZE_WD", value: "false" },
      { key: "COMPANY_BANK_NAME", value: "BCA" },
      { key: "COMPANY_BANK_ACCOUNT", value: "1122334455" },
      { key: "COMPANY_BANK_HOLDER", value: "PT AUDIT" },
    ],
  });
  const ebook = await auditPrisma.ebook.create({
    data: {
      title: "Audit Ebook PDF",
      synopsis: "Sinopsis uji keamanan.",
      filePath: "audit-dummy.pdf",
      coverWebpUrl: "/api/ebooks/dummy/cover",
      isActive: true,
      isStarter: true,
    },
  });

  // 1. Security Headers check
  const homeRes = await req("/");
  results.headersCheck = {
    xContentTypeOptions: homeRes.headers["x-content-type-options"] || null,
    xFrameOptions: homeRes.headers["x-frame-options"] || null,
    referrerPolicy: homeRes.headers["referrer-policy"] || null,
    permissionsPolicy: homeRes.headers["permissions-policy"] || null,
    coop: homeRes.headers["cross-origin-opener-policy"] || null,
    csp: homeRes.headers["content-security-policy"] || null,
    hsts: homeRes.headers["strict-transport-security"] || null,
  };

  // 2. Unauthenticated access checks
  for (const ep of [
    ["GET", "/api/member/dashboard"],
    ["GET", "/api/corporate/overview"],
    ["GET", "/api/admin/members"],
    ["POST", "/api/admin/controls"],
    ["GET", "/api/deposits"],
    ["GET", "/api/withdrawals"],
    ["GET", "/api/tickets"],
    ["GET", "/api/ebooks"],
    ["PUT", "/api/bank-account"],
  ]) {
    const r = await req(ep[1], { method: ep[0] });
    results.unauthChecks[`${ep[0]} ${ep[1]}`] = r.status;
  }

  // 3. Mass Assignment on /api/auth/register
  const massReg = await req("/api/auth/register", {
    method: "POST",
    jsonBody: {
      username: "mass_test",
      email: "masstest@audit.local",
      password: "SecAuditPass!2026",
      fullName: "Mass Test",
      waNumber: "081277776666",
      city: "Surabaya",
      role: "DEVELOPER",
      isSuspended: false,
      developerBalance: 999999999,
      agreed: true,
    },
  });
  const createdMass = await auditPrisma.user.findUnique({
    where: { username: "mass_test" },
    include: { wallet: true },
  });
  results.massAssignment = {
    regStatus: massReg.status,
    actualRole: createdMass?.role,
    actualDevBalance: createdMass?.wallet?.developerBalance,
  };

  // 4. Brute force login check
  for (let i = 0; i < 12; i++) {
    const lr = await req("/api/auth/login", {
      method: "POST",
      jsonBody: { identifier: "sec_member_a", password: "WrongPassword123!" },
    });
    results.bruteForceLogin.push(lr.status);
  }

  // 5. Session invalidation on change-password & suspend
  const oldCookieA = await signCookie(memberA);
  const cpRes = await req("/api/auth/change-password", {
    method: "POST",
    cookie: oldCookieA,
    jsonBody: { oldPassword: "SecAuditPass!2026", newPassword: "NewSecPass!2026" },
  });
  const dashAfterPw = await req("/api/member/dashboard", { cookie: oldCookieA });

  const cookieB = await signCookie(memberB);
  const devCookie = await signCookie(dev);
  const suspRes = await req("/api/admin/controls", {
    method: "POST",
    cookie: devCookie,
    jsonBody: { action: "SUSPEND_USER", targetUserId: memberB.id, suspended: true, reason: "Uji audit suspend sesi" },
  });
  const dashAfterSuspend = await req("/api/member/dashboard", { cookie: cookieB });
  results.sessionInvalidation = {
    changePasswordStatus: cpRes.status,
    oldSessionAfterPwChangeStatus: dashAfterPw.status,
    suspendStatus: suspRes.status,
    sessionAfterSuspendStatus: dashAfterSuspend.status,
  };

  // Re-activate memberB for further tests
  await req("/api/admin/controls", {
    method: "POST",
    cookie: devCookie,
    jsonBody: { action: "SUSPEND_USER", targetUserId: memberB.id, suspended: false, reason: "Pulihkan uji" },
  });

  // 6. IDOR & Chat Internal Note & Proof Isolation
  const freshMemberA = await auditPrisma.user.findUniqueOrThrow({ where: { id: memberA.id } });
  const freshCookieA = await signCookie(freshMemberA);
  const adminCookie = await signCookie(admin);

  // Member B creates ticket + admin sends internal note
  const tFd = new FormData();
  tFd.append("category", "OTHER");
  tFd.append("subject", "Tiket B");
  tFd.append("message", "Pesan rahasia milik B");
  const tB = await req("/api/tickets", { method: "POST", cookie: cookieB, formData: tFd });
  const tidB = tB.data?.ticket?.id;
  const memberATriesTicketB = await req(`/api/chat?ticketId=${encodeURIComponent(tidB)}`, { cookie: freshCookieA });
  const memberATriesReview = await req("/api/deposits/fake-id/review", {
    method: "POST", cookie: freshCookieA, jsonBody: { action: "APPROVED" },
  });
  results.idorChecks = {
    memberAReadTicketBStatus: memberATriesTicketB.status,
    memberAReviewDepositStatus: memberATriesReview.status,
  };

  // 7. Impersonate restrictions
  const impCookieA = await signCookie(freshMemberA, { impersonatorId: admin.id });
  const impPw = await req("/api/auth/change-password", {
    method: "POST", cookie: impCookieA, jsonBody: { oldPassword: "NewSecPass!2026", newPassword: "HackPass!2026" },
  });
  const impProfile = await req("/api/profile", {
    method: "PATCH", cookie: impCookieA, jsonBody: { city: "Medan", waNumber: "081200001111" },
  });
  const impBank = await req("/api/bank-account", {
    method: "PUT", cookie: impCookieA, jsonBody: { bankName: "BCA", accountNumber: "111222333", accountHolderName: "Hacker", lockNow: true },
  });
  const impTicket = await req("/api/tickets", {
    method: "POST", cookie: impCookieA, formData: tFd,
  });
  const impAdminCtrl = await req("/api/admin/controls", {
    method: "POST", cookie: impCookieA, jsonBody: { action: "TOGGLE_SETTING", key: "FREEZE_WD", value: "true", reason: "bypass" },
  });
  results.impersonateRestrictions = {
    changePassword: impPw.status,
    updateProfile: impProfile.status,
    lockBank: impBank.status,
    createTicket: impTicket.status,
    adminControls: impAdminCtrl.status,
  };

  // 8. File Upload Spoofing (SVG disguised as PNG) & Path Traversal & Raw PDF stream
  const svgFd = new FormData();
  svgFd.append("proof", new File(['<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'], "evil.png", { type: "image/png" }));
  svgFd.append("uniqueCode", "123");
  svgFd.append("paymentMethod", "TRANSFER_MANUAL");
  const svgDeposit = await req("/api/deposits", { method: "POST", cookie: freshCookieA, formData: svgFd });

  const traversalProof = await req("/api/deposits/proof/..%2F..%2F.env", { cookie: adminCookie });
  const traversalChat = await req("/api/chat/image/..%2F..%2F.env", { cookie: adminCookie });
  const memberPdfStream = await req(`/api/ebooks/${ebook.id}/stream`, { cookie: freshCookieA });
  results.fileAndTraversal = {
    svgUploadStatus: svgDeposit.status,
    traversalProofStatus: traversalProof.status,
    traversalChatStatus: traversalChat.status,
    memberPdfStreamStatus: memberPdfStream.status,
  };

  // 9. Critical Controls Server Validation (missing reason, missing BEKUKAN, freeze enforcement)
  const freezeNoReason = await req("/api/admin/controls", {
    method: "POST", cookie: adminCookie, jsonBody: { action: "TOGGLE_SETTING", key: "FREEZE_WD", value: "true" },
  });
  const freezeAllNoWord = await req("/api/admin/controls", {
    method: "POST", cookie: adminCookie, jsonBody: { action: "TOGGLE_SETTING", key: "FREEZE_ALL", value: "true", reason: "Uji audit tanpa kata" },
  });
  // Enable FREEZE_REGISTER then test register blocked (503)
  await req("/api/admin/controls", {
    method: "POST", cookie: adminCookie, jsonBody: { action: "TOGGLE_SETTING", key: "FREEZE_REGISTER", value: "true", reason: "Uji audit blokir register" },
  });
  const regWhileFrozen = await req("/api/auth/register", {
    method: "POST",
    jsonBody: {
      username: "frozen_reg", email: "froz@audit.local", password: "SecAuditPass!2026",
      fullName: "Frozen Reg", waNumber: "081255554444", city: "Jakarta", agreed: true,
    },
  });
  results.criticalControlsServer = {
    freezeNoReasonStatus: freezeNoReason.status,
    freezeAllNoWordStatus: freezeAllNoWord.status,
    regWhileFrozenStatus: regWhileFrozen.status,
  };

  // 10. Role Isolation checks
  const compCookie = await signCookie(comp);
  const compCtrl = await req("/api/admin/controls", {
    method: "POST", cookie: compCookie, jsonBody: { action: "TOGGLE_SETTING", key: "FREEZE_WD", value: "true", reason: "uji" },
  });
  const adminDevSetting = await req("/api/admin/controls", {
    method: "POST", cookie: adminCookie, jsonBody: { action: "TOGGLE_SETTING", key: "WD_FEE_PERCENT", value: "5" },
  });
  const adminSuspendUser = await req("/api/admin/controls", {
    method: "POST", cookie: adminCookie, jsonBody: { action: "SUSPEND_USER", targetUserId: memberA.id, suspended: true, reason: "uji admin" },
  });
  results.roleIsolation = {
    companyControlsStatus: compCtrl.status,
    adminDevSettingStatus: adminDevSetting.status,
    adminSuspendUserStatus: adminSuspendUser.status,
  };

  fs.writeFileSync(EVIDENCE_PATH, JSON.stringify(results, null, 2));
  console.log("SECURITY_AUDIT_DONE");
} finally {
  try { serverProc.kill(); } catch {}
  await auditPrisma.$disconnect();
  const cleanup = new PrismaClient();
  await cleanup.$executeRawUnsafe("DROP DATABASE IF EXISTS arunika_audit_sec");
  await cleanup.$disconnect();
}
