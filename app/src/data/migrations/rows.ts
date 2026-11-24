// SPDX-License-Identifier: GPL-3.0-only
// Row transforms between schema versions (docs/architecture.md 6.2 rules 3 and 7). The same
// functions run inside the Dexie upgrade of version n and when an export file or snapshot written at
// version n-1 is imported, so a file and a database are lifted identically.
//
// Version 1 is the first schema, so there is nothing to lift yet. A release that changes the meaning
// or shape of a synced row adds `ROW_MIGRATIONS[n]` (from n-1 to n) here and calls it from the
// `upgrade` of `version(n)` in data/db.ts.
import type { ExportFileV1 } from '../../domain/types';
import { SCHEMA_VERSION } from '../schema';

export type ExportData = ExportFileV1['data'];

/** Lifts every row of `data` by one version. Must be pure and must not drop rows. */
export type RowMigration = (data: ExportData) => ExportData;

/** Key n: the transform from version n-1 to version n. */
export const ROW_MIGRATIONS: Readonly<Record<number, RowMigration>> = {};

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
