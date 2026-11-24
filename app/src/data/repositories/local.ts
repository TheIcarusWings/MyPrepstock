// SPDX-License-Identifier: GPL-3.0-only
// Repositories of the device-local stores (docs/architecture.md 4.9, 4.10, 4.12, 4.14). They are
// not synced, so they bypass the change log and write directly.
import type {
  Barcode,
  IsoInstant,
  MetaValues,
  PendingLookup,
  PlannedReminder,
  ScanCacheEntry,
} from '../../domain/types';
import { getDb } from '../context';

export const scanCacheRepository = {
  get: (barcode: Barcode) => getDb().scanCache.get(barcode),
  put: async (entry: ScanCacheEntry) => {
    await getDb().scanCache.put(entry);
  },
  remove: (barcode: Barcode) => getDb().scanCache.delete(barcode),
};

export const pendingLookupsRepository = {
  get: (barcode: Barcode) => getDb().pendingLookups.get(barcode),
  list: () => getDb().pendingLookups.toArray(),
  /** Lookups whose `nextAttemptAt` has passed. */
  listDue: (now: IsoInstant) => getDb().pendingLookups.where('nextAttemptAt').belowOrEqual(now).toArray(),
  put: async (row: PendingLookup) => {
    await getDb().pendingLookups.put(row);
  },
  remove: (barcode: Barcode) => getDb().pendingLookups.delete(barcode),
  clear: () => getDb().pendingLookups.clear(),
};

export const remindersRepository = {
  list: () => getDb().reminders.toArray(),
  get: (key: string) => getDb().reminders.get(key),
  put: async (row: PlannedReminder) => {
    await getDb().reminders.put(row);
  },
  remove: (key: string) => getDb().reminders.delete(key),
  /** Replaces the whole plan cache in one transaction. */
  replaceAll: (rows: PlannedReminder[]) => {
    const db = getDb();
    return db.transaction('rw', db.reminders, async () => {
      await db.reminders.clear();
      await db.reminders.bulkPut(rows);
    });
  },
};

export const metaRepository = {
  async get<K extends keyof MetaValues>(key: K): Promise<MetaValues[K] | undefined> {
    const row = await getDb().meta.get(key);
    return row?.value as MetaValues[K] | undefined;
  },
  async set<K extends keyof MetaValues>(key: K, value: MetaValues[K]): Promise<void> {
    await getDb().meta.put({ key, value });
  },
};
