// SPDX-License-Identifier: GPL-3.0-only
// The Open Food Facts client (docs/architecture.md 9.1, 10.2). Cache first, network only when the
// lookup switch is on, the device is online, no backoff is active and the rate limiter allows it.
// Every public method resolves; failures are values.
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.
import { normaliseBarcode } from '../../domain/barcode';
import type { Barcode, IsoInstant, ScanCacheEntry } from '../../domain/types';
import { OFF_ATTRIBUTION } from './attribution';
import { buildRequest, offEndpoint, REQUEST_TIMEOUT_MS } from './config';
import { mapResponse } from './mapProduct';
import { attachSuggestion, barcodeVariants, enqueuePending, findLiveProduct } from './pending';
import type { OffDeps } from './ports';
import { createRateLimiter, OFF_RATE_LIMIT, type RateLimiter } from './rateLimiter';
import type { LookupResult, OffClient, ResolveResult } from './types';

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
export const UI_DEADLINE_MS = 4_000;
export const NOT_FOUND_TRUST_MS = 30 * DAY;
export const REFRESH_AFTER_MS = 180 * DAY;
export const BACKOFF_BASE_MS = 5 * MINUTE;
export const BACKOFF_MAX_MS = 60 * MINUTE;

/** The client plus what the lookup queue needs from it. */
export interface OffCore extends OffClient {
  readonly limiter: RateLimiter;
  /** True while `meta.offBackoffUntil` is in the future. */
  backoffActive(): Promise<boolean>;
  nowMs(): number;
  sleep(ms: number): Promise<void>;
}

const DEADLINE: unique symbol = Symbol('deadline');
const defaultSleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export function createOffClient(deps: OffDeps): OffCore {
  const nowMs = () => Date.parse(deps.clock.now());
  const iso = (ms: number): IsoInstant => new Date(ms).toISOString();
  const sleep = deps.sleep ?? defaultSleep;
  const endpoint = deps.endpoint ?? offEndpoint();
  const limiter = createRateLimiter({ ...OFF_RATE_LIMIT, nowMs });
  /** Consecutive 429/503 answers since the last success (drives the doubling). */
  let backoffStreak = 0;
  const refreshed = new Set<Barcode>();

  async function readCache(code: Barcode): Promise<ScanCacheEntry | undefined> {
    let notFound: ScanCacheEntry | undefined;
    for (const variant of barcodeVariants(code)) {
      const entry = await deps.scanCache.get(variant);
      if (entry?.status === 'found') return entry;
      if (entry && (!notFound || entry.fetchedAt > notFound.fetchedAt)) notFound = entry;
    }
    return notFound;
  }

  const isFreshNotFound = (entry: ScanCacheEntry) =>
    nowMs() - Date.parse(entry.fetchedAt) < NOT_FOUND_TRUST_MS;

  async function backoffActive(): Promise<boolean> {
    const until = await deps.meta.get('offBackoffUntil');
    return typeof until === 'string' && Date.parse(until) > nowMs();
  }

  async function startBackoff(): Promise<IsoInstant> {
    if (backoffStreak === 0 && (await deps.meta.get('offBackoffUntil'))) backoffStreak = 1;
    const ms = Math.min(BACKOFF_MAX_MS, BACKOFF_BASE_MS * 2 ** backoffStreak);
    backoffStreak += 1;
    const until = iso(nowMs() + ms);
    await deps.meta.put('offBackoffUntil', until);
    return until;
  }

  async function clearBackoff(): Promise<void> {
    backoffStreak = 0;
    if (await deps.meta.get('offBackoffUntil')) await deps.meta.put('offBackoffUntil', null);
  }

  /**
   * One network lookup. Writes the cache for every definite answer; with `refresh`, only a found
   * answer replaces the (found) entry already cached.
   */
  async function fetchFromNetwork(code: Barcode, refresh = false): Promise<LookupResult> {
    const settings = await deps.settings.get();
    if (!settings.lookupEnabled) return { status: 'disabled' };
    if (!deps.isOnline()) return { status: 'offline' };
    const until = await deps.meta.get('offBackoffUntil');
    if (typeof until === 'string' && Date.parse(until) > nowMs())
      return { status: 'rateLimited', retryAt: until };
    const slot = limiter.tryAcquire();
    if (!slot.ok) return { status: 'rateLimited', retryAt: iso(slot.retryAtMs) };

    const { url, headers } = buildRequest(
      endpoint,
      deps.platform,
      deps.appVersion,
      code,
      settings.language,
    );
    const res = await Promise.race([
      deps.http.get(url, headers, REQUEST_TIMEOUT_MS),
      sleep(REQUEST_TIMEOUT_MS + 1_000).then(
        () => ({ networkError: true, timedOut: true }) as const,
      ),
    ]);
    if ('networkError' in res) {
      if (res.timedOut) return { status: 'error', kind: 'timeout' };
      return { status: 'offline' };
    }

    const mapped = mapResponse(code, res.status, res.body, deps.clock.now());
    switch (mapped.status) {
      case 'rateLimited':
        return { status: 'rateLimited', retryAt: await startBackoff() };
      case 'error':
        return { status: 'error', kind: mapped.kind };
      case 'found':
        await clearBackoff();
        await deps.scanCache.put(mapped.entry);
        return { status: 'found', entry: mapped.entry, fromCache: false };
      case 'notFound':
        await clearBackoff();
        if (!refresh) await deps.scanCache.put(mapped.entry);
        return { status: 'notFound', fromCache: false };
    }
  }

  async function lookup(
    barcode: Barcode,
    opts: { signal?: AbortSignal; cacheOnly?: boolean } = {},
  ): Promise<LookupResult> {
    try {
      const code = normaliseBarcode(barcode);
      if (code === null) return { status: 'error', kind: 'parse' };
      const cached = await readCache(code);
      if (cached?.status === 'found') return { status: 'found', entry: cached, fromCache: true };
      if (cached && isFreshNotFound(cached)) return { status: 'notFound', fromCache: true };
      if (opts.cacheOnly) return { status: 'offline' };
      const signal = opts.signal;
      if (signal?.aborted) return { status: 'error', kind: 'timeout' };
      const network = fetchFromNetwork(code).catch((): LookupResult => ({
        status: 'error',
        kind: 'parse',
      }));
      if (!signal) return await network;
      // Aborting stops the wait, not the request: a late answer is still cached.
      return await Promise.race([
        network,
        new Promise<LookupResult>((resolve) =>
          signal.addEventListener('abort', () => resolve({ status: 'error', kind: 'timeout' }), {
            once: true,
          }),
        ),
      ]);
    } catch {
      return { status: 'error', kind: 'parse' };
    }
  }

  /** A late answer after the 4 s deadline: cached already; attach it if the product exists now. */
  async function onLateResult(code: Barcode, result: LookupResult): Promise<void> {
    if (result.status !== 'found' && result.status !== 'notFound') return;
    const product = await findLiveProduct(deps, code);
    if (!product) return; // the queue entry stays; drain() resolves it from the cache later
    if (result.status === 'found') await attachSuggestion(deps, code, product.id);
    await deps.pendingLookups.remove(code);
  }

  /** 10.2 rule 4: one background refresh of an old found entry; updates the cache only. */
  function maybeRefresh(code: Barcode, entry: ScanCacheEntry): void {
    if (refreshed.has(code) || !deps.isOnline()) return;
    if (nowMs() - Date.parse(entry.fetchedAt) < REFRESH_AFTER_MS) return;
    refreshed.add(code);
    void fetchFromNetwork(entry.barcode, true).catch(() => undefined);
  }

  async function resolveBarcode(input: Barcode): Promise<ResolveResult> {
    try {
      const code = normaliseBarcode(input);
      if (code === null) return { kind: 'invalid' };
      const product = await findLiveProduct(deps, code);
      if (product) return { kind: 'known', product };
      const cached = await readCache(code);
      if (cached?.status === 'found') {
        maybeRefresh(code, cached);
        return { kind: 'foundNew', cache: cached };
      }
      if (cached && isFreshNotFound(cached)) return { kind: 'online' };
      const settings = await deps.settings.get();
      if (!settings.lookupEnabled) return { kind: 'online' };
      if (!deps.isOnline()) {
        await enqueuePending(deps, code, null);
        return { kind: 'offline' };
      }

      const network = fetchFromNetwork(code).catch((): LookupResult => ({
        status: 'error',
        kind: 'parse',
      }));
      const first = await Promise.race([
        network,
        sleep(UI_DEADLINE_MS).then((): typeof DEADLINE => DEADLINE),
      ]);
      if (first === DEADLINE) {
        await enqueuePending(deps, code, null);
        void network.then((late) => onLateResult(code, late)).catch(() => undefined);
        return { kind: 'offline' };
      }
      switch (first.status) {
        case 'found':
          return { kind: 'foundNew', cache: first.entry };
        case 'notFound':
        case 'disabled':
          return { kind: 'online' };
        default:
          await enqueuePending(deps, code, null);
          return { kind: 'offline' };
      }
    } catch {
      return { kind: 'online' };
    }
  }

  return {
    lookup,
    resolveBarcode,
    attribution: OFF_ATTRIBUTION,
    limiter,
    backoffActive,
    nowMs,
    sleep,
  };
}
