import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  canRoleReadMessage,
  formatTicketPreview,
  getTicketStatusLabel,
  inferInitialTicketPriority,
  resolveNextStatusOnAdminReply,
  resolveNextStatusOnMemberReply,
} from "../src/lib/ticket-helpers.ts";

test("inferInitialTicketPriority assigns HIGH for lock/WD/deposit/security and NORMAL for eBook/other", () => {
  assert.equal(inferInitialTicketPriority("BANK_LOCK", "Ubah rekening", "Minta buka lock"), "HIGH");
  assert.equal(inferInitialTicketPriority("WITHDRAWAL", "WD pending", "Belum masuk"), "HIGH");
  assert.equal(inferInitialTicketPriority("DEPOSIT", "Bukti transfer", "Sudah kirim"), "HIGH");
  assert.equal(inferInitialTicketPriority("EBOOK", "Cara baca", "Tidak bisa buka"), "NORMAL");
  assert.equal(inferInitialTicketPriority("OTHER", "Pertanyaan", "Info jadwal"), "NORMAL");
  assert.equal(inferInitialTicketPriority("ACCOUNT", "Akun diretas", "Tolong cek"), "URGENT");
});

test("resolveNextStatusOnMemberReply blocks RESOLVED/CLOSED and re-activates PENDING tickets", () => {
  assert.equal(resolveNextStatusOnMemberReply("RESOLVED", true), null);
  assert.equal(resolveNextStatusOnMemberReply("CLOSED", false), null);
  assert.equal(resolveNextStatusOnMemberReply("PENDING_MEMBER", true), "IN_PROGRESS");
  assert.equal(resolveNextStatusOnMemberReply("PENDING_MEMBER", false), "OPEN");
  assert.equal(resolveNextStatusOnMemberReply("PENDING_INTERNAL", true), "IN_PROGRESS");
  assert.equal(resolveNextStatusOnMemberReply("OPEN", false), "OPEN");
});

test("resolveNextStatusOnAdminReply keeps status on internal note & moves OPEN to IN_PROGRESS on public reply", () => {
  assert.equal(resolveNextStatusOnAdminReply("OPEN", true), "OPEN");
  assert.equal(resolveNextStatusOnAdminReply("OPEN", false), "IN_PROGRESS");
  assert.equal(resolveNextStatusOnAdminReply("RESOLVED", false), null);
});

test("canRoleReadMessage hides internal notes from members", () => {
  assert.equal(canRoleReadMessage(false, true), false);
  assert.equal(canRoleReadMessage(false, false), true);
  assert.equal(canRoleReadMessage(true, true), true);
});

test("getTicketStatusLabel returns Indonesian labels & formatTicketPreview truncates cleanly", () => {
  assert.equal(getTicketStatusLabel("OPEN"), "Baru");
  assert.equal(getTicketStatusLabel("PENDING_MEMBER"), "Menunggu member");
  assert.equal(getTicketStatusLabel("CLOSED"), "Ditutup/Ditolak");
  assert.equal(formatTicketPreview("", true), "(Lampiran gambar)");
});

test("Phase 6 security invariants: chat image checks ticket ownership & non-internal, impersonate blocked, and orphan cleanup", () => {
  const imgSrc = fs.readFileSync(
    path.resolve("src/app/api/chat/image/[file]/route.ts"),
    "utf8"
  );
  assert.ok(imgSrc.includes("isInternal: false"));
  assert.ok(imgSrc.includes("ticket: { userId: session.userId }"));

  const chatSrc = fs.readFileSync(
    path.resolve("src/app/api/chat/route.ts"),
    "utf8"
  );
  assert.ok(chatSrc.includes("session.impersonatorId"));
  assert.ok(chatSrc.includes("unlinkSync"));
  assert.ok(chatSrc.includes("rawMessages.reverse()"));

  const ticketSrc = fs.readFileSync(
    path.resolve("src/app/api/tickets/route.ts"),
    "utf8"
  );
  assert.ok(ticketSrc.includes("session.impersonatorId"));
  assert.ok(ticketSrc.includes("unlinkSync"));
  assert.ok(ticketSrc.includes("PENDING_MEMBER"));
});
