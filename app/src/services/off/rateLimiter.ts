// SPDX-License-Identifier: GPL-3.0-only
// Client-side rate limiter (docs/architecture.md 10.2 rule 3). Open Food Facts allows 15 product
// reads a minute per user; the app keeps to 10 in any rolling 60 s and at least 1 s between
// requests. In memory only.
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.

export interface RateLimiterOptions {
  maxPerWindow: number;
  windowMs: number;
  minGapMs: number;
  nowMs(): number;
}

export const OFF_RATE_LIMIT = { maxPerWindow: 10, windowMs: 60_000, minGapMs: 1_000 } as const;

export interface RateLimiter {
  /** Takes a slot now, or says when the next one frees up (epoch ms). */
  tryAcquire(): { ok: true } | { ok: false; retryAtMs: number };
}

export function createRateLimiter(opts: RateLimiterOptions): RateLimiter {
  const sent: number[] = [];
  return {
    tryAcquire() {
      const now = opts.nowMs();
      while (sent.length > 0 && (sent[0] as number) <= now - opts.windowMs) sent.shift();
      const last = sent[sent.length - 1];
      let retryAtMs = now;
      if (last !== undefined && now - last < opts.minGapMs) retryAtMs = last + opts.minGapMs;
      if (sent.length >= opts.maxPerWindow)
        retryAtMs = Math.max(retryAtMs, (sent[0] as number) + opts.windowMs);
      if (retryAtMs > now) return { ok: false, retryAtMs };
      sent.push(now);
      return { ok: true };
    },
  };
}
