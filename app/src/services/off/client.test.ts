// SPDX-License-Identifier: GPL-3.0-only
// Integration tests of the Open Food Facts client and queue (docs/architecture.md 17, "services"
// row): recorded fixtures through a fake OffHttp, in-memory repositories, a manual clock.
// No test touches the network.
import { describe, expect, it } from 'vitest';
import type { Product } from '../../domain/types';
import tuna from '../../../tests/fixtures/off/found-tuna-pt.json';
import water from '../../../tests/fixtures/off/found-water-pt.json';
import notFoundBody from '../../../tests/fixtures/off/not-found.json';
import type { Platform } from '../platform/types';
import { attachQueueTriggers } from './queue.triggers';
import { createOffClient, UI_DEADLINE_MS } from './client';
import { FIELDS, PRODUCTION_BASE } from './config';
import {
  createFakeHttp,
  createFakeSettings,
  createManualTime,
  createMemoryMeta,
  createMemoryPending,
  createMemoryProducts,
  createMemoryScanCache,
} from './off.fake';
import type { OffDeps } from './ports';
import { createLookupQueue, retryDelayMs } from './queue';

const TUNA = '5601029004014';
const WATER = '5604172000353';
const MISSING = '5601045000106';

function setup(opts: { platform?: Platform; online?: boolean; lookupEnabled?: boolean } = {}) {
  const time = createManualTime();
  const http = createFakeHttp();
  http.replies.set(TUNA, { status: 200, body: tuna });
  http.replies.set(WATER, { status: 200, body: water });
  http.replies.set(MISSING, { status: 404, body: notFoundBody });
  const state = { online: opts.online ?? true };
  const deps = {
    platform: opts.platform ?? 'ios',
    appVersion: '1.2.3',
    isOnline: () => state.online,
    http,
    scanCache: createMemoryScanCache(),
    pendingLookups: createMemoryPending(),
    products: createMemoryProducts(),
    meta: createMemoryMeta(),
    settings: createFakeSettings({ lookupEnabled: opts.lookupEnabled ?? true }),
    clock: time,
    sleep: time.sleep,
    endpoint: { base: PRODUCTION_BASE, authorization: null },
  } satisfies OffDeps;
  const client = createOffClient(deps);
  const queue = createLookupQueue(deps, client);
  return { time, http, state, deps, client, queue };
}

function product(over: Partial<Product> = {}): Product {
  return {
    id: 'p1',
    createdAt: '2026-11-24T09:00:00.000Z',
    updatedAt: '2026-11-24T09:00:00.000Z',
    deletedAt: null,
    barcode: TUNA,
    name: 'Atum da avó',
    brand: null,
    categoryId: 'cat_food',
    kind: 'standard',
    unit: 'unit',
    unitLabel: null,
    volumeMl: null,
    massG: null,
    kcalPerUnit: null,
    kcalPer100: null,
    kcalBasis: null,
    usualLocationId: null,
    source: 'manual',
    needsDetails: 1,
    suggestionState: 'none',
    petType: null,
    essentialId: null,
    notes: null,
    sizeSource: null,
    energySource: null,
    massKind: null,
    checkedAt: null,
    dismissedFlags: [],
    ...over,
  };
}

describe('request', () => {
  it('native: exact User-Agent, only the documented parameters', async () => {
    const { client, http } = setup({ platform: 'android' });
    await client.lookup(TUNA);
    expect(http.requests).toHaveLength(1);
    const req = http.requests[0]!;
    expect(req.headers).toEqual({
      'User-Agent': 'MyPrepstock/1.2.3 (hello@myprepstock.com)',
      Accept: 'application/json',
    });
    expect(req.timeoutMs).toBe(10_000);
    const url = new URL(req.url);
    expect(url.origin).toBe('https://world.openfoodfacts.org');
    expect(url.pathname).toBe(`/api/v3.6/product/${TUNA}.json`);
    expect([...url.searchParams.keys()]).toEqual(['fields', 'lc']);
    expect(url.searchParams.get('fields')).toBe(FIELDS);
    expect(url.searchParams.get('lc')).toBe('en');
  });

  it('web: no User-Agent header; app_name and app_version added; lc follows the language', async () => {
    const { client, http, deps } = setup({ platform: 'web' });
    deps.settings.value.language = 'pt-PT';
    await client.lookup(TUNA);
    const req = http.requests[0]!;
    expect(req.headers).toEqual({ Accept: 'application/json' });
    const url = new URL(req.url);
    expect([...url.searchParams.keys()]).toEqual(['fields', 'lc', 'app_name', 'app_version']);
    expect(url.searchParams.get('lc')).toBe('pt');
    expect(url.searchParams.get('app_name')).toBe('MyPrepstock');
    expect(url.searchParams.get('app_version')).toBe('1.2.3');
  });
});

describe('lookup', () => {
  it('found: written to the cache; the next lookup is a cache hit with no request', async () => {
    const { client, http, deps } = setup();
    const first = await client.lookup(TUNA);
    expect(first).toMatchObject({ status: 'found', fromCache: false, entry: { massG: 120 } });
    expect(deps.scanCache.rows.get(TUNA)?.status).toBe('found');
    const second = await client.lookup(TUNA);
    expect(second).toMatchObject({ status: 'found', fromCache: true });
    expect(http.requests).toHaveLength(1);
  });

  it('not found: cached and trusted for 30 days, then looked up again', async () => {
    const { client, http, time, deps } = setup();
    expect(await client.lookup(MISSING)).toEqual({ status: 'notFound', fromCache: false });
    expect(deps.scanCache.rows.get(MISSING)?.status).toBe('notFound');
    await time.advance(29 * 86_400_000);
    expect(await client.lookup(MISSING)).toEqual({ status: 'notFound', fromCache: true });
    expect(http.requests).toHaveLength(1);
    await time.advance(2 * 86_400_000);
    await client.lookup(MISSING);
    expect(http.requests).toHaveLength(2);
  });

  it('UPC-A matches a cache row stored as EAN-13 with a leading zero', async () => {
    const { client, deps, http } = setup();
    await deps.scanCache.put({ ...(await mapped()), barcode: '0012345678905' });
    expect(await client.lookup('012345678905')).toMatchObject({ status: 'found', fromCache: true });
    expect(http.requests).toHaveLength(0);
  });

  it('lookup off: zero requests; cached barcodes still work', async () => {
    const { client, http, deps, queue } = setup({ lookupEnabled: false });
    expect(await client.lookup(WATER)).toEqual({ status: 'disabled' });
    expect(await client.resolveBarcode(WATER)).toEqual({ kind: 'online' });
    await queue.enqueue(WATER, null);
    expect(await queue.drain()).toBe(0);
    expect(http.requests).toHaveLength(0);
    expect(deps.pendingLookups.rows.size).toBe(0);
    await deps.scanCache.put({ ...(await mapped()), barcode: TUNA });
    expect(await client.resolveBarcode(TUNA)).toMatchObject({ kind: 'foundNew' });
    expect(http.requests).toHaveLength(0);
  });

  it('offline: no request', async () => {
    const { client, http } = setup({ online: false });
    expect(await client.lookup(TUNA)).toEqual({ status: 'offline' });
    expect(http.requests).toHaveLength(0);
  });

  it('cacheOnly never touches the network', async () => {
    const { client, http } = setup();
    expect(await client.lookup(TUNA, { cacheOnly: true })).toEqual({ status: 'offline' });
    expect(http.requests).toHaveLength(0);
  });

  it('network errors and timeouts are values, not exceptions', async () => {
    const { client, http, time } = setup();
    http.replies.set(TUNA, { networkError: true, timedOut: true });
    expect(await client.lookup(TUNA)).toEqual({ status: 'error', kind: 'timeout' });
    await time.advance(1_000);
    http.replies.set(WATER, { networkError: true });
    expect(await client.lookup(WATER)).toEqual({ status: 'offline' });
    await time.advance(1_000);
    http.replies.set(MISSING, { status: 500, body: 'x' });
    expect(await client.lookup(MISSING)).toEqual({ status: 'error', kind: 'http' });
  });

  it('an invalid barcode sends nothing', async () => {
    const { client, http } = setup();
    expect(await client.lookup('12ab')).toEqual({ status: 'error', kind: 'parse' });
    expect(await client.resolveBarcode('12ab')).toEqual({ kind: 'invalid' });
    expect(http.requests).toHaveLength(0);
  });
});

async function mapped() {
  const { mapResponse } = await import('./mapProduct');
  const r = mapResponse(TUNA, 200, tuna, '2026-01-01T00:00:00.000Z');
  if (r.status !== 'found') throw new Error('fixture');
  return r.entry;
}

describe('rate limiting', () => {
  it('at most 10 requests in any rolling 60 s and 1 s apart', async () => {
    const { client, http, time } = setup();
    const results = [];
    for (let i = 0; i < 12; i++) {
      results.push(await client.lookup(`10000000000${String(i).padStart(2, '0')}`));
      await time.advance(1_000);
    }
    expect(http.requests).toHaveLength(10);
    expect(results.slice(10).map((r) => r.status)).toEqual(['rateLimited', 'rateLimited']);
    expect(results[10]).toEqual({ status: 'rateLimited', retryAt: '2026-11-24T09:01:00.000Z' });
    await time.advance(48_000); // now 09:01:00: the first slot of the window frees up
    expect(await client.lookup('2000000000001')).toMatchObject({ status: 'notFound' });
    // Less than 1 s after the previous request: refused.
    expect(await client.lookup('2000000000002')).toEqual({
      status: 'rateLimited',
      retryAt: '2026-11-24T09:01:01.000Z',
    });
    expect(http.requests).toHaveLength(11);
  });

  it('429 sets a 5 min backoff, doubling on repeat, cleared by a success', async () => {
    const { client, http, time, deps } = setup();
    http.replies.set(TUNA, [
      { status: 429, body: null },
      { status: 503, body: null },
      { status: 200, body: tuna },
    ]);
    expect(await client.lookup(TUNA)).toEqual({
      status: 'rateLimited',
      retryAt: '2026-11-24T09:05:00.000Z',
    });
    expect(deps.meta.rows.get('offBackoffUntil')).toBe('2026-11-24T09:05:00.000Z');
    await time.advance(60_000);
    expect(await client.lookup(WATER)).toMatchObject({ status: 'rateLimited' });
    expect(http.requests).toHaveLength(1); // nothing sent during the backoff
    await time.advance(4 * 60_000);
    expect(await client.lookup(TUNA)).toEqual({
      status: 'rateLimited',
      retryAt: '2026-11-24T09:15:00.000Z', // 10 min
    });
    await time.advance(10 * 60_000);
    expect(await client.lookup(TUNA)).toMatchObject({ status: 'found' });
    expect(deps.meta.rows.get('offBackoffUntil')).toBeNull();
  });
});

describe('resolveBarcode (9.1)', () => {
  it('known product first, offline too', async () => {
    const { client, deps, http, state } = setup();
    state.online = false;
    await deps.products.put(product());
    expect(await client.resolveBarcode(TUNA)).toMatchObject({ kind: 'known' });
    expect(http.requests).toHaveLength(0);
  });

  it('found online -> foundNew; not found -> online', async () => {
    const { client, time } = setup();
    expect(await client.resolveBarcode(TUNA)).toMatchObject({
      kind: 'foundNew',
      cache: { name: 'atum em posta em óleo vegetal' },
    });
    await time.advance(1_000);
    expect(await client.resolveBarcode(MISSING)).toEqual({ kind: 'online' });
  });

  it('offline -> enqueued, kind offline', async () => {
    const { client, deps } = setup({ online: false });
    expect(await client.resolveBarcode(WATER)).toEqual({ kind: 'offline' });
    expect(deps.pendingLookups.rows.get(WATER)).toMatchObject({ attempts: 0, productId: null });
  });

  it('rate-limited -> offline variant, enqueued', async () => {
    const { client, deps, http } = setup();
    http.replies.set(TUNA, { status: 429, body: null });
    expect(await client.resolveBarcode(TUNA)).toEqual({ kind: 'offline' });
    expect(deps.pendingLookups.rows.has(TUNA)).toBe(true);
  });

  it('after 4 s the flow continues; the late result is cached and never overwrites the typed name', async () => {
    const { client, deps, http, time } = setup();
    http.replies.set(TUNA, { hang: true });
    const pending = client.resolveBarcode(TUNA);
    await time.advance(UI_DEADLINE_MS);
    expect(await pending).toEqual({ kind: 'offline' });
    expect(deps.pendingLookups.rows.has(TUNA)).toBe(true);

    // The user names the product by hand and saves it while the request is still running.
    await deps.products.put(product({ name: 'Atum da avó' }));
    http.release(TUNA, { status: 200, body: tuna });
    await time.advance(0);

    expect(deps.scanCache.rows.get(TUNA)?.name).toBe('atum em posta em óleo vegetal');
    const saved = deps.products.rows.get('p1')!;
    expect(saved.name).toBe('Atum da avó');
    expect(saved.source).toBe('manual');
    expect(saved.massG).toBeNull();
    expect(saved.suggestionState).toBe('available');
    expect(deps.pendingLookups.rows.has(TUNA)).toBe(false);
  });

  it('a found entry older than 180 days refreshes in the background, cache only', async () => {
    const { client, deps, http } = setup();
    await deps.scanCache.put({
      ...(await mapped()),
      fetchedAt: '2026-01-01T00:00:00.000Z',
      name: 'Old',
    });
    expect(await client.resolveBarcode(TUNA)).toMatchObject({
      kind: 'foundNew',
      cache: { name: 'Old' },
    });
    await new Promise((r) => setTimeout(r, 0));
    expect(http.requests).toHaveLength(1);
    expect(deps.scanCache.rows.get(TUNA)?.name).toBe('atum em posta em óleo vegetal');
    await client.resolveBarcode(TUNA);
    expect(http.requests).toHaveLength(1);
  });
});

describe('lookup queue', () => {
  it('saved offline -> drained on reconnect -> suggestion attached, name untouched', async () => {
    const { client, queue, deps, state, http } = setup({ online: false });
    expect(await client.resolveBarcode(TUNA)).toEqual({ kind: 'offline' });
    await deps.products.put(product());
    await queue.enqueue(TUNA, 'p1');
    expect(await queue.drain()).toBe(0); // still offline
    expect(http.requests).toHaveLength(0);

    let online: (v: boolean) => void = () => undefined;
    const detach = attachQueueTriggers(
      { onResume: () => () => undefined, onOnlineChange: (cb) => ((online = cb), () => undefined) },
      queue,
    );
    state.online = true;
    online(true);
    await new Promise((r) => setTimeout(r, 0));
    await queue.drain();
    expect(http.requests).toHaveLength(1);
    expect(deps.pendingLookups.rows.size).toBe(0);
    expect(deps.products.rows.get('p1')).toMatchObject({
      name: 'Atum da avó',
      suggestionState: 'available',
    });
    detach();
  });

  it('drains on start-up and on resume', async () => {
    const { queue, deps, state, http } = setup({ online: false });
    await queue.enqueue(WATER, null);
    let resume: () => void = () => undefined;
    attachQueueTriggers(
      { onResume: (cb) => ((resume = cb), () => undefined), onOnlineChange: () => () => undefined },
      queue,
    );
    await new Promise((r) => setTimeout(r, 0));
    expect(http.requests).toHaveLength(0); // start-up drain ran offline
    state.online = true;
    resume();
    await new Promise((r) => setTimeout(r, 0));
    await queue.drain();
    expect(http.requests).toHaveLength(1);
    expect(deps.pendingLookups.rows.size).toBe(0);
    expect(deps.scanCache.rows.get(WATER)?.categoryHint).toBe('cat_water');
  });

  it('errors back off 5 min x 4^(n-1), capped at 24 h, removed after 6 attempts', async () => {
    expect([1, 2, 3, 4, 5, 6].map(retryDelayMs)).toEqual([
      300_000, 1_200_000, 4_800_000, 19_200_000, 76_800_000, 86_400_000,
    ]);
    const { queue, deps, http, time } = setup();
    http.replies.set(TUNA, { status: 500, body: null });
    await queue.enqueue(TUNA, null);
    for (let attempt = 1; attempt <= 5; attempt++) {
      await queue.drain();
      const row = deps.pendingLookups.rows.get(TUNA)!;
      expect(row.attempts).toBe(attempt);
      expect(Date.parse(row.nextAttemptAt) - time.nowMs()).toBe(retryDelayMs(attempt));
      expect(await queue.drain()).toBe(0); // not due yet: no request
      await time.advance(retryDelayMs(attempt));
    }
    expect(http.requests).toHaveLength(5);
    await queue.drain();
    expect(deps.pendingLookups.rows.has(TUNA)).toBe(false);
  });

  it('at most 10 per drain, oldest first, paced 1 s apart', async () => {
    const { queue, deps, http, time } = setup();
    for (let i = 0; i < 12; i++) {
      await queue.enqueue(`30000000000${String(i).padStart(2, '0')}`, null);
      await time.advance(1);
    }
    const draining = queue.drain();
    await time.advance(20_000);
    expect(await draining).toBe(10);
    expect(http.requests).toHaveLength(10);
    expect(new URL(http.requests[0]!.url).pathname).toContain('3000000000000');
    expect(deps.pendingLookups.rows.size).toBe(2);
  });

  it('a deleted product drops its entry without a request; clear() empties the queue', async () => {
    const { queue, deps, http } = setup();
    await deps.products.put(product({ deletedAt: '2026-11-24T09:00:00.000Z' }));
    await queue.enqueue(TUNA, 'p1');
    await queue.drain();
    expect(http.requests).toHaveLength(0);
    expect(deps.pendingLookups.rows.size).toBe(0);
    await queue.enqueue(WATER, null);
    await queue.clear();
    expect(deps.pendingLookups.rows.size).toBe(0);
  });

  it('a dismissed suggestion is not raised again', async () => {
    const { queue, deps } = setup();
    await deps.products.put(product({ suggestionState: 'dismissed' }));
    await queue.enqueue(TUNA, 'p1');
    await queue.drain();
    expect(deps.products.rows.get('p1')?.suggestionState).toBe('dismissed');
  });
});
