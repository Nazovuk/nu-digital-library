/**
 * In-Memory Server-Side Rate Limiter — NU Digital Library
 * Enforces per-user / per-IP request limits without third-party Redis dependencies
 */

type RateLimitBucket = {
  count: number;
  resetAt: number;
};

const buckets = new Map<string, RateLimitBucket>();
const WINDOW_MS = 10 * 60 * 1000; // 10 minutes

/**
 * Clean up expired buckets periodically
 */
function pruneBuckets() {
  const now = Date.now();
  for (const [key, bucket] of buckets.entries()) {
    if (now > bucket.resetAt) {
      buckets.delete(key);
    }
  }
}

export type RateLimitType = 'isbn_lookup' | 'search' | 'ocr_search';

const LIMITS: Record<RateLimitType, number> = {
  isbn_lookup: 30,
  search: 60,
  ocr_search: 10,
};

export function checkRateLimit(
  identifier: string,
  type: RateLimitType
): { allowed: boolean; remaining: number; resetMs: number } {
  pruneBuckets();

  const maxRequests = LIMITS[type] || 30;
  const key = `${type}:${identifier}`;
  const now = Date.now();

  const bucket = buckets.get(key);

  if (!bucket || now > bucket.resetAt) {
    const newBucket: RateLimitBucket = {
      count: 1,
      resetAt: now + WINDOW_MS,
    };
    buckets.set(key, newBucket);
    return {
      allowed: true,
      remaining: maxRequests - 1,
      resetMs: WINDOW_MS,
    };
  }

  if (bucket.count >= maxRequests) {
    return {
      allowed: false,
      remaining: 0,
      resetMs: bucket.resetAt - now,
    };
  }

  bucket.count += 1;
  return {
    allowed: true,
    remaining: maxRequests - bucket.count,
    resetMs: bucket.resetAt - now,
  };
}
