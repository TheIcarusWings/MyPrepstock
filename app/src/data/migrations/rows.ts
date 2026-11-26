// SPDX-License-Identifier: GPL-3.0-only
// Row transforms between schema versions (docs/architecture.md 6.2 rules 3 and 7). The same
// functions run inside the Dexie upgrade of version n and when an export file or snapshot written at
// version n-1 is imported, so a file and a database are lifted identically.
//
// A release that changes the meaning or shape of a synced row adds `ROW_MIGRATIONS[n]` (from n-1 to
// n) here and calls it from the `upgrade` of `version(n)` in data/db.ts.
//   2  go-bags (T35, docs/design/go-bag.md G 2.3): the bag fields on every location.
//   3  reserved for the label check.
import type { ExportFileV1, Location } from '../../domain/types';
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

/** Key n: the transform from version n-1 to version n. */
export const ROW_MIGRATIONS: Readonly<Record<number, RowMigration>> = { 2: liftV1toV2 };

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
