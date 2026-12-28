/**
 * In-memory Sliding-Window Rate Limiter (Anti-DDoS & Brute-Force Guard)
 * Ringan, O(1) lookup, dengan pembersihan otomatis agar memori tetap rendah.
 */
interface Bucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, Bucket>();
let lastCleanup = Date.now();

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAt: number;
}

export function checkRateLimit(
  key: string,
  limit = 60,
  windowMs = 60_000
): RateLimitResult {
  const now = Date.now();

  if (now - lastCleanup > 60_000) {
    for (const [k, b] of buckets.entries()) {
      if (b.resetAt <= now) buckets.delete(k);
    }
    lastCleanup = now;
  }

  const existing = buckets.get(key);
  if (!existing || existing.resetAt <= now) {
    const resetAt = now + windowMs;
    buckets.set(key, { count: 1, resetAt });
    return { allowed: true, limit, remaining: limit - 1, resetAt };
  }

  existing.count += 1;
  const allowed = existing.count <= limit;
  return {
    allowed,
    limit,
    remaining: Math.max(0, limit - existing.count),
    resetAt: existing.resetAt,
  };
}

export function getClientIp(headers: Headers): string {
  const xff = headers.get("x-forwarded-for");
  if (xff) return xff.split(",")[0].trim();
  return headers.get("x-real-ip")?.trim() || "127.0.0.1";
}

const loginFailStore = new Map<string, { attempts: number; lockUntil: number }>();

export function checkBruteForceLockout(identifier: string): {
  isLocked: boolean;
  remainingSeconds: number;
} {
  const now = Date.now();
  const rec = loginFailStore.get(identifier);
  if (rec && rec.lockUntil > now) {
    return {
      isLocked: true,
      remainingSeconds: Math.max(1, Math.ceil((rec.lockUntil - now) / 1000)),
    };
  }
  return { isLocked: false, remainingSeconds: 0 };
}

export function recordFailedLogin(identifier: string): void {
  const now = Date.now();
  const rec = loginFailStore.get(identifier) || { attempts: 0, lockUntil: 0 };
  rec.attempts += 1;
  if (rec.attempts >= 5) {
    rec.lockUntil = now + 15 * 60 * 1000; // 15 menit lockout
  }
  loginFailStore.set(identifier, rec);
}

export function clearFailedLogin(identifier: string): void {
  loginFailStore.delete(identifier);
}
