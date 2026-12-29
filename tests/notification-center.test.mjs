import assert from "node:assert/strict";
import test from "node:test";
import {
  getEmailAdapterStatus,
  sendOptionalEmail,
} from "../src/lib/email-adapter.ts";

test("Email adapter nonaktif jujur secara default dan mendukung mode mock lokal", async () => {
  const prevFlag = process.env.EMAIL_NOTIFICATIONS_ENABLED;
  const prevProvider = process.env.EMAIL_PROVIDER;

  delete process.env.EMAIL_NOTIFICATIONS_ENABLED;
  delete process.env.EMAIL_PROVIDER;
  const disabledStatus = getEmailAdapterStatus();
  assert.equal(disabledStatus.enabled, false);
  assert.equal(disabledStatus.provider, "disabled");

  const resDisabled = await sendOptionalEmail({
    to: "test@example.com",
    subject: "Uji",
    text: "Isi",
  });
  assert.equal(resDisabled.sent, false);
  assert.equal(resDisabled.mode, "disabled");

  process.env.EMAIL_NOTIFICATIONS_ENABLED = "true";
  process.env.EMAIL_PROVIDER = "mock";
  const mockStatus = getEmailAdapterStatus();
  assert.equal(mockStatus.enabled, true);
  assert.equal(mockStatus.provider, "mock");

  const resMock = await sendOptionalEmail({
    to: "test@example.com",
    subject: "Uji",
    text: "Isi",
  });
  assert.equal(resMock.sent, true);
  if (resMock.sent) {
    assert.equal(resMock.mode, "mock");
  }

  if (prevFlag !== undefined) process.env.EMAIL_NOTIFICATIONS_ENABLED = prevFlag;
  else delete process.env.EMAIL_NOTIFICATIONS_ENABLED;
  if (prevProvider !== undefined) process.env.EMAIL_PROVIDER = prevProvider;
  else delete process.env.EMAIL_PROVIDER;
});
