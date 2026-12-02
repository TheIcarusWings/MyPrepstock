// SPDX-License-Identifier: GPL-3.0-only
// Final review of schema versions 2 and 3 (docs/architecture.md 6.2): a version 1 database that
// skips straight to version 3, with tombstones, history and a change log; an upgrade interrupted
// half-way; an older build opening a version 3 database; and "Export what can be read" (E12) from a
// database stuck at version 1.
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.
import { describe, expect, it, vi } from 'vitest';
import type { Batch, Location, Product, StockEvent } from '../../domain/types';
import { parseJsonBackup } from '../../services/exportImport/validate';
import { sampleData } from '../../test/dataHarness';
import { makeDb } from '../../test/makeDb';
import { openDatabase, storedSchemaVersion, VERSIONS, type SchemaVersionDef } from '../db';
import { readRecoveryExport } from '../recovery';
import { SCHEMA_VERSION, STORES_V3, SYNCED_STORES } from '../schema';
import { liftExportData, type ExportData } from './rows';

const V1 = VERSIONS.filter((v) => v.version === 1);
const UP_TO_2 = VERSIONS.filter((v) => v.version <= 2);
// These cases are about version 3; version 4 (the shopping list) has its own tests in migrations.test.ts.
const UP_TO_3 = VERSIONS.filter((v) => v.version <= 3);
const BAG_FIELDS = ['isBag', 'bagType', 'keptIn', 'targetHours', 'people', 'includePets', 'countsTowardHome', 'checklist'] as const;
const LABEL_FIELDS = ['sizeSource', 'energySource', 'massKind', 'checkedAt', 'dismissedFlags'] as const;
const EVENT_FIELDS = ['previousExpiryDate', 'previousExpiryPrecision'] as const;
const GONE = '2026-10-20T08:00:00.000Z';

const strip = <T extends object>(row: T, fields: readonly string[]): T => {
  const out: Record<string, unknown> = { ...(row as Record<string, unknown>) };
  for (const f of fields) delete out[f];
  return out as T;
};

/**
 * Appendix A as a version 1 app left it after some use: a deleted location, a deleted product with
 * its batch tombstone, a used-up batch, and history rows for them.
 */
function usedV1Data(): Omit<ExportData, 'labelCorrections' | 'shoppingItems'> {
  const data = sampleData();
  const tuna = data.products.find((p) => p.id === 'p_atum') as Product;
  const tunaBatch = data.batches.find((b) => b.productId === 'p_atum') as Batch;
  Object.assign(tuna, { deletedAt: GONE, updatedAt: GONE });
  Object.assign(tunaBatch, { deletedAt: GONE, updatedAt: GONE, quantity: 0 });
  const oldPlace = { ...(data.locations[0] as Location), id: 'loc_old_cellar', nameKey: null, name: 'Cellar', sortOrder: 9, deletedAt: GONE, updatedAt: GONE };
  const event = (id: string, batch: Batch, type: StockEvent['type'], delta: number, before: number) => ({
    id, createdAt: GONE, updatedAt: GONE, deletedAt: null, groupId: `g_${id}`, productId: batch.productId, batchId: batch.id,
    type, quantityDelta: delta, quantityBefore: before, locationId: batch.locationId, expiryDate: batch.expiryDate,
    filledOn: batch.filledOn, previousFilledOn: null, previousLocationId: null, occurredAt: GONE,
  });
  const other = data.batches.find((b) => b.productId !== 'p_atum') as Batch;
  const { labelCorrections: _none, shoppingItems: _list, ...rest } = data;
  void _none;
  void _list;
  return {
    ...rest,
    locations: [...data.locations, oldPlace].map((l) => strip(l, BAG_FIELDS)),
    products: data.products.map((p) => strip(p, LABEL_FIELDS)),
    stockEvents: [
      event('ev_discard', tunaBatch, 'discard', -10, 10),
      { ...event('ev_undone', other, 'use', -1, other.quantity + 1), deletedAt: GONE },
    ] as unknown as StockEvent[],
  };
}

async function buildV1(name: string) {
  const data = usedV1Data();
  const db = makeDb(V1, name);
  await db.open();
  for (const [table, rows] of Object.entries(data)) await db.table(table).bulkAdd(rows as object[]);
  await db.table('changeLog').bulkAdd([
    { table: 'products', recordId: 'p_atum', op: 'delete', at: GONE, deviceId: 'dev_a' },
    { table: 'batches', recordId: 'b_atum', op: 'delete', at: GONE, deviceId: 'dev_a' },
  ]);
  await db.table('meta').put({ key: 'deviceId', value: 'dev_a' });
  db.close();
  return data;
}

const snapshot = async (db: ReturnType<typeof makeDb>) => {
  const out: Record<string, unknown[]> = {};
  for (const table of SYNCED_STORES) {
    // A version 3 database has no shopping list (version 4); it reads as an empty one.
    out[table] = db.tables.some((t) => t.name === table) ? await db.table(table).toArray() : [];
  }
  return out;
};

describe('version 1 straight to version 3', () => {
  it('keeps every row, tombstones included, with its stamps; the change log is untouched', async () => {
    const name = `rev3-${Date.now()}-a`;
    const v1 = await buildV1(name);
    const db = makeDb(UP_TO_3, name);
    expect(await openDatabase(db)).toMatchObject({ status: 'ok', upgradedFrom: 1 });
    expect(db.verno).toBe(3);
    const after = await snapshot(db);
    for (const table of SYNCED_STORES) {
      if (table === 'labelCorrections') continue;
      const before = (v1 as unknown as Record<string, Array<{ id: string }>>)[table] ?? [];
      const rows = after[table] as Array<Record<string, unknown>>;
      expect(rows.map((r) => r.id).sort(), table).toEqual(before.map((r) => r.id).sort());
      // Nothing a version 1 row carried was changed: the lift only adds fields.
      for (const row of before) {
        const now = rows.find((r) => r.id === row.id);
        expect(now, `${table}/${row.id}`).toMatchObject(row);
      }
    }
    expect(after.labelCorrections).toEqual([]);
    // Tombstones are lifted too, and stay tombstones.
    expect(await db.products.get('p_atum')).toMatchObject({ deletedAt: GONE, dismissedFlags: [], checkedAt: null });
    expect(await db.locations.get('loc_old_cellar')).toMatchObject({ deletedAt: GONE, isBag: false, targetHours: 72 });
    expect(await db.locations.get('loc_go_bag')).toMatchObject({ isBag: true });
    expect(await db.stockEvents.get('ev_undone')).toMatchObject({ deletedAt: GONE, previousExpiryPrecision: null });
    expect(await db.changeLog.count()).toBe(2);
    db.close();
  });

  it('gives the same rows as version 1 → 2 → 3 in two launches, and as a lifted version 1 file', async () => {
    const direct = `rev3-${Date.now()}-b1`;
    const stepped = `rev3-${Date.now()}-b2`;
    const v1 = await buildV1(direct);
    await buildV1(stepped);
    const mid = makeDb(UP_TO_2, stepped);
    expect(await openDatabase(mid)).toMatchObject({ status: 'ok', upgradedFrom: 1 });
    mid.close();
    const a = makeDb(UP_TO_3, direct);
    const b = makeDb(UP_TO_3, stepped);
    expect(await openDatabase(a)).toMatchObject({ status: 'ok', upgradedFrom: 1 });
    expect(await openDatabase(b)).toMatchObject({ status: 'ok', upgradedFrom: 2 });
    const rowsA = await snapshot(a);
    expect(rowsA).toEqual(await snapshot(b));
    // A lifted version 1 file agrees on everything but the number sources: a database compares
    // with its scan cache (none here, so "typed"), a file has none and trusts `source: 'off'`
    // (label-check.md §5.1). Import must not report that as a conflict (services/exportImport/
    // reviewV3.test.ts).
    const lifted = liftExportData(v1 as ExportData, 1);
    const noSources = (rows: unknown[]) =>
      [...(rows as Array<Record<string, unknown>>)]
        .map((r): Record<string, unknown> => ({ ...r, sizeSource: undefined, energySource: undefined }))
        .sort((x, y) => (String(x.id) < String(y.id) ? -1 : 1));
    for (const table of SYNCED_STORES) expect(noSources(rowsA[table] as unknown[]), table).toEqual(noSources(lifted[table]));
    // Idempotent: lifting lifted rows changes nothing.
    expect(liftExportData(liftExportData(lifted, 1), 2)).toEqual(lifted);
    a.close();
    b.close();
  });

  it('an upgrade that dies in the version 3 step leaves a clean version 1 database, and the next launch finishes it', async () => {
    const name = `rev3-${Date.now()}-c`;
    const v1 = await buildV1(name);
    const dying: SchemaVersionDef[] = [
      ...UP_TO_2,
      {
        version: 3,
        stores: STORES_V3,
        upgrade: async (tx) => {
          // Half of the work is done when the app is killed.
          await tx.table('products').toCollection().modify((p: Record<string, unknown>) => {
            p.dismissedFlags = [];
          });
          throw new Error('killed');
        },
      },
    ];
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(await openDatabase(makeDb(dying, name))).toMatchObject({ status: 'upgradeFailed', storedVersion: 1 });
    spy.mockRestore();
    expect(await storedSchemaVersion(name)).toBe(1);
    // Not even the version 2 step stuck: one transaction covers the whole chain.
    const old = makeDb(V1, name);
    expect((await openDatabase(old)).status).toBe('ok');
    const byId = (rows: unknown[]) => [...(rows as Array<{ id: string }>)].sort((x, y) => (x.id < y.id ? -1 : 1));
    expect(byId(await old.table('locations').toArray())).toEqual(byId(v1.locations));
    expect(byId(await old.table('products').toArray())).toEqual(byId(v1.products));
    old.close();
    const db = makeDb(UP_TO_3, name);
    expect(await openDatabase(db)).toMatchObject({ status: 'ok', upgradedFrom: 1 });
    expect(await db.products.count()).toBe(v1.products.length);
    expect(await db.batches.count()).toBe(v1.batches.length);
    db.close();
  });
});

describe('an older build meets version 3 data', () => {
  it.each([
    ['version 1', V1],
    ['version 2', UP_TO_2],
  ])('a %s build does not open, change or wipe a version 3 database', async (_label, versions) => {
    const name = `rev3-${Date.now()}-d-${versions.length}`;
    await buildV1(name);
    const current = makeDb(UP_TO_3, name);
    expect((await openDatabase(current)).status).toBe('ok');
    await current.labelCorrections.add({
      id: '5601029004014', barcode: '5601029004014', createdAt: GONE, updatedAt: GONE, deletedAt: null,
      volumeMl: null, massG: 120, massKind: null, kcalPer100: null, kcalBasis: null, kcalPerUnit: 230,
      sizeSource: 'user', energySource: 'user', packCount: null, dismissedFlags: [], checkedAt: GONE,
    });
    const before = await snapshot(current);
    current.close();

    const old = makeDb(versions, name);
    expect(await openDatabase(old)).toEqual({ status: 'newerVersion', storedVersion: 3 });
    expect(old.isOpen()).toBe(false);
    expect(await storedSchemaVersion(name)).toBe(3);

    const again = makeDb(UP_TO_3, name);
    expect((await openDatabase(again)).status).toBe('ok');
    expect(await snapshot(again)).toEqual(before);
    again.close();
  });
});

describe('E12 from a database stuck at version 1', () => {
  it('"Export what can be read" writes a version 1 file that imports into version 3 with every row', async () => {
    const name = `rev3-${Date.now()}-e`;
    const v1 = await buildV1(name);
    const file = await readRecoveryExport({ appVersion: '1.2.0', now: '2026-11-27T09:00:00.000Z', name });
    expect(file.schemaVersion).toBe(1);
    expect(file.deviceId).toBe('dev_a');
    const parsed = parseJsonBackup(JSON.stringify(file));
    if (!parsed.ok) throw new Error(`rejected: ${parsed.error} ${JSON.stringify(parsed.detail)}`);
    expect(parsed.file.schemaVersion).toBe(SCHEMA_VERSION);
    expect(parsed.file.data.products).toHaveLength(v1.products.length);
    expect(parsed.file.data.batches).toHaveLength(v1.batches.length);
    expect(parsed.file.data.locations).toHaveLength(v1.locations.length);
    expect(parsed.file.data.stockEvents).toHaveLength(v1.stockEvents.length);
    expect(parsed.file.data.products.find((p) => p.id === 'p_atum')).toMatchObject({ deletedAt: GONE });
    for (const e of parsed.file.data.stockEvents) for (const f of EVENT_FIELDS) expect(e).toHaveProperty(f);
  });
});
