// SPDX-License-Identifier: GPL-3.0-only
// Read models used by screens and services (docs/architecture.md 11.2). Each is a plain async
// function over getDb(), so it can run inside a liveQuery (data/live.ts, ui/hooks/useLive.ts) and
// re-run whenever a row it touched changes. Only live rows are returned.
import {
  HOUSEHOLD_ID,
  SETTINGS_ID,
  type Barcode,
  type Batch,
  type Category,
  type Household,
  type Id,
  type KitReview,
  type LabelCorrection,
  type Location,
  type Pet,
  type Product,
  type ScanCacheEntry,
  type Settings,
  type ShoppingItem,
  type StockEvent,
} from '../domain/types';
import { formatLocalDate } from '../domain/dates';
import { getDb } from './context';
import { DataError } from './errors';

const live = <R extends { deletedAt: string | null }>(rows: R[]): R[] => rows.filter((r) => r.deletedAt === null);

export interface InventorySnapshot {
  household: Household;
  pets: Pet[];
  settings: Settings;
  categories: Category[];
  locations: Location[];
  products: Product[];
  batches: Batch[];
}

/** One consistent read of all the small tables (Dashboard, add flow, PDF, reminders planner). */
export function inventorySnapshot(): Promise<InventorySnapshot> {
  const db = getDb();
  return db.transaction(
    'r',
    [db.household, db.pets, db.settings, db.categories, db.locations, db.products, db.batches],
    async () => {
      const [household, settings, pets, categories, locations, products, batches] = await Promise.all([
        db.household.get(HOUSEHOLD_ID),
        db.settings.get(SETTINGS_ID),
        db.pets.toArray(),
        db.categories.toArray(),
        db.locations.toArray(),
        db.products.toArray(),
        db.batches.toArray(),
      ]);
      if (!household || !settings) throw new DataError('notSeeded', 'household or settings missing');
      return {
        household,
        settings,
        pets: live(pets),
        categories: live(categories),
        locations: live(locations),
        products: live(products),
        batches: live(batches),
      };
    },
  );
}

export interface ProductWithBatches {
  product: Product;
  batches: Batch[];
  /** Live events, newest first (the History). */
  events: StockEvent[];
}

export async function productWithBatches(id: Id): Promise<ProductWithBatches | null> {
  const db = getDb();
  return db.transaction('r', [db.products, db.batches, db.stockEvents], async () => {
    const product = await db.products.get(id);
    if (!product || product.deletedAt !== null) return null;
    const [batches, events] = await Promise.all([
      db.batches.where('productId').equals(id).toArray(),
      db.stockEvents.where('productId').equals(id).toArray(),
    ]);
    const history = live(events).sort((a, b) =>
      a.occurredAt !== b.occurredAt ? (a.occurredAt < b.occurredAt ? 1 : -1) : a.id < b.id ? 1 : -1,
    );
    return { product, batches: live(batches), events: history };
  });
}

export async function findProductByBarcode(barcode: Barcode): Promise<Product | null> {
  const rows = await getDb().products.where('barcode').equals(barcode).toArray();
  return rows.find((p) => p.deletedAt === null) ?? null;
}

/** The live label correction of a barcode (docs/design/label-check.md §5.2), or `null`. */
export async function labelCorrectionOf(barcode: Barcode): Promise<LabelCorrection | null> {
  const row = await getDb().labelCorrections.get(barcode);
  return row && row.deletedAt === null ? row : null;
}

/** The scan-cache entry of a barcode (device-local), or `null`. */
export async function scanCacheOf(barcode: Barcode): Promise<ScanCacheEntry | null> {
  return (await getDb().scanCache.get(barcode)) ?? null;
}

export async function currentKitReview(): Promise<KitReview | null> {
  const rows = await getDb().kitReviews.toArray();
  return rows.find((r) => r.deletedAt === null && r.completedOn === null) ?? null;
}

export async function lastCompletedKitReview(): Promise<KitReview | null> {
  const rows = live(await getDb().kitReviews.toArray()).filter((r) => r.completedOn !== null);
  rows.sort((a, b) => ((a.completedOn as string) < (b.completedOn as string) ? 1 : -1));
  return rows[0] ?? null;
}

export interface InventoryCounts {
  /** Products with at least one live batch (placeholders excluded, §4.6). */
  productsWithStock: number;
  liveBatches: number;
  locationsInUse: number;
}

export async function counts(): Promise<InventoryCounts> {
  const db = getDb();
  return db.transaction('r', [db.products, db.batches], async () => {
    const products = new Set(live(await db.products.toArray()).map((p) => p.id));
    const batches = live(await db.batches.toArray()).filter((b) => products.has(b.productId));
    return {
      productsWithStock: new Set(batches.map((b) => b.productId)).size,
      liveBatches: batches.length,
      locationsInUse: new Set(batches.map((b) => b.locationId)).size,
    };
  });
}

/** "Empty" in the sense of §10.4 rules 5 and 6: onboarding not completed and no live products. */
export async function isDatabaseEmpty(): Promise<boolean> {
  const db = getDb();
  return db.transaction('r', [db.settings, db.products], async () => {
    const settings = await db.settings.get(SETTINGS_ID);
    if (settings && settings.onboardingCompletedAt !== null) return false;
    return (await db.products.filter((p) => p.deletedAt === null).count()) === 0;
  });
}

/** The split suggestions dismissed on this device: bag id → signature (go-bag G 8.9 item 6). */
export async function bagSplitDismissed(): Promise<Record<Id, string>> {
  const row = await getDb().meta.get('bagSplitDismissed');
  return (row?.value as Record<Id, string> | undefined) ?? {};
}

/** The local calendar date of an instant on this device (§5.2: today follows the device zone). */
function localDateOf(instant: string): string {
  const d = new Date(instant);
  return formatLocalDate(d.getFullYear(), d.getMonth() + 1, d.getDate());
}

export interface ShoppingData {
  /** Live `shoppingItems` rows (docs/design/shopping-list.md SL 9.1). */
  items: ShoppingItem[];
  /** Live `add` events with the local date they happened on (SL 5.2 `addedSince`). */
  addEvents: Array<{ productId: Id; quantityDelta: number; date: string }>;
}

/** What the shopping list reads beyond the inventory snapshot. */
export function shoppingData(): Promise<ShoppingData> {
  const db = getDb();
  return db.transaction('r', [db.shoppingItems, db.stockEvents], async () => {
    const [items, events] = await Promise.all([db.shoppingItems.toArray(), db.stockEvents.toArray()]);
    return {
      items: live(items),
      addEvents: events
        .filter((e) => e.deletedAt === null && e.type === 'add')
        .map((e) => ({ productId: e.productId, quantityDelta: e.quantityDelta, date: localDateOf(e.occurredAt) })),
    };
  });
}
