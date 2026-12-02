// SPDX-License-Identifier: GPL-3.0-only
// MyPrepstock — IndexedDB (Dexie 4) schema declaration. Specified in docs/architecture.md section 6.
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.
//
// This file only declares the stores and indexes. Task T4 wires it into Dexie:
//
//   const db = new Dexie(DB_NAME);
//   db.version(1).stores(STORES_V1);
//
// which is the same as writing:
//
//   db.version(1).stores({
//     household:      'id',
//     pets:           'id',
//     settings:       'id',
//     categories:     'id',
//     locations:      'id',
//     products:       'id, barcode, categoryId, needsDetails, essentialId',
//     batches:        'id, productId, locationId, expiryDate, filledOn',
//     stockEvents:    'id, productId, batchId, groupId, occurredAt',
//     kitReviews:     'id, startedOn',
//     changeLog:      '++seq, [table+recordId]',
//     scanCache:      'barcode, fetchedAt',
//     pendingLookups: 'barcode, nextAttemptAt',
//     reminders:      'key, notificationId, fireAtLocal',
//     meta:           'key',
//   });

import type {
  Batch, Category, ChangeLogEntry, Household, KitReview, LabelCorrection, Location, MetaRow, PendingLookup,
  Pet, PlannedReminder, Product, ScanCacheEntry, Settings, ShoppingItem, StockEvent, SyncedTable,
} from '../domain/types';

export const DB_NAME = 'myprepstock';
/**
 * Version history (docs/architecture.md 6.2): 1 = first schema; 2 = go-bags (T35, the bag fields on
 * every location, docs/design/go-bag.md G 2.3); 3 = label check and batches (docs/design/
 * label-check.md §5, §6.5: number sources on products, previous dates on events, the
 * `labelCorrections` store); 4 = the shopping list (docs/design/shopping-list.md SL 9.2: the
 * `shoppingItems` store).
 */
export const SCHEMA_VERSION = 4;

/** Row type of every store. */
export interface StoreRows {
  household: Household;
  pets: Pet;
  settings: Settings;
  categories: Category;
  locations: Location;
  products: Product;
  batches: Batch;
  stockEvents: StockEvent;
  kitReviews: KitReview;
  labelCorrections: LabelCorrection;
  shoppingItems: ShoppingItem;
  changeLog: ChangeLogEntry;
  scanCache: ScanCacheEntry;
  pendingLookups: PendingLookup;
  reminders: PlannedReminder;
  meta: MetaRow;
}

export type StoreName = keyof StoreRows;

/** Dexie store definitions for schema version 1: primary key first, then indexes. */
export const STORES_V1 = {
  household: 'id',
  pets: 'id',
  settings: 'id',
  categories: 'id',
  locations: 'id',
  products: 'id, barcode, categoryId, needsDetails, essentialId',
  batches: 'id, productId, locationId, expiryDate, filledOn',
  stockEvents: 'id, productId, batchId, groupId, occurredAt',
  kitReviews: 'id, startedOn',
  changeLog: '++seq, [table+recordId]',
  scanCache: 'barcode, fetchedAt',
  pendingLookups: 'barcode, nextAttemptAt',
  reminders: 'key, notificationId, fireAtLocal',
  meta: 'key',
} as const satisfies Record<Exclude<StoreName, 'labelCorrections' | 'shoppingItems'>, string>;

/**
 * Schema version 2 (go-bags): the same stores and indexes as version 1. `isBag` is filtered in
 * memory over a handful of location rows, so no index is added; the upgrade only lifts rows.
 */
export const STORES_V2 = { ...STORES_V1 } as const satisfies Record<Exclude<StoreName, 'labelCorrections' | 'shoppingItems'>, string>;

/**
 * Schema version 3 (label check, docs/design/label-check.md §5.2): the `labelCorrections` store, one
 * row per barcode (its id is the barcode, so the primary key is the barcode).
 */
export const STORES_V3 = { ...STORES_V2, labelCorrections: 'id' } as const satisfies Record<Exclude<StoreName, 'shoppingItems'>, string>;

/**
 * Schema version 4 (shopping list, docs/design/shopping-list.md SL 9.2): the `shoppingItems` store. No
 * index beyond the key: a household has tens of rows, filtered in memory like bags.
 */
export const STORES_V4 = { ...STORES_V3, shoppingItems: 'id' } as const satisfies Record<StoreName, string>;

/**
 * Stores whose rows carry SyncFields. Every write to them appends a ChangeLogEntry in the same
 * transaction; they are the stores written to export files and snapshots.
 */
export const SYNCED_STORES = [
  'household', 'pets', 'settings', 'categories', 'locations',
  'products', 'batches', 'stockEvents', 'kitReviews', 'labelCorrections', 'shoppingItems',
] as const satisfies readonly SyncedTable[];

/** Device-local stores: never exported, never synced, rebuilt or refilled on demand. */
export const LOCAL_STORES = [
  'changeLog', 'scanCache', 'pendingLookups', 'reminders', 'meta',
] as const satisfies readonly StoreName[];

/** Fixed ids of the seeded rows (section 4.4 and 4.5 of the architecture). */
export const BUILT_IN_CATEGORY_IDS = [
  'cat_water', 'cat_food', 'cat_medicine', 'cat_light_power',
  'cat_fuel_cooking', 'cat_pets', 'cat_tools_other',
] as const;

export const SEEDED_LOCATION_IDS = ['loc_pantry', 'loc_garage', 'loc_go_bag', 'loc_bathroom'] as const;

/** The change log keeps at most this many entries; older ones are pruned at start-up. */
export const CHANGE_LOG_MAX_ENTRIES = 5000;
