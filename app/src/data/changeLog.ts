// SPDX-License-Identifier: GPL-3.0-only
// Change log maintenance (docs/architecture.md 7.3). Entries are appended only by data/write.ts
// (and the seed and restore paths); this file reads the newest seq and prunes at start-up.
import { CHANGE_LOG_MAX_ENTRIES } from './schema';
import { getDb } from './context';

/** The newest `seq`, or 0 for an empty log. Used by the snapshot writer (§7.3 rule 3). */
export async function latestChangeSeq(): Promise<number> {
  const last = await getDb().changeLog.orderBy(':id').last();
  return last?.seq ?? 0;
}

/** Deletes the oldest entries beyond `max` (§7.3 rule 2). Returns how many were deleted. */
export async function pruneChangeLog(max: number = CHANGE_LOG_MAX_ENTRIES): Promise<number> {
  const db = getDb();
  return db.transaction('rw', db.changeLog, async () => {
    const excess = (await db.changeLog.count()) - max;
    if (excess <= 0) return 0;
    const keys = await db.changeLog.orderBy(':id').limit(excess).primaryKeys();
    await db.changeLog.bulkDelete(keys);
    return keys.length;
  });
}
