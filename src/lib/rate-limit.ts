/**
 * In-memory Sliding-Window Rate Limiter & Login Lockout Guard.
 * Ringan, O(1) lookup, dengan pembersihan otomatis agar memori tetap bounded.
 *
 * Batas arsitektur: penyimpanan in-memory bersifat per-proses (optimal untuk
 * deploy single-instance/VPS). Untuk skala multi-instance/serverless tanpa
 * sticky memory, migrasikan counter ke Redis atau tabel database bersama.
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

const MAX_LOGIN_FAIL_ENTRIES = 5_000;
const LOGIN_LOCKOUT_MS = 15 * 60 * 1000; // 15 menit lockout
const loginFailStore = new Map<
  string,
  { attempts: number; lockUntil: number; updatedAt: number }
>();
let lastLoginCleanup = Date.now();

export function cleanupExpiredLoginFailures(now = Date.now()): void {
  for (const [key, rec] of loginFailStore.entries()) {
    const expiredLock = rec.lockUntil > 0 && rec.lockUntil <= now;
    const staleIdle = rec.lockUntil === 0 && now - rec.updatedAt > LOGIN_LOCKOUT_MS;
    if (expiredLock || staleIdle) {
      loginFailStore.delete(key);
    }
  }
  // Hard cap agar memori tetap bounded bila ada serangan username acak masif
  while (loginFailStore.size > MAX_LOGIN_FAIL_ENTRIES) {
    const oldestKey = loginFailStore.keys().next().value;
    if (oldestKey === undefined) break;
    loginFailStore.delete(oldestKey);
  }
  lastLoginCleanup = now;
}

export function checkBruteForceLockout(
  identifier: string,
  now = Date.now()
): {
  isLocked: boolean;
  remainingSeconds: number;
} {
  if (now - lastLoginCleanup > 60_000) {
    cleanupExpiredLoginFailures(now);
  }
  const rec = loginFailStore.get(identifier);
  if (rec && rec.lockUntil > now) {
    return {
      isLocked: true,
      remainingSeconds: Math.max(1, Math.ceil((rec.lockUntil - now) / 1000)),
    };
  }
  if (rec && rec.lockUntil > 0 && rec.lockUntil <= now) {
    loginFailStore.delete(identifier);
  }
  return { isLocked: false, remainingSeconds: 0 };
}

export function recordFailedLogin(identifier: string, now = Date.now()): void {
  if (now - lastLoginCleanup > 60_000 || loginFailStore.size >= MAX_LOGIN_FAIL_ENTRIES) {
    cleanupExpiredLoginFailures(now);
  }
  const existing = loginFailStore.get(identifier);
  const rec =
    existing && (existing.lockUntil === 0 || existing.lockUntil > now)
      ? existing
      : { attempts: 0, lockUntil: 0, updatedAt: now };
  rec.attempts += 1;
  rec.updatedAt = now;
  if (rec.attempts >= 5) {
    rec.lockUntil = now + LOGIN_LOCKOUT_MS;
  }
  loginFailStore.set(identifier, rec);
}

export function clearFailedLogin(identifier: string): void {
  loginFailStore.delete(identifier);
}

export function getLoginFailStoreSize(): number {
  return loginFailStore.size;
}
