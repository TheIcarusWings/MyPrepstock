// SPDX-License-Identifier: GPL-3.0-only
// Row transforms between schema versions (docs/architecture.md 6.2 rules 3 and 7). The same
// functions run inside the Dexie upgrade of version n and when an export file or snapshot written at
// version n-1 is imported, so a file and a database are lifted identically.
//
// A release that changes the meaning or shape of a synced row adds `ROW_MIGRATIONS[n]` (from n-1 to
// n) here and calls it from the `upgrade` of `version(n)` in data/db.ts.
//   2  go-bags (T35, docs/design/go-bag.md G 2.3): the bag fields on every location.
//   3  label check and batches (docs/design/label-check.md §5, §6.5): number sources, net/drained,
//      check date and kept flags on products; the previous date on stock events; the new
//      `labelCorrections` store (empty in a lifted file).
//   4  shopping list (docs/design/shopping-list.md SL 9.2): the new `shoppingItems` store (empty in a
//      lifted file). No existing row changes.
import { migratedSources } from '../../domain/labelCheck';
import type { ExportFileV1, Location, Product, ScanCacheEntry, StockEvent } from '../../domain/types';
import { SCHEMA_VERSION } from '../schema';

export type ExportData = ExportFileV1['data'];

/** Lifts every row of `data` by one version. Must be pure and must not drop rows. */
export type RowMigration = (data: ExportData) => ExportData;

/** A location row as a version 1 database or file has it (no bag fields). */
type LocationV1 = Pick<Location, 'id' | 'nameKey' | 'name' | 'sortOrder' | 'createdAt' | 'updatedAt' | 'deletedAt'> &
  Partial<Location>;

/**
 * G 2.3: the bag fields with their defaults. The seeded Go-bag becomes a bag only while it is live
 * and still has its seeded name. Deterministic, so it bumps no `updatedAt` (two lifted copies are
 * equal) and it is idempotent: fields already present are kept.
 */
export function liftLocationV1toV2(row: LocationV1): Location {
  return {
    ...row,
    isBag: row.isBag ?? (row.id === 'loc_go_bag' && row.deletedAt === null && row.nameKey === 'goBag'),
    bagType: row.bagType ?? 'home',
    keptIn: row.keptIn ?? null,
    targetHours: row.targetHours ?? 72,
    people: row.people ?? null,
    includePets: row.includePets ?? false,
    countsTowardHome: row.countsTowardHome ?? true,
    checklist: row.checklist ?? 'preset',
  };
}

export const liftV1toV2: RowMigration = (data) => ({
  ...data,
  locations: data.locations.map((row) => liftLocationV1toV2(row as LocationV1)),
});

/** A product row as a version 2 database or file has it (no label-check fields). */
type ProductV2 = Omit<Product, 'sizeSource' | 'energySource' | 'massKind' | 'checkedAt' | 'dismissedFlags'> & Partial<Product>;

/**
 * §5.1 migration: the sources of the readiness numbers (from the scan cache when the database has
 * one; a file has none, see `migratedSources`), no net/drained kind, not checked, no kept flags.
 * Idempotent: fields already present are kept. Like G 2.3 it bumps no `updatedAt`.
 */
export function liftProductV2toV3(row: ProductV2, cache: ScanCacheEntry | null | undefined | 'unknown'): Product {
  const sources = migratedSources(row, cache);
  return {
    ...row,
    sizeSource: row.sizeSource !== undefined ? row.sizeSource : sources.sizeSource,
    energySource: row.energySource !== undefined ? row.energySource : sources.energySource,
    massKind: row.massKind ?? null,
    checkedAt: row.checkedAt ?? null,
    dismissedFlags: row.dismissedFlags ?? [],
  };
}

/** §6.5: events written before version 3 changed no date. */
export function liftEventV2toV3(row: Omit<StockEvent, 'previousExpiryDate' | 'previousExpiryPrecision'> & Partial<StockEvent>): StockEvent {
  return {
    ...row,
    previousExpiryDate: row.previousExpiryDate ?? null,
    previousExpiryPrecision: row.previousExpiryPrecision ?? null,
  };
}

export const liftV2toV3: RowMigration = (data) => ({
  ...data,
  products: data.products.map((row) => liftProductV2toV3(row as ProductV2, 'unknown')),
  stockEvents: data.stockEvents.map((row) => liftEventV2toV3(row)),
  labelCorrections: Array.isArray(data.labelCorrections) ? data.labelCorrections : [],
});

/** SL 9.2: a version 3 file has no shopping list; it gets an empty one. Nothing else changes. */
export const liftV3toV4: RowMigration = (data) => ({
  ...data,
  shoppingItems: Array.isArray(data.shoppingItems) ? data.shoppingItems : [],
});

/** Key n: the transform from version n-1 to version n. */
export const ROW_MIGRATIONS: Readonly<Record<number, RowMigration>> = { 2: liftV1toV2, 3: liftV2toV3, 4: liftV3toV4 };

/** The tables each version added: older files do not have them (they are lifted in). */
export const TABLE_SINCE: Readonly<Partial<Record<keyof ExportData, number>>> = { labelCorrections: 3, shoppingItems: 4 };

export class NewerVersionError extends Error {
  constructor(readonly fileVersion: number) {
    super(`Data from schema version ${fileVersion} is newer than this app`);
    this.name = 'NewerVersionError';
  }
}

/** Lifts export data from `fromVersion` to `toVersion`, applying each step in order. */
export function liftExportData(
  data: ExportData,
  fromVersion: number,
  toVersion: number = SCHEMA_VERSION,
  migrations: Readonly<Record<number, RowMigration>> = ROW_MIGRATIONS,
): ExportData {
  if (fromVersion > toVersion) throw new NewerVersionError(fromVersion);
  let out = data;
  for (let v = fromVersion + 1; v <= toVersion; v += 1) {
    const step = migrations[v];
    if (step) out = step(out);
  }
  return out;
}
