// SPDX-License-Identifier: GPL-3.0-only
// Whole-database operations: Delete all data (E19, §10.4 rule 7) and applying an import plan
// (§10.5.3 I2 and I5). The plan itself is computed by the pure domain/importMerge.ts (T18); this file
// only applies it, in one transaction through the write path, so any failure rolls everything back.
import type { ExportFileV1, Id, SyncedTable } from '../../domain/types';
import { getDb, nextId } from '../context';
import { forgetDeviceId, runWrite, write, ALL_STORES, type Writable } from '../write';
import { replaceAll } from '../dump';
import { seedIfNew, type SeedOptions } from '../seed';
import { writeEvent } from './internal';
import type { StoreRows } from '../schema';

/** Clears every store and seeds again (a new device id included). Snapshot files are the backup service's. */
export async function deleteAllData(options: SeedOptions = {}): Promise<void> {
  const db = getDb();
  await runWrite(async () => {
    for (const table of ALL_STORES) await db.table(table).clear();
    forgetDeviceId(db);
    await seedIfNew(options);
  });
}

export interface ImportCounts {
  added: number;
  updated: number;
  skipped: number;
}

/** One row the merge plan writes. `delete` applies an imported tombstone. */
export type ImportWrite = {
  [T in SyncedTable]: { table: T; record: Writable<T>; op: 'put' | 'delete' };
}[SyncedTable];

export type ImportPlan =
  /** I2: this device is empty, so the file replaces everything, household and settings included. */
  | { mode: 'replaceAll'; data: ExportFileV1['data']; counts: ImportCounts }
  /** I5: rows to insert or update, in dependency order (categories/locations, products, batches, …). */
  | { mode: 'merge'; writes: ImportWrite[]; counts: ImportCounts };

/**
 * Applies an import plan in one transaction. In merge mode every batch inserted or changed also gets
 * an `import` event (one groupId for the whole import).
 */
export async function applyImport(plan: ImportPlan): Promise<ImportCounts & { groupId: Id | null }> {
  if (plan.mode === 'replaceAll') {
    await replaceAll(plan.data);
    return { ...plan.counts, groupId: null };
  }
  return runWrite(async () => {
    const db = getDb();
    const groupId = nextId();
    let events = 0;
    for (const w of plan.writes) {
      if (w.table !== 'batches') {
        await write(w.table as SyncedTable, w.record as Writable<SyncedTable>, w.op);
        continue;
      }
      const before = await db.batches.get(w.record.id);
      const qBefore = before && before.deletedAt === null ? before.quantity : 0;
      const written = (await write('batches', w.record as Writable<'batches'>, w.op)) as StoreRows['batches'];
      const qAfter = written.deletedAt === null ? written.quantity : 0;
      await writeEvent({ groupId, batch: written, type: 'import', quantityBefore: qBefore, quantityDelta: qAfter - qBefore });
      events += 1;
    }
    return { ...plan.counts, groupId: events > 0 ? groupId : null };
  });
}
