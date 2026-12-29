import crypto from "node:crypto";

export type LogLevel = "info" | "warn" | "error";

const SENSITIVE_KEY_RE =
  /(password|pass|secret|token|authorization|cookie|set-cookie|apikey|api_key|waNumber|whatsapp|accountNumber|bankSnapshot|proofImage|jwt|database_url|x-callback-token)/i;

function sanitizeString(input: string): string {
  return input
    .replace(/postgres(?:ql)?:\/\/[^\s"']+/gi, "postgresql://[REDACTED]")
    .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, "Bearer [REDACTED]")
    .replace(/\b(sk_live_|pk_live_|xnd_production_|xnd_development_|ghp_|re_)[A-Za-z0-9_\-]{8,}\b/gi, "[REDACTED_KEY]");
}

export function redactSensitiveData(value: unknown, depth = 0): unknown {
  if (depth > 4) return "[MAX_DEPTH]";
  if (value === null || value === undefined) return value;
  if (typeof value === "string") return sanitizeString(value);
  if (typeof value === "number" || typeof value === "boolean") return value;
  if (value instanceof Error) {
    return {
      name: value.name,
      message: sanitizeString(value.message || "Error"),
    };
  }
  if (Array.isArray(value)) {
    return value.slice(0, 20).map((item) => redactSensitiveData(item, depth + 1));
  }
  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY_RE.test(k)) {
        out[k] = "[REDACTED]";
      } else {
        out[k] = redactSensitiveData(v, depth + 1);
      }
    }
    return out;
  }
  return String(value);
}

export function getOrCreateRequestId(request?: Request | null): string {
  const raw = request?.headers?.get("x-request-id")?.trim();
  if (raw && /^[A-Za-z0-9_-]{6,64}$/.test(raw)) {
    return raw;
  }
  return crypto.randomUUID().replace(/-/g, "").slice(0, 12);
}

export function formatStructuredLog(params: {
  level: LogLevel;
  event: string;
  requestId?: string;
  route?: string;
  msg: string;
  meta?: unknown;
}): string {
  const entry: Record<string, unknown> = {
    ts: new Date().toISOString(),
    level: params.level,
    event: params.event,
    requestId: params.requestId || "-",
    route: params.route || "-",
    msg: sanitizeString(params.msg),
  };
  if (params.meta !== undefined) {
    entry.meta = redactSensitiveData(params.meta);
  }
  return JSON.stringify(entry);
}

export function logStructured(params: {
  level: LogLevel;
  event: string;
  requestId?: string;
  route?: string;
  msg: string;
  meta?: unknown;
}): string {
  const line = formatStructuredLog(params);
  if (params.level === "error") {
    console.error(line);
  } else if (params.level === "warn") {
    console.warn(line);
  } else {
    console.log(line);
  }
  return line;
}

export function isOpsAlertEnabled(): boolean {
  const url = (process.env.OPS_ALERT_WEBHOOK_URL || "").trim();
  return /^https?:\/\//i.test(url);
}

export function sendOpsAlert(params: {
  event: string;
  requestId?: string;
  route?: string;
  msg: string;
}): void {
  const url = (process.env.OPS_ALERT_WEBHOOK_URL || "").trim();
  if (!/^https?:\/\//i.test(url)) return;

  const payload = {
    text: `[ARUNIKA OPS ALERT] ${params.event} (${params.route || "-"}, req=${params.requestId || "-"}): ${sanitizeString(params.msg)}`,
    event: params.event,
    route: params.route || "-",
    requestId: params.requestId || "-",
    ts: new Date().toISOString(),
  };

  void fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(2_000),
  }).catch(() => null);
}
