// SPDX-License-Identifier: GPL-3.0-only
// The pending-lookup queue (docs/architecture.md 4.10, 10.2 rule 5): barcodes saved offline, or
// whose lookup timed out, are looked up again on start-up, on resume and when the device comes
// back online.
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.
import type { Barcode, Id, PendingLookup } from '../../domain/types';
import type { OffCore } from './client';
import { attachSuggestion, enqueuePending } from './pending';
import type { OffDeps } from './ports';
import { OFF_RATE_LIMIT } from './rateLimiter';
import type { LookupQueue } from './types';

export const MAX_PER_DRAIN = 10;
export const MAX_ATTEMPTS = 6;
const RETRY_BASE_MS = 5 * 60_000;
const RETRY_MAX_MS = 24 * 60 * 60_000;

/** Delay before attempt `attempts + 1`: min(24 h, 5 min x 4^(attempts - 1)). */
export function retryDelayMs(attempts: number): number {
  return Math.min(RETRY_MAX_MS, RETRY_BASE_MS * 4 ** Math.max(0, attempts - 1));
}

export function createLookupQueue(deps: OffDeps, core: OffCore): LookupQueue {
  let running: Promise<number> | null = null;

  async function lookupWithPacing(barcode: Barcode) {
    let result = await core.lookup(barcode);
    // Wait out the 1 s minimum gap between requests; a full window or a backoff ends the drain.
    while (result.status === 'rateLimited') {
      const wait = Date.parse(result.retryAt) - core.nowMs();
      if (wait > OFF_RATE_LIMIT.minGapMs) break;
      await core.sleep(Math.max(0, wait));
      result = await core.lookup(barcode);
    }
    return result;
  }

  async function failed(entry: PendingLookup): Promise<void> {
    const attempts = entry.attempts + 1;
    if (attempts >= MAX_ATTEMPTS) {
      await deps.pendingLookups.remove(entry.barcode);
      return;
    }
    const now = core.nowMs();
    await deps.pendingLookups.put({
      ...entry,
      attempts,
      lastAttemptAt: new Date(now).toISOString(),
      nextAttemptAt: new Date(now + retryDelayMs(attempts)).toISOString(),
    });
  }

  async function drainOnce(): Promise<number> {
    const settings = await deps.settings.get();
    if (!settings.lookupEnabled || !deps.isOnline() || (await core.backoffActive())) return 0;
    const now = deps.clock.now();
    const due = (await deps.pendingLookups.list())
      .filter((e) => e.nextAttemptAt <= now)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.barcode.localeCompare(b.barcode))
      .slice(0, MAX_PER_DRAIN);

    let resolved = 0;
    for (const entry of due) {
      if (entry.productId !== null) {
        const product = await deps.products.get(entry.productId);
        if (!product || product.deletedAt !== null) {
          await deps.pendingLookups.remove(entry.barcode); // product deleted: nothing to look up
          continue;
        }
      }
      const result = await lookupWithPacing(entry.barcode);
      if (result.status === 'found') {
        await attachSuggestion(deps, entry.barcode, entry.productId);
        await deps.pendingLookups.remove(entry.barcode);
        resolved += 1;
      } else if (result.status === 'notFound') {
        await deps.pendingLookups.remove(entry.barcode);
        resolved += 1;
      } else if (result.status === 'error') {
        await failed(entry);
      } else {
        break; // disabled, offline or rate-limited: stop and wait for the next trigger
      }
    }
    return resolved;
  }

  return {
    enqueue: async (barcode: Barcode, productId: Id | null) => {
      try {
        if (!(await deps.settings.get()).lookupEnabled) return;
        await enqueuePending(deps, barcode, productId);
      } catch {
        // A lost queue entry only means the user completes the product by hand.
      }
    },
    drain: () => {
      running ??= drainOnce()
        .catch(() => 0)
        .finally(() => {
          running = null;
        });
      return running;
    },
    clear: async () => {
      try {
        await deps.pendingLookups.clear();
      } catch {
        // ignore: see enqueue
      }
    },
  };
}
