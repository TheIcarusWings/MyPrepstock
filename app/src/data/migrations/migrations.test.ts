// SPDX-License-Identifier: GPL-3.0-only
// Migration test harness (docs/architecture.md 6.2 rule 6): build a version n−1 database from a
// fixture, open it with the version-n code, assert the result. Exercised here with a dummy v2 that
// adds an index and a field, plus the E12 (upgrade failed) and E13 (newer version) paths.
import { describe, expect, it, vi } from 'vitest';
import type { Transaction } from 'dexie';
import { sampleData } from '../../test/dataHarness';
import { makeDb } from '../../test/makeDb';
import { openDatabase, storedSchemaVersion, VERSIONS, type SchemaVersionDef } from '../db';
import { STORES_V1 } from '../schema';
import { liftExportData, NewerVersionError, type ExportData, type RowMigration } from './rows';

/** Dummy row transform v1 → v2: every product gains `shelfLifeDays: null`. */
const toV2: RowMigration = (data) => ({
  ...data,
  products: data.products.map((p) => ({ ...p, shelfLifeDays: null })),
});

const STORES_V2 = { ...STORES_V1, products: `${STORES_V1.products}, shelfLifeDays` };

const dummyV2: SchemaVersionDef = {
  version: 2,
  stores: STORES_V2,
  upgrade: async (tx: Transaction) => {
    // Upgrades are pure row transforms shared with import (rule 3/7); they bump updatedAt of changed rows.
    await tx.table('products').toCollection().modify((p: Record<string, unknown>) => {
      Object.assign(p, toV2({ products: [p] } as unknown as ExportData).products[0]);
      p.updatedAt = new Date(Date.parse(p.updatedAt as string) + 1).toISOString();
    });
  },
};

/** Builds a database at `versions` from fixture rows, then closes it. */
async function buildAt(name: string, versions: readonly SchemaVersionDef[], data: ExportData) {
  const db = makeDb(versions, name);
  await db.open();
  for (const [table, rows] of Object.entries(data)) await db.table(table).bulkAdd(rows);
  db.close();
}

describe('migration harness (§6.2)', () => {
  it('opens a v1 database with v2 code: rows lifted, index usable, pre-upgrade hook called first', async () => {
    const name = `mig-${Date.now()}-a`;
    await buildAt(name, VERSIONS, sampleData());
    expect(await storedSchemaVersion(name)).toBe(1);
    const order: string[] = [];
    const db = makeDb([...VERSIONS, dummyV2], name);
    const result = await openDatabase(db, {
      onBeforeUpgrade: async (old) => {
        order.push(`copy-v${old}`);
      },
    });
    expect(result).toMatchObject({ status: 'ok', upgradedFrom: 1 });
    expect(order).toEqual(['copy-v1']);
    expect(db.verno).toBe(2);
    const p = (await db.products.get('p_atum')) as unknown as Record<string, unknown>;
    expect(p.shelfLifeDays).toBeNull();
    expect(p.updatedAt).toBe('2026-09-12T10:00:00.001Z');
    expect(await db.products.where('shelfLifeDays').equals(0).count()).toBe(0);
    expect(await db.batches.count()).toBe(25);
    db.close();
  });

  it('import lifts an older file with the same row transforms', () => {
    const lifted = liftExportData(sampleData(), 1, 2, { 2: toV2 });
    expect((lifted.products[0] as unknown as Record<string, unknown>).shelfLifeDays).toBeNull();
    expect(liftExportData(sampleData(), 1)).toEqual(sampleData());
    expect(() => liftExportData(sampleData(), 3, 2)).toThrow(NewerVersionError);
  });

  it('E12: a failing upgrade reports upgradeFailed and leaves the v1 data intact', async () => {
    const name = `mig-${Date.now()}-b`;
    await buildAt(name, VERSIONS, sampleData());
    const broken: SchemaVersionDef = { ...dummyV2, upgrade: () => Promise.reject(new Error('boom')) };
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const result = await openDatabase(makeDb([...VERSIONS, broken], name));
    spy.mockRestore();
    expect(result.status).toBe('upgradeFailed');
    expect(await storedSchemaVersion(name)).toBe(1);
    const v1 = makeDb(VERSIONS, name);
    expect(await openDatabase(v1)).toMatchObject({ status: 'ok' });
    expect(await v1.products.count()).toBe(20);
    v1.close();
  });

  it('E13: a database from a newer version is not opened', async () => {
    const name = `mig-${Date.now()}-c`;
    await buildAt(name, [...VERSIONS, dummyV2], sampleData());
    const db = makeDb(VERSIONS, name);
    expect(await openDatabase(db)).toEqual({ status: 'newerVersion', storedVersion: 2 });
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
