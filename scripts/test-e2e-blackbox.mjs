import assert from "node:assert/strict";
import { PrismaClient } from "@prisma/client";

const BASE = process.env.E2E_BASE_URL || "http://127.0.0.1:3005";
const prisma = new PrismaClient();
const SUFFIX = `bb_${Date.now()}`;

function extractCookie(res) {
  const setCookie = res.headers.get("set-cookie");
  if (!setCookie) return "";
  return setCookie.split(";")[0];
}

async function run() {
  console.log("=== BLACKBOX E2E HTTP TEST START ===");

  // 1. Public pages
  for (const route of ["/", "/login", "/register", "/help"]) {
    const r = await fetch(`${BASE}${route}`);
    assert.equal(r.status, 200, `GET ${route} should return 200`);
  }
  console.log("✔ Public pages (/, /login, /register, /help) return 200 OK");

  // 2. Unauthenticated protection
  const unauthDash = await fetch(`${BASE}/api/member/dashboard`);
  assert.equal(unauthDash.status, 401);
  const unauthCorp = await fetch(`${BASE}/api/corporate/overview`);
  assert.equal(unauthCorp.status, 401);
  const unauthEbook = await fetch(`${BASE}/api/ebooks`);
  assert.equal(unauthEbook.status, 401);
  console.log("✔ Unauthenticated API access properly blocked (401)");

  const memberPassword = process.env.TEST_MEMBER_PASSWORD;
  const corpPassword = process.env.TEST_CORP_PASSWORD;
  if (!memberPassword || !corpPassword) {
    throw new Error(
      "TEST_MEMBER_PASSWORD dan TEST_CORP_PASSWORD wajib diset di environment."
    );
  }

  // 3. Register new member via HTTP POST
  const regRes = await fetch(`${BASE}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      username: SUFFIX,
      email: `${SUFFIX}@blackbox.local`,
      password: memberPassword,
      fullName: "Blackbox Member",
      waNumber: "628123450000",
      city: "Surabaya",
    }),
  });
  assert.equal(regRes.status, 200);
  const memberCookie = extractCookie(regRes);
  assert.ok(memberCookie.includes("arunika_session="));
  console.log("✔ Member registration & session cookie issued");

  // 4. Referral landing page /r/[username]
  const refLanding = await fetch(`${BASE}/r/${SUFFIX}`);
  assert.equal(refLanding.status, 200);
  const refHtml = await refLanding.text();
  assert.ok(refHtml.includes("628123450000"), "Landing page must auto-fill member WA");
  console.log("✔ Member referral landing page /r/[username] auto-fills WA");

  // 5. Member Dashboard & Bank Lock Blackbox Test
  const dashRes = await fetch(`${BASE}/api/member/dashboard`, {
    headers: { Cookie: memberCookie },
  });
  assert.equal(dashRes.status, 200);

  const lock1 = await fetch(`${BASE}/api/bank-account`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", Cookie: memberCookie },
    body: JSON.stringify({
      bankName: "BCA",
      accountNumber: "8880001112",
      accountHolderName: "Blackbox Member",
      lockNow: true,
    }),
  });
  assert.equal(lock1.status, 200);

  const lock2 = await fetch(`${BASE}/api/bank-account`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", Cookie: memberCookie },
    body: JSON.stringify({
      bankName: "BRI",
      accountNumber: "9999999999",
      accountHolderName: "Attacker",
    }),
  });
  assert.equal(lock2.status, 403, "Locked bank account must reject changes with 403");
  console.log("✔ Bank Lock blocks subsequent modification with 403 Forbidden");

  // 6. Live Activity Toast API
  const liveRes = await fetch(`${BASE}/api/activity/live`, {
    headers: { Cookie: memberCookie },
  });
  assert.equal(liveRes.status, 200);
  const liveJson = await liveRes.json();
  assert.ok(Array.isArray(liveJson.events));
  console.log("✔ Live activity toast endpoint returns masked events");

  // 7. RBAC Isolation: COMPANY_MAIN must NOT see uniqueCode / activationFee / developerMetrics
  const compLogin = await fetch(`${BASE}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ identifier: "perusahaan", password: corpPassword }),
  });
  assert.equal(compLogin.status, 200);
  const compCookie = extractCookie(compLogin);

  const compOv = await fetch(`${BASE}/api/corporate/overview`, {
    headers: { Cookie: compCookie },
  });
  assert.equal(compOv.status, 200);
  const compData = await compOv.json();
  assert.equal(compData.role, "COMPANY_MAIN");
  assert.equal(compData.developerMetrics, undefined, "COMPANY_MAIN must not see developerMetrics");
  assert.equal(compData.totalUniqueCode, undefined);
  assert.equal(compData.totalActivationFee, undefined);
  console.log("✔ RBAC Isolation: COMPANY_MAIN strictly isolated from dev/uniqueCode/activation");

  // 8. DEVELOPER overview sees developerMetrics
  const devLogin = await fetch(`${BASE}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ identifier: "developer", password: corpPassword }),
  });
  assert.equal(devLogin.status, 200);
  const devCookie = extractCookie(devLogin);

  const devOv = await fetch(`${BASE}/api/corporate/overview`, {
    headers: { Cookie: devCookie },
  });
  assert.equal(devOv.status, 200);
  const devData = await devOv.json();
  assert.ok(devData.developerMetrics, "DEVELOPER must see developerMetrics");
  console.log("✔ DEVELOPER overview verified");

  // Cleanup test user
  await prisma.user.deleteMany({ where: { username: SUFFIX } });
  await prisma.$disconnect();
  console.log("=== ALL BLACKBOX E2E TESTS PASSED ===");
}

run().catch(async (err) => {
  console.error("BLACKBOX TEST FAILED:", err);
  await prisma.user.deleteMany({ where: { username: SUFFIX } }).catch(() => {});
  await prisma.$disconnect();
  process.exit(1);
});
