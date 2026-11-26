// SPDX-License-Identifier: GPL-3.0-only
// Seeding (§6.1), dump round-trip (§10.4/10.5), queries (§11.2), live queries, change-log pruning (§7.3)
// and the start-up open (§6.2).
import { describe, expect, it } from 'vitest';
import { type Harness, loadSample, sampleData, setupData } from '../test/dataHarness';
import { createFakeClock } from '../test/fakeClock';
import { latestChangeSeq, pruneChangeLog } from './changeLog';
import { createDb } from './db';
import { buildExportFile, readAll, replaceAll } from './dump';
import { newId } from './ids';
import { observe } from './live';
import { useStock } from './operations';
import {
  counts,
  currentKitReview,
  findProductByBarcode,
  inventorySnapshot,
  isDatabaseEmpty,
  lastCompletedKitReview,
  productWithBatches,
} from './queries';
import { kitReviewsRepository } from './repositories';
import { defaultsFromLocale, seedIfNew } from './seed';
import { startData } from './startup';

describe('seed (§6.1)', () => {
  it('seeds once: device id, 7 categories, 4 locations, settings, household, meta; epoch stamps; logged', async () => {
    const h = await setupData();
    expect(await h.db.categories.count()).toBe(7);
    expect((await h.db.locations.toArray()).map((l) => l.id)).toEqual(['loc_bathroom', 'loc_garage', 'loc_go_bag', 'loc_pantry']);
    const settings = await h.db.settings.get('settings');
    expect(settings).toMatchObject({ targetDays: 7, onboardingCompletedAt: null, createdAt: '1970-01-01T00:00:00.000Z', updatedAt: '1970-01-01T00:00:00.000Z' });
    expect(await h.db.household.get('household')).toMatchObject({ adults: 2, children: 0 });
    expect((await h.db.meta.get('snapshot'))?.value).toEqual({ lastWrittenAt: null, lastDailyOn: null, lastSeq: 0, lastError: null });
    expect(await h.db.changeLog.count()).toBe(13);
    expect(await seedIfNew()).toBe(false);
    expect(await h.db.changeLog.count()).toBe(13);
    expect(await isDatabaseEmpty()).toBe(true);
  });

  it('language and preset defaults follow the device locale', () => {
    expect(defaultsFromLocale(['pt-PT'])).toEqual({ language: 'pt-PT', countryPresetId: 'pt' });
    expect(defaultsFromLocale(['pt-BR'])).toEqual({ language: 'pt-PT', countryPresetId: 'custom' });
    expect(defaultsFromLocale(['en-GB', 'pt-PT'])).toEqual({ language: 'en', countryPresetId: 'custom' });
    expect(defaultsFromLocale(['en-PT'])).toEqual({ language: 'en', countryPresetId: 'pt' });
  });

  it('newId is a lower-case UUIDv7, increasing', () => {
    const a = newId();
    const b = newId();
    expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(b > a).toBe(true);
  });
});

describe('dump (§10.4, §10.5)', () => {
  it('readAll → replaceAll round-trips byte-identical data, tombstones included', async () => {
    const h: Harness = await setupData();
    await loadSample();
    await useStock('p_agua15', 8); // a tombstone and events
    const before = JSON.stringify(await readAll());
    const deviceId = (await h.db.meta.get('deviceId'))?.value;
    await replaceAll(JSON.parse(before));
    expect(JSON.stringify(await readAll())).toBe(before);

    // Into another database too.
    expect((await h.db.meta.get('deviceId'))?.value).toBe(deviceId);
    const other = await setupData();
    const otherDevice = (await other.db.meta.get('deviceId'))?.value;
    await replaceAll(JSON.parse(before));
    expect(JSON.stringify(await readAll())).toBe(before);
    expect((await other.db.meta.get('deviceId'))?.value).toBe(otherDevice);
  });

  it('replaceAll keeps the device id and logs every row', async () => {
    const h = await setupData();
    const deviceId = (await h.db.meta.get('deviceId'))?.value;
    const n = await h.db.changeLog.count();
    const data = sampleData();
    await replaceAll(data);
    expect((await h.db.meta.get('deviceId'))?.value).toBe(deviceId);
    const rows = Object.values(data).reduce((s, list) => s + list.length, 0);
    expect(await h.db.changeLog.count()).toBe(n + rows);
  });

  it('buildExportFile builds the §10.5.1 envelope with the seq it covers', async () => {
    const h = await setupData();
    await loadSample();
    const { file, seq } = await buildExportFile('snapshot', '1.0.0');
    expect(file).toMatchObject({ format: 'myprepstock-backup', formatVersion: 1, schemaVersion: 2, kind: 'snapshot', appVersion: '1.0.0', exportedAt: h.clock.now() });
    expect(file.counts).toMatchObject({ products: 20, batches: 25, locations: 4, categories: 7, household: 1, settings: 1 });
    expect(seq).toBe(await latestChangeSeq());
  });
});

describe('queries (§11.2)', () => {
  it('inventorySnapshot, counts, productWithBatches, findProductByBarcode', async () => {
    await setupData();
    await loadSample();
    const inv = await inventorySnapshot();
    expect(inv.products).toHaveLength(20);
    expect(inv.batches).toHaveLength(25);
    expect(inv.locations).toHaveLength(4);
    expect(await counts()).toEqual({ productsWithStock: 20, liveBatches: 25, locationsInUse: 4 });
    await useStock('p_mel', 1); // Mel becomes a placeholder
    expect(await counts()).toEqual({ productsWithStock: 19, liveBatches: 24, locationsInUse: 4 });
    const atum = await useStock('p_atum', 1);
    const view = await productWithBatches('p_atum');
    expect(view?.batches.map((b) => b.quantity)).toEqual([9]);
    expect(view?.events.map((e) => e.groupId)).toEqual([atum]);
    expect((await findProductByBarcode('5601045300150'))?.id).toBe('p_agua15');
    expect(await findProductByBarcode('0000000000000')).toBeNull();
    expect(await productWithBatches('missing')).toBeNull();
    expect(await isDatabaseEmpty()).toBe(false);
  });

  it('kit reviews: one in progress; last completed', async () => {
    const h = await setupData();
    const r = await kitReviewsRepository.start(['dates', 'lightPower']);
    expect(await kitReviewsRepository.start(['dates'])).toEqual(r);
    expect((await currentKitReview())?.id).toBe(r.id);
    await kitReviewsRepository.setCheck(r.id, 'dates', true);
    h.clock.advance(1000);
    await kitReviewsRepository.complete(r.id, '2026-11-24');
    expect(await currentKitReview()).toBeNull();
    expect((await lastCompletedKitReview())?.completedOn).toBe('2026-11-24');
  });

  it('observe re-runs a query after a committed write', async () => {
    await setupData();
    await loadSample();
    const seen: number[] = [];
    const stop = observe(
      async () => (await productWithBatches('p_atum'))?.batches[0]?.quantity ?? 0,
      (q) => seen.push(q),
    );
    await waitFor(() => seen.length === 1);
    await useStock('p_atum', 2);
    await waitFor(() => seen.length === 2);
    stop();
    expect(seen).toEqual([10, 8]);
  });
});

async function waitFor(cond: () => boolean, ms = 2000): Promise<void> {
  const end = Date.now() + ms;
  while (!cond()) {
    if (Date.now() > end) throw new Error('timeout');
    await new Promise((r) => setTimeout(r, 5));
  }
}

describe('change log (§7.3)', () => {
  it('prunes the oldest entries beyond the maximum', async () => {
    const h = await setupData();
    await loadSample();
    const total = await h.db.changeLog.count();
    const newest = await latestChangeSeq();
    expect(await pruneChangeLog(10)).toBe(total - 10);
    expect(await h.db.changeLog.count()).toBe(10);
    expect(await latestChangeSeq()).toBe(newest);
    expect(await pruneChangeLog(10)).toBe(0);
  });
});

describe('startData (§11.4 step 2)', () => {
  it('opens, seeds a new database, and reopens without seeding again', async () => {
    const name = `start-${Date.now()}`;
    const clock = createFakeClock();
    const first = await startData({ db: createDb(name), clock });
    expect(first).toMatchObject({ status: 'ok', created: true, seeded: true, upgradedFrom: null });
    if (first.status === 'ok') first.db.close();
    const second = await startData({ db: createDb(name), clock });
    expect(second).toMatchObject({ status: 'ok', created: false, seeded: false });
  });
});
