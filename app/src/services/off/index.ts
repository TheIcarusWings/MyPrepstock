// SPDX-License-Identifier: GPL-3.0-only
// Entry point for the composition root (services/index.ts). The client is not part of the initial
// chunk: these thin proxies load `runtime.ts` (and with it the client, the mapper and the
// transport) on first use or on `preload()`. Only the attribution constant is eager.
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.
import { OFF_ATTRIBUTION } from './attribution';
import type { OffRuntimeDeps } from './runtime';
import type { LookupQueue, OffClient } from './types';

export interface LazyOff {
  off: OffClient;
  lookupQueue: LookupQueue;
  /** Starts loading the client chunk (e.g. when the Scan screen opens). */
  preload(): Promise<void>;
}

export function createLazyOff(deps: OffRuntimeDeps): LazyOff {
  let loaded: ReturnType<typeof load> | null = null;
  function load() {
    return import('./runtime').then((m) => m.createOffRuntime(deps));
  }
  const get = () => {
    loaded ??= load();
    // A failed chunk load (should not happen: the chunk is precached) may be retried next time.
    loaded.catch(() => {
      loaded = null;
    });
    return loaded;
  };

  const off: OffClient = {
    attribution: OFF_ATTRIBUTION,
    lookup: (barcode, opts) =>
      get().then(
        (r) => r.off.lookup(barcode, opts),
        () => ({ status: 'error', kind: 'parse' }) as const,
      ),
    resolveBarcode: (barcode) =>
      get().then(
        (r) => r.off.resolveBarcode(barcode),
        () => ({ kind: 'online' }) as const,
      ),
  };
  const lookupQueue: LookupQueue = {
    enqueue: (barcode, productId) =>
      get().then(
        (r) => r.lookupQueue.enqueue(barcode, productId),
        () => undefined,
      ),
    drain: () =>
      get().then(
        (r) => r.lookupQueue.drain(),
        () => 0,
      ),
    clear: () =>
      get().then(
        (r) => r.lookupQueue.clear(),
        () => undefined,
      ),
  };
  return {
    off,
    lookupQueue,
    preload: () =>
      get().then(
        () => undefined,
        () => undefined,
      ),
  };
}

export { OFF_ATTRIBUTION } from './attribution';
export { attachQueueTriggers } from './queue.triggers';
export type { LookupQueue, LookupResult, OffAttribution, OffClient, ResolveResult } from './types';
export type { OffRuntimeDeps } from './runtime';
