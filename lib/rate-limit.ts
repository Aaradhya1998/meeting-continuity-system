import { createHash } from "node:crypto";

export type RateLimitResult =
  | { ok: true }
  | { ok: false; retryAfterSeconds: number };

interface WindowEntry {
  count: number;
  resetAtMs: number;
}

/**
 * In-memory fixed-window rate limit store.
 * Note: state is per server instance, not shared globally across serverless instances.
 */
const rateLimitStore = new Map<string, WindowEntry>();

export function hashRateLimitKey(value: string): string {
  return createHash("sha256").update(value).digest("hex").slice(0, 16);
}

export function checkRateLimit(
  key: string,
  limit: number,
  windowMs: number,
  nowMs: number = Date.now()
): RateLimitResult {
  const existing = rateLimitStore.get(key);
  if (!existing || nowMs >= existing.resetAtMs) {
    rateLimitStore.set(key, { count: 1, resetAtMs: nowMs + windowMs });
    return { ok: true };
  }

  if (existing.count >= limit) {
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((existing.resetAtMs - nowMs) / 1000)
    );
    return { ok: false, retryAfterSeconds };
  }

  existing.count += 1;
  return { ok: true };
}

export function resetRateLimitStore(): void {
  rateLimitStore.clear();
}
