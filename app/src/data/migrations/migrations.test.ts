// SPDX-License-Identifier: GPL-3.0-only
// Migration tests (docs/architecture.md 6.2 rule 6): build a version n−1 database from a fixture,
// open it with the version-n code, assert the result. Version 2 is the go-bag lift
// (docs/design/go-bag.md G 2.3, G 11 "Migration"); a dummy version 3 exercises the generic harness,
// E12 (upgrade failed) and E13 (newer version).
import { describe, expect, it, vi } from 'vitest';
import type { Transaction } from 'dexie';
import { computeHomeReadiness } from '../../domain/bag';
import { computeReadiness } from '../../domain/readiness';
import type { Location } from '../../domain/types';
import { sampleData } from '../../test/dataHarness';
import { makeDb } from '../../test/makeDb';
import { openDatabase, storedSchemaVersion, VERSIONS, type SchemaVersionDef } from '../db';
import { STORES_V1, STORES_V2 } from '../schema';
import { liftExportData, liftV1toV2, NewerVersionError, ROW_MIGRATIONS, type ExportData, type RowMigration } from './rows';

const V1 = VERSIONS.filter((v) => v.version === 1);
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
  return { ...data, locations: locations as unknown as Location[] };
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
    const db = makeDb(VERSIONS, name);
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
      const db = makeDb(VERSIONS, name);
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

  it('import of a v1 file runs the same lift; a v2 file is untouched; a v3 file is refused', () => {
    expect(ROW_MIGRATIONS[2]).toBe(liftV1toV2);
    const lifted = liftExportData(v1Data(), 1);
    expect(lifted.locations.find((l) => l.id === 'loc_go_bag')?.isBag).toBe(true);
    expect(liftExportData(sampleData(), 2)).toEqual(sampleData());
    expect(() => liftExportData(sampleData(), 3)).toThrow(NewerVersionError);
  });

  it('STORES_V2 keeps every store and index of STORES_V1 (no index change)', () => {
    expect(STORES_V2).toEqual(STORES_V1);
  });
});

/* ------------------------------------------------------------------ the generic harness, dummy v3 */

/** Dummy row transform v2 → v3: every product gains `shelfLifeDays: null`. */
const toV3: RowMigration = (data) => ({
  ...data,
  products: data.products.map((p) => ({ ...p, shelfLifeDays: null })),
});

const STORES_V3 = { ...STORES_V2, products: `${STORES_V2.products}, shelfLifeDays` };

const dummyV3: SchemaVersionDef = {
  version: 3,
  stores: STORES_V3,
  upgrade: async (tx: Transaction) => {
    await tx.table('products').toCollection().modify((p: Record<string, unknown>) => {
      Object.assign(p, toV3({ products: [p] } as unknown as ExportData).products[0]);
      p.updatedAt = new Date(Date.parse(p.updatedAt as string) + 1).toISOString();
    });
  },
};

describe('migration harness (§6.2)', () => {
  it('opens a v2 database with v3 code: rows lifted, index usable, pre-upgrade hook called first', async () => {
    const name = `mig-${Date.now()}-a`;
    await buildAt(name, VERSIONS, sampleData());
    expect(await storedSchemaVersion(name)).toBe(2);
    const order: string[] = [];
    const db = makeDb([...VERSIONS, dummyV3], name);
    const result = await openDatabase(db, {
      onBeforeUpgrade: async (old) => {
        order.push(`copy-v${old}`);
      },
    });
    expect(result).toMatchObject({ status: 'ok', upgradedFrom: 2 });
    expect(order).toEqual(['copy-v2']);
    expect(db.verno).toBe(3);
    const p = (await db.products.get('p_atum')) as unknown as Record<string, unknown>;
    expect(p.shelfLifeDays).toBeNull();
    expect(p.updatedAt).toBe('2026-09-12T10:00:00.001Z');
    expect(await db.products.where('shelfLifeDays').equals(0).count()).toBe(0);
    expect(await db.batches.count()).toBe(25);
    db.close();
  });

  it('import lifts an older file with the same row transforms', () => {
    const lifted = liftExportData(sampleData(), 2, 3, { 3: toV3 });
    expect((lifted.products[0] as unknown as Record<string, unknown>).shelfLifeDays).toBeNull();
    expect(liftExportData(sampleData(), 2)).toEqual(sampleData());
    expect(() => liftExportData(sampleData(), 4, 3)).toThrow(NewerVersionError);
  });

  it('E12: a failing upgrade reports upgradeFailed and leaves the v2 data intact', async () => {
    const name = `mig-${Date.now()}-b`;
    await buildAt(name, VERSIONS, sampleData());
    const broken: SchemaVersionDef = { ...dummyV3, upgrade: () => Promise.reject(new Error('boom')) };
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const result = await openDatabase(makeDb([...VERSIONS, broken], name));
    spy.mockRestore();
    expect(result.status).toBe('upgradeFailed');
    expect(await storedSchemaVersion(name)).toBe(2);
    const v2 = makeDb(VERSIONS, name);
    expect(await openDatabase(v2)).toMatchObject({ status: 'ok' });
    expect(await v2.products.count()).toBe(20);
    v2.close();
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
    await buildAt(name, [...VERSIONS, dummyV3], sampleData());
    const db = makeDb(VERSIONS, name);
    expect(await openDatabase(db)).toEqual({ status: 'newerVersion', storedVersion: 3 });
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
