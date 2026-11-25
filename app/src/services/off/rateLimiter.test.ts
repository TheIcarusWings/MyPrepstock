// SPDX-License-Identifier: GPL-3.0-only
// The limiter keeps to 10 requests in any rolling 60 s and 1 s between requests (10.2 rule 3).
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { createRateLimiter, OFF_RATE_LIMIT } from './rateLimiter';

describe('rate limiter', () => {
  it('never exceeds the limits, whatever the timing of the attempts', () => {
    fc.assert(
      fc.property(fc.array(fc.integer({ min: 0, max: 3_000 }), { maxLength: 200 }), (steps) => {
        let now = 0;
        const limiter = createRateLimiter({ ...OFF_RATE_LIMIT, nowMs: () => now });
        const sent: number[] = [];
        for (const step of steps) {
          now += step;
          if (limiter.tryAcquire().ok) sent.push(now);
        }
        for (let i = 1; i < sent.length; i++)
          expect(sent[i]! - sent[i - 1]!).toBeGreaterThanOrEqual(1_000);
        for (let i = 10; i < sent.length; i++)
          expect(sent[i]! - sent[i - 10]!).toBeGreaterThanOrEqual(60_000);
      }),
    );
  });

  it('allows a request as soon as both limits are met', () => {
    let now = 0;
    const limiter = createRateLimiter({ ...OFF_RATE_LIMIT, nowMs: () => now });
    for (let i = 0; i < 10; i++, now += 1_000) expect(limiter.tryAcquire()).toEqual({ ok: true });
    expect(limiter.tryAcquire()).toEqual({ ok: false, retryAtMs: 60_000 });
    now = 60_000;
    expect(limiter.tryAcquire()).toEqual({ ok: true });
  });
});
