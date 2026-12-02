// SPDX-License-Identifier: GPL-3.0-only
// The single write path for synced stores (docs/architecture.md 7.2). Every write:
//   - stamps createdAt / updatedAt, with updatedAt strictly increasing per record even when the
//     clock goes backwards, and sets deletedAt on a delete (tombstone, the row is kept);
//   - normalises strings (trimmed; empty → null for nullable fields, §4 rule 5);
//   - keeps `needsDetails` equal to `missingDetails` (§4.6), and the number sources of a product or
//     label correction consistent with its values (docs/design/label-check.md §5.1);
//   - validates the row with domain/validation.ts, including the checks that need other rows
//     (one live product per barcode, live category/location/product references, unique names,
//     at most one kit review in progress);
//   - appends exactly one change-log entry in the same transaction.
// Repositories and operations are the only callers. Nothing else calls `table.put` on a synced store.
import Dexie from 'dexie';
import { needsDetailsFlag } from '../domain/product';
import type { Id, IsoInstant, StockEvent, SyncedTable, SyncFields } from '../domain/types';
import { ValidationError, validate } from '../domain/validation';
import { getClock, getDb } from './context';
import type { PrepDb } from './db';
import { DataError } from './errors';
import { SYNCED_STORES, type StoreName, type StoreRows } from './schema';

export type WriteOp = 'put' | 'delete';
type Stamps = 'createdAt' | 'updatedAt' | 'deletedAt';

/** A row as a caller hands it to `write`: stamps are optional and recomputed. */
export type Writable<T extends SyncedTable> = Omit<StoreRows[T], Stamps> &
  Partial<Pick<StoreRows[T], Stamps>>;

export interface WriteOptions {
  /** The row's updatedAt will be at least this instant (used so an event never predates its batch). */
  notBefore?: IsoInstant;
}

/** Every store: operations lock them all, which serialises writes (fine at this data size). */
export const ALL_STORES = [
  ...SYNCED_STORES,
  'changeLog',
  'scanCache',
  'pendingLookups',
  'reminders',
  'meta',
] as const satisfies readonly StoreName[];

/** Runs `fn` in one read-write transaction over every store (or joins the current one). */
export function runWrite<R>(fn: () => Promise<R>): Promise<R> {
  const db = getDb();
  return db.transaction('rw', ALL_STORES as unknown as string[], fn);
}

const deviceIds = new WeakMap<PrepDb, Id>();

export async function deviceIdOf(db: PrepDb = getDb()): Promise<Id> {
  const cached = deviceIds.get(db);
  if (cached) return cached;
  const row = await db.meta.get('deviceId');
  if (!row) throw new DataError('notSeeded', 'deviceId missing: seed the database first');
  deviceIds.set(db, row.value as Id);
  return row.value as Id;
}

export function forgetDeviceId(db: PrepDb): void {
  deviceIds.delete(db);
}

const ms = (iso: IsoInstant) => Date.parse(iso);
const iso = (n: number) => new Date(n).toISOString();

/** `max(now, previous + 1 ms, notBefore)` (§7.2). */
export function nextUpdatedAt(
  now: IsoInstant,
  previous: IsoInstant | undefined,
  notBefore?: IsoInstant,
): IsoInstant {
  let t = ms(now);
  if (previous !== undefined) t = Math.max(t, ms(previous) + 1);
  if (notBefore !== undefined) t = Math.max(t, ms(notBefore));
  return iso(t);
}

/* ------------------------------------------------------------------ normalisation */

/** Text fields per table; `true` = nullable (empty string becomes null). */
const TEXT_FIELDS: Partial<Record<SyncedTable, Record<string, boolean>>> = {
  pets: { name: true },
  categories: { name: true },
  locations: { name: true, keptIn: true },
  products: { name: false, brand: true, unitLabel: true, notes: true },
  kitReviews: { note: true },
  shoppingItems: { name: true },
};

/**
 * label-check.md §5.1 invariants: a source is `null` exactly when its values are; a value written
 * without one was typed on this phone (`user`); `massKind` only with a mass.
 */
function normaliseSources(row: Record<string, unknown>): void {
  const hasSize = row.massG != null || row.volumeMl != null;
  const hasEnergy = row.kcalPer100 != null || row.kcalPerUnit != null;
  row.sizeSource = hasSize ? (row.sizeSource ?? 'user') : null;
  row.energySource = hasEnergy ? (row.energySource ?? 'user') : null;
  if (row.massG == null || row.massKind === undefined) row.massKind = null;
  if (row.checkedAt === undefined) row.checkedAt = null;
  if (!Array.isArray(row.dismissedFlags)) row.dismissedFlags = [];
}

function normalise(table: SyncedTable, row: Record<string, unknown>): void {
  if (table === 'products' || table === 'labelCorrections') normaliseSources(row);
  const fields = TEXT_FIELDS[table];
  if (!fields) return;
  for (const [field, nullable] of Object.entries(fields)) {
    const v = row[field];
    if (typeof v !== 'string') continue;
    const trimmed = v.trim();
    row[field] = trimmed === '' && nullable ? null : trimmed;
  }
}

/* ------------------------------------------------------------------ validation */

async function validateInTx(db: PrepDb, table: SyncedTable, row: StoreRows[SyncedTable]): Promise<void> {
  const live = row.deletedAt === null;
  switch (table) {
    case 'products': {
      const p = row as StoreRows['products'];
      const category = await db.categories.get(p.categoryId);
      if (!category || (live && category.deletedAt !== null)) {
        throw new ValidationError('categoryId', 'live category');
      }
      p.needsDetails = needsDetailsFlag(p, category);
      if (live && p.usualLocationId !== null) {
        const loc = await db.locations.get(p.usualLocationId);
        if (!loc || loc.deletedAt !== null) throw new ValidationError('usualLocationId', 'live location or null');
      }
      const others = live && p.barcode !== null ? await db.products.where('barcode').equals(p.barcode).toArray() : [];
      validate('products', p, { product: { category, others } });
      return;
    }
    case 'batches': {
      const b = row as StoreRows['batches'];
      const product = await db.products.get(b.productId);
      if (!product) throw new ValidationError('productId', 'existing product');
      if (live) {
        if (product.deletedAt !== null) throw new ValidationError('productId', 'live product');
        const loc = await db.locations.get(b.locationId);
        if (!loc || loc.deletedAt !== null) throw new ValidationError('locationId', 'live location');
      }
      validate('batches', b, { batch: { product, today: live ? getClock().today() : undefined } });
      return;
    }
    case 'categories':
      validate('categories', row, { category: { others: live ? await db.categories.toArray() : [] } });
      return;
    case 'locations':
      validate('locations', row, { location: { others: live ? await db.locations.toArray() : [] } });
      return;
    case 'kitReviews': {
      const r = row as StoreRows['kitReviews'];
      validate('kitReviews', r);
      if (live && r.completedOn === null) {
        const open = await db.kitReviews.filter((k) => k.id !== r.id && k.deletedAt === null && k.completedOn === null).count();
        if (open > 0) throw new ValidationError('completedOn', 'at most one review in progress');
      }
      return;
    }
    case 'shoppingItems': {
      // shopping-list.md SL 9.1: an aisle is a live category; a product line names an existing product.
      const s = row as StoreRows['shoppingItems'];
      validate('shoppingItems', s);
      if (live && s.categoryId !== null) {
        const category = await db.categories.get(s.categoryId);
        if (!category || category.deletedAt !== null) throw new ValidationError('categoryId', 'live category or null');
      }
      if (live && s.kind === 'product' && !(await db.products.get(s.productId as Id))) {
        throw new ValidationError('productId', 'existing product');
      }
      return;
    }
    case 'stockEvents': {
      const e = row as StockEvent;
      if (!Number.isInteger(e.quantityDelta)) throw new ValidationError('quantityDelta', 'integer');
      if (!Number.isInteger(e.quantityBefore) || e.quantityBefore < 0) throw new ValidationError('quantityBefore', 'integer >= 0');
      return;
    }
    default:
      validate(table, row);
  }
}

/* ------------------------------------------------------------------ write */

/**
 * Writes one synced row inside the current read-write transaction and logs it. Returns the row as
 * stored. Throws `ValidationError` for an invalid row; the transaction then rolls back.
 */
export async function write<T extends SyncedTable>(
  table: T,
  record: Writable<T>,
  op: WriteOp = 'put',
  options: WriteOptions = {},
): Promise<StoreRows[T]> {
  const tx = Dexie.currentTransaction;
  if (!tx || tx.mode !== 'readwrite' || !tx.storeNames.includes('changeLog')) {
    throw new Error('write() must run inside runWrite() (a read-write transaction with the change log)');
  }
  const db = getDb();
  const t = db.table<StoreRows[T], Id>(table);
  const previous = (await t.get(record.id)) as SyncFields | undefined;
  const updatedAt = nextUpdatedAt(getClock().now(), previous?.updatedAt, options.notBefore);
  const row = {
    ...record,
    createdAt: previous?.createdAt ?? record.createdAt ?? updatedAt,
    updatedAt,
    deletedAt: op === 'delete' ? updatedAt : null,
  } as StoreRows[T];
  normalise(table, row as unknown as Record<string, unknown>);
  await validateInTx(db, table, row);
  await t.put(row);
  await db.changeLog.add({ table, recordId: row.id, op, at: updatedAt, deviceId: await deviceIdOf(db) });
  return row;
}
