import 'server-only';

type Bucket = { attempts: number[]; lockedUntil: number };

const WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const MAX_ATTEMPTS = 5;
const LOCKOUT_MS = 15 * 60 * 1000; // 15-minute cooldown after 5 failures

const buckets = new Map<string, Bucket>();

function prune(now: number) {
  if (buckets.size < 500) return;
  for (const [key, b] of buckets.entries()) {
    const fresh = b.attempts.filter((t) => now - t < WINDOW_MS);
    if (fresh.length === 0 && b.lockedUntil <= now) {
      buckets.delete(key);
    }
  }
}

export function checkLoginRateLimit(key: string): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  prune(now);
  const bucket = buckets.get(key);
  if (!bucket) return { allowed: true, retryAfterSec: 0 };
  if (bucket.lockedUntil > now) {
    return { allowed: false, retryAfterSec: Math.ceil((bucket.lockedUntil - now) / 1000) };
  }
  bucket.attempts = bucket.attempts.filter((t) => now - t < WINDOW_MS);
  return { allowed: true, retryAfterSec: 0 };
}

export function recordFailedLogin(key: string): void {
  const now = Date.now();
  const bucket = buckets.get(key) ?? { attempts: [], lockedUntil: 0 };
  bucket.attempts = bucket.attempts.filter((t) => now - t < WINDOW_MS);
  bucket.attempts.push(now);
  if (bucket.attempts.length >= MAX_ATTEMPTS) {
    bucket.lockedUntil = now + LOCKOUT_MS;
    bucket.attempts = [];
  }
  buckets.set(key, bucket);
}

export function clearLoginFailures(key: string): void {
  buckets.delete(key);
}
