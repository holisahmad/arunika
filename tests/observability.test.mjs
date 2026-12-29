import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  formatStructuredLog,
  getOrCreateRequestId,
  isOpsAlertEnabled,
  redactSensitiveData,
} from "../src/lib/logger.ts";

test("redactSensitiveData masks secret keys, connection strings, and bearer tokens", () => {
  const redacted = redactSensitiveData({
    password: "SecretPassword123",
    waNumber: "6281234567890",
    accountNumber: "1234567890",
    token: "abc-token",
    nested: {
      authorization: "Bearer eyJhbGciOiJIUzI1NiJ9.secret",
      dbUrl: "postgresql://postgres:supersecret@127.0.0.1:5436/arunika",
      safeField: "ok",
    },
  });

  assert.equal(redacted.password, "[REDACTED]");
  assert.equal(redacted.waNumber, "[REDACTED]");
  assert.equal(redacted.accountNumber, "[REDACTED]");
  assert.equal(redacted.token, "[REDACTED]");
  assert.equal(redacted.nested.authorization, "[REDACTED]");
  assert.equal(redacted.nested.dbUrl, "postgresql://[REDACTED]");
  assert.equal(redacted.nested.safeField, "ok");
});

test("formatStructuredLog outputs single-line JSON with safe fields", () => {
  const line = formatStructuredLog({
    level: "error",
    event: "TEST_EVENT",
    requestId: "req12345",
    route: "/api/health",
    msg: "Gagal konek postgresql://user:pass@localhost:5432/db",
    meta: { password: "secret", code: "ECONNREFUSED" },
  });

  assert.equal(line.includes("\n"), false);
  const parsed = JSON.parse(line);
  assert.equal(parsed.level, "error");
  assert.equal(parsed.event, "TEST_EVENT");
  assert.equal(parsed.requestId, "req12345");
  assert.equal(parsed.meta.password, "[REDACTED]");
  assert.equal(parsed.meta.code, "ECONNREFUSED");
  assert.equal(parsed.msg.includes("user:pass"), false);
});

test("getOrCreateRequestId validates header or generates short id, and isOpsAlertEnabled stays false when unset", () => {
  const reqValid = new Request("http://localhost/api/health", {
    headers: { "x-request-id": "trace_abc-123" },
  });
  assert.equal(getOrCreateRequestId(reqValid), "trace_abc-123");

  const reqBad = new Request("http://localhost/api/health", {
    headers: { "x-request-id": "bad header with spaces!!" },
  });
  const generated = getOrCreateRequestId(reqBad);
  assert.match(generated, /^[a-f0-9]{12}$/);

  const prev = process.env.OPS_ALERT_WEBHOOK_URL;
  delete process.env.OPS_ALERT_WEBHOOK_URL;
  assert.equal(isOpsAlertEnabled(), false);
  if (prev !== undefined) process.env.OPS_ALERT_WEBHOOK_URL = prev;
});

test("Observability invariants: global-error exists and critical endpoints emit x-request-id", () => {
  assert.equal(
    fs.existsSync(path.join(process.cwd(), "src/app/global-error.tsx")),
    true
  );
  for (const rel of [
    "src/app/api/health/route.ts",
    "src/app/api/webhooks/xendit/route.ts",
    "src/app/api/auth/login/route.ts",
  ]) {
    const src = fs.readFileSync(path.join(process.cwd(), rel), "utf8");
    assert.match(src, /x-request-id/, `Missing x-request-id in ${rel}`);
    assert.match(src, /logStructured/, `Missing logStructured in ${rel}`);
  }
});
