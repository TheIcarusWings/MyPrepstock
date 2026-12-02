// SPDX-License-Identifier: GPL-3.0-only
// The Dexie database, its versions and the guarded open of docs/architecture.md 6 and 6.2:
//   - every schema version stays declared (rule 1); the list is injectable for the migration tests;
//   - a database written by a newer app is detected before Dexie touches it (rule 5, E13), because
//     Dexie 4 would otherwise silently reopen it at its stored version;
//   - before an upgrade the caller gets a chance to copy the newest snapshot (rule 4);
//   - a failing upgrade leaves the old data intact and reports `upgradeFailed` (E12);
//   - no IndexedDB at all reports `unavailable` (E15).
import Dexie, { type Table, type Transaction } from 'dexie';
import type {
  Batch,
  Category,
  ChangeLogEntry,
  Household,
  KitReview,
  LabelCorrection,
  Location,
  MetaRow,
  PendingLookup,
  Pet,
  PlannedReminder,
  Product,
  ScanCacheEntry,
  Settings,
  ShoppingItem,
  StockEvent,
} from '../domain/types';
import { liftEventV2toV3, liftLocationV1toV2, liftProductV2toV3 } from './migrations/rows';
import { DB_NAME, SCHEMA_VERSION, STORES_V1, STORES_V2, STORES_V3, STORES_V4 } from './schema';

export interface SchemaVersionDef {
  version: number;
  /** Dexie store strings of this version (`null` deletes a store). */
  stores: Record<string, string | null>;
  /** Pure data transform on rows (rule 3); runs inside Dexie's upgrade transaction. */
  upgrade?: (tx: Transaction) => Promise<void> | void;
}

/** Every version ever shipped, oldest first. Never edit an entry; append a new one. */
export const VERSIONS: readonly SchemaVersionDef[] = [
  { version: 1, stores: STORES_V1 },
  {
    // Go-bags (T35, docs/design/go-bag.md G 2.3): the bag fields on every location, live and
    // tombstoned. A deterministic lift: no updatedAt bump and no change-log row.
    version: 2,
    stores: STORES_V2,
    upgrade: async (tx: Transaction) => {
      await tx
        .table('locations')
        .toCollection()
        .modify((row: Record<string, unknown>) => {
          Object.assign(row, liftLocationV1toV2(row as unknown as Parameters<typeof liftLocationV1toV2>[0]));
        });
    },
  },
  {
    // Label check and batches (docs/design/label-check.md §5.1, §5.2, §6.5): the number sources on
    // every product, compared with this device's scan cache; the previous date on every event; the
    // new `labelCorrections` store. Like version 2 it bumps no updatedAt and writes no change log.
    version: 3,
    stores: STORES_V3,
    upgrade: async (tx: Transaction) => {
      const cache = new Map<string, ScanCacheEntry>();
      for (const entry of (await tx.table('scanCache').toArray()) as ScanCacheEntry[]) cache.set(entry.barcode, entry);
      await tx
        .table('products')
        .toCollection()
        .modify((row: Record<string, unknown>) => {
          const p = row as unknown as Parameters<typeof liftProductV2toV3>[0];
          Object.assign(row, liftProductV2toV3(p, p.barcode ? (cache.get(p.barcode) ?? null) : null));
        });
      await tx
        .table('stockEvents')
        .toCollection()
        .modify((row: Record<string, unknown>) => {
          Object.assign(row, liftEventV2toV3(row as unknown as Parameters<typeof liftEventV2toV3>[0]));
        });
    },
  },
  // The shopping list (docs/design/shopping-list.md SL 9.2): the new, empty `shoppingItems` store.
  // Additive: no existing row is touched, no updatedAt is bumped, no change-log row is written.
  { version: 4, stores: STORES_V4 },
];

export class PrepDb extends Dexie {
  declare household: Table<Household, string>;
  declare pets: Table<Pet, string>;
  declare settings: Table<Settings, string>;
  declare categories: Table<Category, string>;
  declare locations: Table<Location, string>;
  declare products: Table<Product, string>;
  declare batches: Table<Batch, string>;
  declare stockEvents: Table<StockEvent, string>;
  declare kitReviews: Table<KitReview, string>;
  declare labelCorrections: Table<LabelCorrection, string>;
  declare shoppingItems: Table<ShoppingItem, string>;
  declare changeLog: Table<ChangeLogEntry, number>;
  declare scanCache: Table<ScanCacheEntry, string>;
  declare pendingLookups: Table<PendingLookup, string>;
  declare reminders: Table<PlannedReminder, string>;
  declare meta: Table<MetaRow, string>;

  /** The newest version declared on this instance. */
  readonly codeVersion: number;

  constructor(name: string = DB_NAME, versions: readonly SchemaVersionDef[] = VERSIONS) {
    super(name);
    for (const v of versions) {
      const declared = this.version(v.version).stores(v.stores);
      if (v.upgrade) declared.upgrade(v.upgrade);
    }
    this.codeVersion = Math.max(...versions.map((v) => v.version));
  }
}

export function createDb(name: string = DB_NAME): PrepDb {
  return new PrepDb(name, VERSIONS);
}

/**
 * The schema version stored on disk, or `null` when the database does not exist yet. Dexie stores
 * `version × 10` natively and may add 1 when it patches a schema in place, hence the floor.
 */
export function storedSchemaVersion(
  name: string,
  idb: IDBFactory | undefined = globalThis.indexedDB,
): Promise<number | null> {
  return new Promise((resolve, reject) => {
    if (!idb) {
      reject(new Error('IndexedDB is not available'));
      return;
    }
    let created = false;
    const req = idb.open(name);
    req.onupgradeneeded = () => {
      // The database did not exist: abort so that probing never creates it.
      created = true;
      req.transaction?.abort();
    };
    req.onsuccess = () => {
      const version = req.result.version;
      req.result.close();
      resolve(created ? null : Math.floor(version / 10));
    };
    req.onerror = (event) => {
      if (created) {
        event.preventDefault();
        resolve(null);
      } else reject(req.error ?? new Error('IndexedDB open failed'));
    };
    req.onblocked = () => undefined;
  });
}

export type OpenResult =
  | { status: 'ok'; db: PrepDb; upgradedFrom: number | null; created: boolean }
  | { status: 'newerVersion'; storedVersion: number }
  | { status: 'upgradeFailed'; storedVersion: number; error: unknown }
  | { status: 'unavailable'; error: unknown };

export interface OpenOptions {
  /** Called before an upgrade from `oldVersion` runs (native: copy the snapshot to pre-upgrade). */
  onBeforeUpgrade?: (oldVersion: number) => Promise<void>;
  /** Another tab opened a newer version: this connection is closed; show "Reload to finish". */
  onVersionChange?: () => void;
  idb?: IDBFactory;
}

/** Opens `db` following §6.2. Never throws: every outcome is a value. */
export async function openDatabase(db: PrepDb, options: OpenOptions = {}): Promise<OpenResult> {
  let stored: number | null;
  try {
    stored = await storedSchemaVersion(db.name, options.idb);
  } catch (error) {
    return { status: 'unavailable', error };
  }
  if (stored !== null && stored > db.codeVersion) return { status: 'newerVersion', storedVersion: stored };
  const upgrading = stored !== null && stored < db.codeVersion;
  if (upgrading && stored !== null && options.onBeforeUpgrade) {
    try {
      await options.onBeforeUpgrade(stored);
    } catch {
      // The copy is a safety net. The upgrade itself is transactional, so it still runs.
    }
  }
  db.on('versionchange', () => {
    options.onVersionChange?.();
  });
  try {
    await db.open();
  } catch (error) {
    const name = (error as { name?: string } | null)?.name;
    if (name === 'VersionError') return { status: 'newerVersion', storedVersion: stored ?? db.codeVersion + 1 };
    if (name === 'MissingAPIError') return { status: 'unavailable', error };
    if (stored === null) return { status: 'unavailable', error };
    return { status: 'upgradeFailed', storedVersion: stored, error };
  }
  return { status: 'ok', db, upgradedFrom: upgrading ? stored : null, created: stored === null };
}

export { SCHEMA_VERSION };
