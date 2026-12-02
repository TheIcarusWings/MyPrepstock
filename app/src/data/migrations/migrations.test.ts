// SPDX-License-Identifier: GPL-3.0-only
// Migration tests (docs/architecture.md 6.2 rule 6): build a version n−1 database from a fixture,
// open it with the version-n code, assert the result. Version 2 is the go-bag lift
// (docs/design/go-bag.md G 2.3, G 11 "Migration"); version 3 is the label check (docs/design/
// label-check.md §5.1, §5.2, §6.5); version 4 is the shopping list (docs/design/shopping-list.md
// SL 9.2); a dummy version 5 exercises the generic harness, E12 (upgrade failed) and E13 (newer
// version).
import { describe, expect, it, vi } from 'vitest';
import type { Transaction } from 'dexie';
import { computeHomeReadiness } from '../../domain/bag';
import { computeReadiness } from '../../domain/readiness';
import type { Location, Product, ScanCacheEntry, StockEvent } from '../../domain/types';
import { sampleData } from '../../test/dataHarness';
import { makeDb } from '../../test/makeDb';
import { openDatabase, storedSchemaVersion, VERSIONS, type SchemaVersionDef } from '../db';
import { STORES_V1, STORES_V2, STORES_V3, STORES_V4 } from '../schema';
import { liftExportData, liftV1toV2, liftV2toV3, liftV3toV4, NewerVersionError, ROW_MIGRATIONS, type ExportData, type RowMigration } from './rows';

const V1 = VERSIONS.filter((v) => v.version === 1);
const UP_TO_2 = VERSIONS.filter((v) => v.version <= 2);
const UP_TO_3 = VERSIONS.filter((v) => v.version <= 3);
const LABEL_FIELDS = ['sizeSource', 'energySource', 'massKind', 'checkedAt', 'dismissedFlags'] as const;
const BAG_FIELDS = ['isBag', 'bagType', 'keptIn', 'targetHours', 'people', 'includePets', 'countsTowardHome', 'checklist'] as const;

/** Appendix A as a version 1 database holds it: locations without the bag fields. */
function v1Data(edit: (locations: Record<string, unknown>[]) => void = () => undefined): ExportData {
  const data = sampleData();
  const locations = data.locations.map((l) => {
    const row: Record<string, unknown> = { ...l };
    for (const f of BAG_FIELDS) delete row[f];
    return row;
  });
  edit(locations);
  // Version 1 had no corrections store (it came with version 3) and no shopping list (version 4).
  const { labelCorrections: _none, shoppingItems: _list, ...rest } = data;
  void _none;
  void _list;
  return { ...rest, locations: locations as unknown as Location[] } as ExportData;
}

/** Builds a database at `versions` from fixture rows, then closes it. */
async function buildAt(name: string, versions: readonly SchemaVersionDef[], data: ExportData) {
  const db = makeDb(versions, name);
  await db.open();
  for (const [table, rows] of Object.entries(data)) await db.table(table).bulkAdd(rows);
  db.close();
}

const readinessOf = (data: ExportData) => ({
  household: data.household[0] as ExportData['household'][number],
  pets: data.pets,
  settings: data.settings[0] as ExportData['settings'][number],
  categories: data.categories,
  products: data.products,
  batches: data.batches,
  today: '2026-11-24',
});

describe('version 2: go-bags (G 2.3)', () => {
  it('a v1 database of Appendix A opens as v2: every location has the defaults, the Go-bag is a bag', async () => {
    const name = `mig2-${Date.now()}-a`;
    const v1 = v1Data();
    await buildAt(name, V1, v1);
    expect(await storedSchemaVersion(name)).toBe(1);
    const db = makeDb(UP_TO_2, name);
    expect(await openDatabase(db)).toMatchObject({ status: 'ok', upgradedFrom: 1 });
    expect(db.verno).toBe(2);
    const locations = (await db.locations.toArray()).sort((a, b) => a.sortOrder - b.sortOrder);
    expect(locations.map((l) => [l.id, l.isBag])).toEqual([
      ['loc_pantry', false],
      ['loc_garage', false],
      ['loc_go_bag', true],
      ['loc_bathroom', false],
    ]);
    for (const l of locations) {
      expect(l).toMatchObject({ bagType: 'home', keptIn: null, targetHours: 72, people: null, includePets: false, countsTowardHome: true, checklist: 'preset' });
    }
    // No updatedAt bump and no change-log row.
    const before = new Map((v1.locations as Location[]).map((l) => [l.id, l.updatedAt]));
    for (const l of locations) expect(l.updatedAt).toBe(before.get(l.id));
    expect(await db.changeLog.count()).toBe(0);
    // B20: home readiness is the same before and after the upgrade.
    const after = computeHomeReadiness({ ...readinessOf(v1), locations });
    expect(after).toEqual(computeReadiness(readinessOf(v1)));
    expect(after.water.days).toBe(5.2);
    expect(after.food.days).toBe(6);
    db.close();
  });

  it('a renamed Go-bag and a deleted one stay plain locations', async () => {
    for (const edit of [
      (l: Record<string, unknown>) => Object.assign(l, { nameKey: null, name: 'Mochila' }),
      (l: Record<string, unknown>) => Object.assign(l, { deletedAt: '2026-10-01T10:00:00.000Z' }),
    ]) {
      const name = `mig2-${Date.now()}-${Math.random()}`;
      const data = v1Data((locations) => {
        const bag = locations.find((l) => l.id === 'loc_go_bag');
        if (bag) edit(bag);
      });
      // A deleted location cannot hold live batches: move them first, as the app would have.
      if (data.locations.find((l) => l.id === 'loc_go_bag')?.deletedAt) {
        data.batches = data.batches.map((b) => (b.locationId === 'loc_go_bag' ? { ...b, locationId: 'loc_pantry' } : b));
      }
      await buildAt(name, V1, data);
      const db = makeDb(UP_TO_2, name);
      expect((await openDatabase(db)).status).toBe('ok');
      const bag = await db.locations.get('loc_go_bag');
      expect(bag?.isBag).toBe(false);
      expect(bag?.targetHours).toBe(72);
      expect(await db.changeLog.count()).toBe(0);
      db.close();
    }
  });

  it('a user location called "Go-bag" is not flagged', () => {
    const data = v1Data((locations) => {
      locations.push({ id: 'loc_user', createdAt: '2026-10-01T10:00:00.000Z', updatedAt: '2026-10-01T10:00:00.000Z', deletedAt: null, nameKey: null, name: 'Go-bag', sortOrder: 4 });
    });
    const lifted = liftV1toV2(data);
    expect(lifted.locations.find((l) => l.id === 'loc_user')?.isBag).toBe(false);
  });

  it('import of a v1 file runs the same lift; a v4 file is untouched; a v5 file is refused', () => {
    expect(ROW_MIGRATIONS[2]).toBe(liftV1toV2);
    const lifted = liftExportData(v1Data(), 1);
    expect(lifted.locations.find((l) => l.id === 'loc_go_bag')?.isBag).toBe(true);
    expect(liftExportData(sampleData(), 4)).toEqual(sampleData());
    expect(() => liftExportData(sampleData(), 5)).toThrow(NewerVersionError);
  });

  it('STORES_V2 keeps every store and index of STORES_V1 (no index change)', () => {
    expect(STORES_V2).toEqual(STORES_V1);
  });
});

/* ------------------------------------------------------------------ version 3: the label check */

/** Appendix A as a version 2 database holds it: products and events without the v3 fields. */
function v2Data(): ExportData {
  const data = sampleData();
  const products = data.products.map((p) => {
    const row: Record<string, unknown> = { ...p };
    for (const f of LABEL_FIELDS) delete row[f];
    return row;
  });
  const { labelCorrections: _gone, shoppingItems: _list, ...rest } = data;
  void _gone;
  void _list;
  return { ...rest, products } as unknown as ExportData;
}

const TUNA_CACHE: ScanCacheEntry = {
  barcode: '5601029004014',
  status: 'found',
  fetchedAt: '2026-09-01T10:00:00.000Z',
  name: 'Atum',
  brand: null,
  quantityText: '120 g (78 g)',
  volumeMl: null,
  massG: 120,
  kcalPer100: 197,
  kcalBasis: 'g',
  categoryHint: 'cat_food',
  lang: 'pt',
};

describe('version 3: label check (label-check.md §5.1)', () => {
  it('a v2 database opens as v3: sources from the scan cache, previous dates on events, an empty corrections store', async () => {
    const name = `mig3-${Date.now()}-a`;
    const v2 = v2Data();
    // Two products with a barcode: one from Open Food Facts whose numbers still equal the cache,
    // one whose mass was changed by hand afterwards.
    const atum = v2.products.find((p) => p.id === 'p_atum') as Product;
    Object.assign(atum, { barcode: '5601029004014', source: 'off', massG: 120, volumeMl: null, kcalPerUnit: null, kcalPer100: 197, kcalBasis: 'g' });
    const event = {
      id: 'ev1', createdAt: '2026-10-01T10:00:00.000Z', updatedAt: '2026-10-01T10:00:00.000Z', deletedAt: null,
      groupId: 'g1', productId: 'p_atum', batchId: v2.batches[0]?.id ?? 'b', type: 'add', quantityDelta: 1, quantityBefore: 0,
      locationId: 'loc_pantry', expiryDate: null, filledOn: null, previousFilledOn: null, previousLocationId: null,
      occurredAt: '2026-10-01T10:00:00.000Z',
    };
    v2.stockEvents = [event as unknown as StockEvent];
    const db2 = makeDb(UP_TO_2, name);
    await db2.open();
    for (const [table, rows] of Object.entries(v2)) await db2.table(table).bulkAdd(rows);
    await db2.table('scanCache').add(TUNA_CACHE);
    db2.close();
    expect(await storedSchemaVersion(name)).toBe(2);

    const db = makeDb(UP_TO_3, name);
    expect(await openDatabase(db)).toMatchObject({ status: 'ok', upgradedFrom: 2 });
    expect(db.verno).toBe(3);
    const lifted = await db.products.get('p_atum');
    expect(lifted).toMatchObject({ sizeSource: 'off', energySource: 'off', massKind: null, checkedAt: null, dismissedFlags: [] });
    for (const p of await db.products.toArray()) {
      for (const f of LABEL_FIELDS) expect(p).toHaveProperty(f);
      if (p.id === 'p_atum') continue;
      expect(p.sizeSource).toBe(p.massG !== null || p.volumeMl !== null ? 'user' : null);
      expect(p.energySource).toBe(p.kcalPer100 !== null || p.kcalPerUnit !== null ? 'user' : null);
    }
    expect(await db.stockEvents.get('ev1')).toMatchObject({ previousExpiryDate: null, previousExpiryPrecision: null });
    expect(await db.labelCorrections.count()).toBe(0);
    // A deterministic lift of synced rows: no updatedAt bump, no change-log row.
    expect(lifted?.updatedAt).toBe(atum.updatedAt);
    expect(await db.changeLog.count()).toBe(0);
    db.close();
  });

  it('a value changed after the scan is typed by you', async () => {
    const name = `mig3-${Date.now()}-b`;
    const v2 = v2Data();
    const atum = v2.products.find((p) => p.id === 'p_atum') as Product;
    Object.assign(atum, { barcode: '5601029004014', source: 'off', massG: 490, volumeMl: null, kcalPerUnit: null, kcalPer100: 59, kcalBasis: 'g' });
    const db2 = makeDb(UP_TO_2, name);
    await db2.open();
    for (const [table, rows] of Object.entries(v2)) await db2.table(table).bulkAdd(rows);
    await db2.table('scanCache').add(TUNA_CACHE);
    db2.close();
    const db = makeDb(UP_TO_3, name);
    expect((await openDatabase(db)).status).toBe('ok');
    expect(await db.products.get('p_atum')).toMatchObject({ sizeSource: 'user', energySource: 'user' });
    db.close();
  });

  it('a v2 or v1 file lifts to v3: sources, events and an empty corrections list; a v3 file is untouched', () => {
    expect(ROW_MIGRATIONS[3]).toBe(liftV2toV3);
    const lifted = liftExportData(v2Data(), 2);
    expect(lifted.labelCorrections).toEqual([]);
    expect(lifted).toEqual(sampleData());
    const fromV1 = liftExportData(v1Data(), 1);
    expect(fromV1.labelCorrections).toEqual([]);
    expect(fromV1.products.every((p) => Array.isArray(p.dismissedFlags))).toBe(true);
    // Without a cache, an Open Food Facts product's size and per-100 energy count as from Open Food Facts.
    const off = liftV2toV3({ ...v2Data(), products: [{ ...(v2Data().products[0] as Product), source: 'off', massG: 400, kcalPer100: 98, kcalBasis: 'g', kcalPerUnit: null }] });
    expect(off.products[0]).toMatchObject({ sizeSource: 'off', energySource: 'off' });
  });

  it('STORES_V3 adds the labelCorrections store keyed by the barcode and keeps the rest', () => {
    expect(STORES_V3).toEqual({ ...STORES_V2, labelCorrections: 'id' });
  });
});

/* ------------------------------------------------------------------ version 4: the shopping list */

/** Appendix A as a version 3 database holds it: no shopping list. */
function v3Data(): ExportData {
  const { shoppingItems: _none, ...rest } = sampleData();
  void _none;
  return rest as unknown as ExportData;
}

describe('version 4: shopping list (shopping-list.md SL 9.2)', () => {
  it('a v3 database opens as v4 with an empty shoppingItems store; no row changes, no change log', async () => {
    const name = `mig4-${Date.now()}-a`;
    const v3 = v3Data();
    await buildAt(name, UP_TO_3, v3);
    expect(await storedSchemaVersion(name)).toBe(3);
    const db = makeDb(VERSIONS, name);
    expect(await openDatabase(db)).toMatchObject({ status: 'ok', upgradedFrom: 3 });
    expect(db.verno).toBe(4);
    expect(await db.shoppingItems.count()).toBe(0);
    for (const table of ['products', 'batches', 'locations', 'categories', 'settings'] as const) {
      const rows = await db.table(table).toArray();
      expect(rows).toEqual(expect.arrayContaining((v3[table] as unknown[]).map((r) => expect.objectContaining(r as object))));
      expect(rows).toHaveLength(v3[table].length);
    }
    expect(await db.changeLog.count()).toBe(0);
    db.close();
  });

  it('a v3 file lifts to v4 with an empty list; nothing else changes', () => {
    expect(ROW_MIGRATIONS[4]).toBe(liftV3toV4);
    const lifted = liftExportData(v3Data(), 3);
    expect(lifted.shoppingItems).toEqual([]);
    expect(lifted).toEqual(sampleData());
    // Idempotent: a list already there is kept.
    const row = { id: 'water_home', kind: 'auto' } as unknown as ExportData['shoppingItems'][number];
    expect(liftV3toV4({ ...sampleData(), shoppingItems: [row] }).shoppingItems).toEqual([row]);
  });

  it('STORES_V4 adds the shoppingItems store keyed by the line id and keeps the rest', () => {
    expect(STORES_V4).toEqual({ ...STORES_V3, shoppingItems: 'id' });
  });
});

/* ------------------------------------------------------------------ the generic harness, dummy v5 */

/** Dummy row transform v4 → v5: every product gains `shelfLifeDays: null`. */
const toV5: RowMigration = (data) => ({
  ...data,
  products: data.products.map((p) => ({ ...p, shelfLifeDays: null })),
});

const STORES_V5 = { ...STORES_V4, products: `${STORES_V4.products}, shelfLifeDays` };

const dummyV5: SchemaVersionDef = {
  version: 5,
  stores: STORES_V5,
  upgrade: async (tx: Transaction) => {
    await tx.table('products').toCollection().modify((p: Record<string, unknown>) => {
      Object.assign(p, toV5({ products: [p] } as unknown as ExportData).products[0]);
      p.updatedAt = new Date(Date.parse(p.updatedAt as string) + 1).toISOString();
    });
  },
};

describe('migration harness (§6.2)', () => {
  it('opens a v4 database with v5 code: rows lifted, index usable, pre-upgrade hook called first', async () => {
    const name = `mig-${Date.now()}-a`;
    await buildAt(name, VERSIONS, sampleData());
    expect(await storedSchemaVersion(name)).toBe(4);
    const order: string[] = [];
    const db = makeDb([...VERSIONS, dummyV5], name);
    const result = await openDatabase(db, {
      onBeforeUpgrade: async (old) => {
        order.push(`copy-v${old}`);
      },
    });
    expect(result).toMatchObject({ status: 'ok', upgradedFrom: 4 });
    expect(order).toEqual(['copy-v4']);
    expect(db.verno).toBe(5);
    const p = (await db.products.get('p_atum')) as unknown as Record<string, unknown>;
    expect(p.shelfLifeDays).toBeNull();
    expect(p.updatedAt).toBe('2026-09-12T10:00:00.001Z');
    expect(await db.products.where('shelfLifeDays').equals(0).count()).toBe(0);
    expect(await db.batches.count()).toBe(25);
    db.close();
  });

  it('import lifts an older file with the same row transforms', () => {
    const lifted = liftExportData(sampleData(), 4, 5, { 5: toV5 });
    expect((lifted.products[0] as unknown as Record<string, unknown>).shelfLifeDays).toBeNull();
    expect(liftExportData(sampleData(), 4)).toEqual(sampleData());
    expect(() => liftExportData(sampleData(), 6, 5)).toThrow(NewerVersionError);
  });

  it('E12: a failing upgrade reports upgradeFailed and leaves the v4 data intact', async () => {
    const name = `mig-${Date.now()}-b`;
    await buildAt(name, VERSIONS, sampleData());
    const broken: SchemaVersionDef = { ...dummyV5, upgrade: () => Promise.reject(new Error('boom')) };
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const result = await openDatabase(makeDb([...VERSIONS, broken], name));
    spy.mockRestore();
    expect(result.status).toBe('upgradeFailed');
    expect(await storedSchemaVersion(name)).toBe(4);
    const v4 = makeDb(VERSIONS, name);
    expect(await openDatabase(v4)).toMatchObject({ status: 'ok' });
    expect(await v4.products.count()).toBe(20);
    v4.close();
  });

  it('E12: a failing go-bag upgrade leaves the v1 data intact', async () => {
    const name = `mig-${Date.now()}-b1`;
    await buildAt(name, V1, v1Data());
    const broken: SchemaVersionDef[] = [...V1, { version: 2, stores: STORES_V2, upgrade: () => Promise.reject(new Error('boom')) }];
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const result = await openDatabase(makeDb(broken, name));
    spy.mockRestore();
    expect(result).toMatchObject({ status: 'upgradeFailed', storedVersion: 1 });
    expect(await storedSchemaVersion(name)).toBe(1);
  });

  it('E13: a database from a newer version is not opened', async () => {
    const name = `mig-${Date.now()}-c`;
    await buildAt(name, [...VERSIONS, dummyV5], sampleData());
    const db = makeDb(VERSIONS, name);
    expect(await openDatabase(db)).toEqual({ status: 'newerVersion', storedVersion: 5 });
    expect(db.isOpen()).toBe(false);
  });

  it('probing a database that does not exist does not create it', async () => {
    const name = `mig-${Date.now()}-d`;
    expect(await storedSchemaVersion(name)).toBeNull();
    expect(await storedSchemaVersion(name)).toBeNull();
    const dbs = await indexedDB.databases();
    expect(dbs.some((d) => d.name === name)).toBe(false);
  });

  it('E15: no IndexedDB reports unavailable', async () => {
    const missing = await openDatabase(makeDb(), { idb: null as unknown as IDBFactory });
    expect(missing.status).toBe('unavailable');
  });
});
