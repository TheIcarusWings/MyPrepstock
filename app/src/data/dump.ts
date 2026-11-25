// SPDX-License-Identifier: GPL-3.0-only
// Whole-database read and replace (docs/architecture.md 2.1, 10.4, 10.5): every row of every synced
// store, tombstones included, in primary-key order. `readAll` → `replaceAll` round-trips the data
// byte for byte. Local stores (change log aside) and this device's id are never touched.
import {
  EXPORT_FORMAT,
  type ExportFileV1,
  type IsoInstant,
  type SyncedTable,
} from '../domain/types';
import { getClock, getDb } from './context';
import { SCHEMA_VERSION, SYNCED_STORES } from './schema';
import { deviceIdOf, runWrite } from './write';

export type ExportData = ExportFileV1['data'];

/** One consistent read of every synced store. */
export function readAll(): Promise<ExportData> {
  const db = getDb();
  return db.transaction('r', SYNCED_STORES as unknown as string[], async () => {
    const out = {} as Record<SyncedTable, unknown[]>;
    for (const table of SYNCED_STORES) out[table] = await db.table(table).toArray();
    return out as ExportData;
  });
}

export function countsOf(data: ExportData): ExportFileV1['counts'] {
  const counts = {} as ExportFileV1['counts'];
  for (const table of SYNCED_STORES) counts[table] = data[table].length;
  return counts;
}

/**
 * Replaces every synced store with `data` in one transaction (restore, and import into an empty
 * phone). Rows are stored exactly as given; each gets a change-log entry so the snapshot writer and a
 * future sync see the new state. `meta` (device id, notification state…) is kept.
 */
export function replaceAll(data: ExportData): Promise<void> {
  return runWrite(async () => {
    const db = getDb();
    const deviceId = await deviceIdOf(db);
    for (const table of SYNCED_STORES) {
      const rows = (data[table] ?? []) as Array<{ id: string; updatedAt: IsoInstant; deletedAt: IsoInstant | null }>;
      await db.table(table).clear();
      await db.table(table).bulkAdd(rows);
      await db.changeLog.bulkAdd(
        rows.map((r) => ({
          table,
          recordId: r.id,
          op: r.deletedAt === null ? ('put' as const) : ('delete' as const),
          at: r.updatedAt,
          deviceId,
        })),
      );
    }
  });
}

/** The export envelope (§10.5.1) of the current data, with the change-log seq it covers. */
export function buildExportFile(
  kind: ExportFileV1['kind'],
  appVersion: string,
): Promise<{ file: ExportFileV1; seq: number }> {
  const db = getDb();
  return db.transaction('r', [...(SYNCED_STORES as unknown as string[]), 'changeLog', 'meta'], async () => {
    const data = await readAll();
    const last = await db.changeLog.orderBy(':id').last();
    const file: ExportFileV1 = {
      format: EXPORT_FORMAT,
      formatVersion: 1,
      schemaVersion: SCHEMA_VERSION,
      appVersion,
      kind,
      exportedAt: getClock().now(),
      deviceId: await deviceIdOf(db),
      counts: countsOf(data),
      data,
    };
    return { file, seq: last?.seq ?? 0 };
  });
}
