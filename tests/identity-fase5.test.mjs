import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import {
  AUTH_NO_STORE_HEADERS,
  isSameOriginRequest,
} from "../src/lib/auth-helpers.ts";

test("AUTH_NO_STORE_HEADERS mencegah caching respons auth sensitif", () => {
  assert.match(AUTH_NO_STORE_HEADERS["Cache-Control"], /no-store/);
  assert.match(AUTH_NO_STORE_HEADERS["Cache-Control"], /private/);
  assert.equal(AUTH_NO_STORE_HEADERS.Pragma, "no-cache");
});

test("isSameOriginRequest mengizinkan same-origin / tanpa Origin dan menolak cross-origin", () => {
  // Tanpa header Origin (non-browser / server-side)
  assert.equal(
    isSameOriginRequest(new Request("http://127.0.0.1:3000/api/auth/login")),
    true
  );

  // Origin cocok dengan Host
  assert.equal(
    isSameOriginRequest(
      new Request("http://127.0.0.1:3000/api/auth/login", {
        headers: {
          host: "127.0.0.1:3000",
          origin: "http://127.0.0.1:3000",
        },
      })
    ),
    true
  );

  // Origin cocok dengan x-forwarded-host
  assert.equal(
    isSameOriginRequest(
      new Request("http://127.0.0.1:3000/api/auth/login", {
        headers: {
          "x-forwarded-host": "myfifoglobal.com",
          origin: "https://myfifoglobal.com",
        },
      })
    ),
    true
  );

  // Cross-origin ditolak
  assert.equal(
    isSameOriginRequest(
      new Request("http://127.0.0.1:3000/api/auth/login", {
        headers: {
          host: "myfifoglobal.com",
          origin: "https://evil.example.com",
        },
      })
    ),
    false
  );

  // Origin malformed ditolak
  assert.equal(
    isSameOriginRequest(
      new Request("http://127.0.0.1:3000/api/auth/login", {
        headers: {
          host: "myfifoglobal.com",
          origin: "not-a-valid-url",
        },
      })
    ),
    false
  );
});

test("Fase 5 security invariants: CSRF same-origin, no-store, anti-enumeration PROMO, logger terstruktur & timeout Google", () => {
  const loginSrc = fs.readFileSync(
    path.resolve("src/app/api/auth/login/route.ts"),
    "utf8"
  );
  assert.match(loginSrc, /isSameOriginRequest/);
  assert.match(loginSrc, /AUTH_NO_STORE_HEADERS/);
  // Pastikan password diverifikasi sebelum mengungkapkan PROMO
  const pwIdx = loginSrc.indexOf("bcrypt.compare(parsed.data.password, user.passwordHash)");
  const promoIdx = loginSrc.indexOf('user.accountType === "PROMO"');
  assert.ok(pwIdx > 0 && promoIdx > pwIdx, "Login harus cek password sebelum status PROMO");

  const routes = [
    "src/app/api/auth/google/route.ts",
    "src/app/api/auth/google/link/route.ts",
    "src/app/api/auth/google/unlink/route.ts",
    "src/app/api/auth/manual-account/route.ts",
  ];
  for (const r of routes) {
    const src = fs.readFileSync(path.resolve(r), "utf8");
    assert.match(src, /isSameOriginRequest/, `${r} wajib cek same-origin`);
    assert.match(src, /AUTH_NO_STORE_HEADERS/, `${r} wajib set no-store`);
    assert.match(src, /logStructured/, `${r} wajib memakai logStructured`);
    assert.equal(src.includes("console.error("), false, `${r} tidak boleh console.error mentah`);
  }

  for (const g of [
    "src/app/api/auth/google/route.ts",
    "src/app/api/auth/google/link/route.ts",
  ]) {
    const src = fs.readFileSync(path.resolve(g), "utf8");
    assert.match(src, /AbortSignal\.timeout\(5000\)/, `${g} wajib timeout tokeninfo Google`);
  }

  const meSrc = fs.readFileSync(
    path.resolve("src/app/api/auth/me/route.ts"),
    "utf8"
  );
  assert.match(meSrc, /AUTH_NO_STORE_HEADERS/);

  const profileSrc = fs.readFileSync(
    path.resolve("src/app/api/profile/route.ts"),
    "utf8"
  );
  assert.match(profileSrc, /isSameOriginRequest/);
});
