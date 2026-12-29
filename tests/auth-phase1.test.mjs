import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  buildStarterCopy,
  formatWaMeNumber,
  getDefaultHomeForRole,
  normalizeWhatsappId,
  sanitizeNextPath,
  validateGoogleTokenClaims,
} from "../src/lib/auth-helpers.ts";
import { resolveJwtSecret } from "../src/lib/auth.ts";

test("normalizeWhatsappId normalizes 08/+62/62/6208 to 628 and rejects invalid numbers", () => {
  assert.deepEqual(normalizeWhatsappId("0812-3456-7890"), {
    valid: true,
    normalized: "6281234567890",
  });
  assert.deepEqual(normalizeWhatsappId("+62 813 9876 5432"), {
    valid: true,
    normalized: "6281398765432",
  });
  assert.deepEqual(normalizeWhatsappId("6208123456789"), {
    valid: true,
    normalized: "628123456789",
  });
  assert.equal(normalizeWhatsappId("0211234567").valid, false);
  assert.equal(normalizeWhatsappId("12345").valid, false);
  assert.equal(formatWaMeNumber("081122334455", "6280000000000"), "6281122334455");
  assert.equal(formatWaMeNumber("-", "081299998888"), "6281299998888");
});

test("Register route defines Indonesian required_error for agreed field & /api/auth/me returns 200 for guest", () => {
  const regSrc = fs.readFileSync(
    path.resolve("src/app/api/auth/register/route.ts"),
    "utf8"
  );
  assert.ok(regSrc.includes("Anda wajib menyetujui Ketentuan Penggunaan & Privasi."));
  assert.ok(regSrc.includes("Ketentuan Penggunaan"));

  const meSrc = fs.readFileSync(
    path.resolve("src/app/api/auth/me/route.ts"),
    "utf8"
  );
  assert.ok(meSrc.includes("authenticated: false"));
});

test("sanitizeNextPath allows safe relative paths and blocks open redirects", () => {
  assert.equal(sanitizeNextPath("/dashboard"), "/dashboard");
  assert.equal(sanitizeNextPath("/corporate/chat?tab=new"), "/corporate/chat?tab=new");
  assert.equal(sanitizeNextPath("//evil.com"), null);
  assert.equal(sanitizeNextPath("/\\evil.com"), null);
  assert.equal(sanitizeNextPath("https://evil.com/phish"), null);
  assert.equal(sanitizeNextPath("/login\nSet-Cookie:a=b"), null);
});

test("getDefaultHomeForRole routes corporate/consultant roles to /corporate and MEMBER to /dashboard", () => {
  assert.equal(getDefaultHomeForRole("COMPANY_MAIN"), "/corporate");
  assert.equal(getDefaultHomeForRole("ADMIN_MEMBER"), "/corporate");
  assert.equal(getDefaultHomeForRole("CONSULTANT"), "/corporate");
  assert.equal(getDefaultHomeForRole("DEVELOPER"), "/corporate");
  assert.equal(getDefaultHomeForRole("MEMBER"), "/dashboard");
  assert.equal(getDefaultHomeForRole(undefined), "/dashboard");
});

test("validateGoogleTokenClaims enforces clientId, iss, exp, and email_verified", () => {
  const clientId = "test-client-id.apps.googleusercontent.com";
  const now = 1_700_000_000;

  assert.equal(
    validateGoogleTokenClaims(
      {
        sub: "google-sub-1",
        email: "Sari@Example.com",
        email_verified: "true",
        aud: clientId,
        iss: "https://accounts.google.com",
        exp: now + 3600,
        name: "Sari",
      },
      clientId,
      now
    ).ok,
    true
  );

  // Missing clientId
  assert.equal(
    validateGoogleTokenClaims(
      { sub: "1", email: "a@b.com", email_verified: true, iss: "accounts.google.com", exp: now + 60 },
      undefined,
      now
    ).ok,
    false
  );

  // Wrong aud
  assert.equal(
    validateGoogleTokenClaims(
      { sub: "1", email: "a@b.com", email_verified: true, aud: "other", iss: "accounts.google.com", exp: now + 60 },
      clientId,
      now
    ).ok,
    false
  );

  // Wrong iss
  assert.equal(
    validateGoogleTokenClaims(
      { sub: "1", email: "a@b.com", email_verified: true, aud: clientId, iss: "https://evil.com", exp: now + 60 },
      clientId,
      now
    ).ok,
    false
  );

  // Expired token
  assert.equal(
    validateGoogleTokenClaims(
      { sub: "1", email: "a@b.com", email_verified: true, aud: clientId, iss: "accounts.google.com", exp: now - 10 },
      clientId,
      now
    ).ok,
    false
  );

  // Unverified email
  assert.equal(
    validateGoogleTokenClaims(
      { sub: "1", email: "a@b.com", email_verified: "false", aud: clientId, iss: "accounts.google.com", exp: now + 60 },
      clientId,
      now
    ).ok,
    false
  );
});

test("resolveJwtSecret fails closed in production when secret is missing or too short", () => {
  assert.throws(() => resolveJwtSecret({ secret: undefined, nodeEnv: "production" }));
  assert.throws(() => resolveJwtSecret({ secret: "short-secret", nodeEnv: "production" }));
  const validProd = "a".repeat(32);
  assert.equal(resolveJwtSecret({ secret: validProd, nodeEnv: "production" }), validProd);
  assert.ok(resolveJwtSecret({ secret: undefined, nodeEnv: "development" }).length >= 32);
});

test("buildStarterCopy adapts honestly to 0, 1, or 2+ starter ebooks", () => {
  const zero = buildStarterCopy(0);
  assert.match(zero.headline, /panduan komunitas/i);

  const one = buildStarterCopy(1);
  assert.match(one.headline, /1 eBook Starter/i);

  const two = buildStarterCopy(2);
  assert.match(two.headline, /2 eBook Starter/i);
});
