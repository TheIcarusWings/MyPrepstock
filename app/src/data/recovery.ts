// SPDX-License-Identifier: GPL-3.0-only
// E12 "Export what can be read" (docs/architecture.md 6.2, 16.4): when an upgrade failed, the
// database is still at its old version. It is opened without a declared schema (Dexie's dynamic
// mode, which never upgrades) and every synced store that exists is read into the export envelope
// of §10.5.1 with the stored `schemaVersion`, so a later import can lift the rows (migrations/rows).
import Dexie from 'dexie';
import {
  EXPORT_FORMAT,
  type ExportFileV1,
  type IsoInstant,
  type SyncedTable,
} from '../domain/types';
import { DB_NAME, SYNCED_STORES } from './schema';

export async function readRecoveryExport(options: {
  appVersion: string;
  now: IsoInstant;
  name?: string;
  idb?: IDBFactory;
}): Promise<ExportFileV1> {
  const db = new Dexie(
    options.name ?? DB_NAME,
    options.idb ? { indexedDB: options.idb } : undefined,
  );
  await db.open();
  try {
    const names = new Set(db.tables.map((t) => t.name));
    const data = {} as Record<SyncedTable, unknown[]>;
    const counts = {} as Record<SyncedTable, number>;
    for (const table of SYNCED_STORES) {
      data[table] = names.has(table) ? await db.table(table).toArray() : [];
      counts[table] = data[table].length;
    }
    const deviceRow = names.has('meta') ? await db.table('meta').get('deviceId') : undefined;
    return {
      format: EXPORT_FORMAT,
      formatVersion: 1,
      schemaVersion: Math.floor(db.verno),
      appVersion: options.appVersion,
      kind: 'export',
      exportedAt: options.now,
      deviceId: typeof deviceRow?.value === 'string' ? deviceRow.value : 'unknown',
      counts,
      data: data as ExportFileV1['data'],
    };
  } finally {
    db.close();
  }
}
