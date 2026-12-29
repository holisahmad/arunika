export type EmailSendResult =
  | { sent: true; mode: "mock" | "resend"; messageId: string }
  | { sent: false; mode: "disabled"; reason: string };

export interface EmailMessageInput {
  to: string;
  subject: string;
  text: string;
}

export function getEmailAdapterStatus(): {
  enabled: boolean;
  provider: "disabled" | "mock" | "resend";
  reason: string;
} {
  const flag = (process.env.EMAIL_NOTIFICATIONS_ENABLED || "").toLowerCase();
  const provider = (process.env.EMAIL_PROVIDER || "").toLowerCase();
  if (flag !== "true") {
    return {
      enabled: false,
      provider: "disabled",
      reason: "Adaptor email nonaktif (EMAIL_NOTIFICATIONS_ENABLED != true).",
    };
  }
  if (provider === "mock") {
    return {
      enabled: true,
      provider: "mock",
      reason: "Adaptor email aktif dalam mode simulasi lokal.",
    };
  }
  if (
    provider === "resend" &&
    process.env.RESEND_API_KEY &&
    process.env.EMAIL_FROM
  ) {
    return {
      enabled: true,
      provider: "resend",
      reason: "Adaptor email Resend terkonfigurasi.",
    };
  }
  return {
    enabled: false,
    provider: "disabled",
    reason:
      "Adaptor email belum dikonfigurasi lengkap (butuh EMAIL_PROVIDER & kredensial).",
  };
}

export async function sendOptionalEmail(
  msg: EmailMessageInput
): Promise<EmailSendResult> {
  const status = getEmailAdapterStatus();
  if (!status.enabled) {
    return { sent: false, mode: "disabled", reason: status.reason };
  }

  if (status.provider === "mock") {
    return {
      sent: true,
      mode: "mock",
      messageId: `mock-email-${Date.now()}`,
    };
  }

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: process.env.EMAIL_FROM,
      to: [msg.to],
      subject: msg.subject,
      text: msg.text,
    }),
  });

  if (!res.ok) {
    return {
      sent: false,
      mode: "disabled",
      reason: `Gagal mengirim email melalui provider (HTTP ${res.status}).`,
    };
  }

  const json = (await res.json().catch(() => null)) as { id?: string } | null;
  return {
    sent: true,
    mode: "resend",
    messageId: json?.id || `resend-${Date.now()}`,
  };
}
