// SPDX-License-Identifier: GPL-3.0-only
// Saving the add flow (docs/architecture.md 9.7). One transaction that creates the product if
// needed (§8.9), merges or creates the batch (§8.6), writes the `add` event, remembers the location,
// links a pending lookup (offline kind), and returns the AddResult the Saved screen shows.
import { missingDetails, UNKNOWN_PRODUCT_DEFAULTS } from '../../domain/product';
import { computeBagReadiness, computeHomeReadiness, isBagLocation, type BagReadiness } from '../../domain/bag';
import { shouldAskUsualPlace } from '../../domain/stock';
import {
  SETTINGS_ID,
  type AddFlowState,
  type AddKind,
  type AddResult,
  type Barcode,
  type ExpiryAnswer,
  type Id,
  type Product,
  type ScanCacheEntry,
} from '../../domain/types';
import { getClock, getDb, nextId } from '../context';
import { DataError } from '../errors';
import { inventorySnapshot } from '../queries';
import { runWrite, write } from '../write';
import { datesFromAnswer, placeUnits } from './internal';

export interface AddStockInput {
  kind: AddKind;
  /** The existing product (`known`). */
  productId?: Id | null;
  barcode?: Barcode | null;
  /** Name and category of a new product. */
  name?: string;
  categoryId?: Id | null;
  /** Container size in ml for `water`. */
  containerMl?: number;
  expiry: ExpiryAnswer;
  quantity: number;
  locationId: Id;
  /** A kit gap row: the checklist line a new product is linked to (go-bag G 8.1 item 3). */
  essentialId?: string | null;
}

export type AddStockResult = AddResult & { groupId: Id };

/** The add-flow reducer state at the transition into `saved`, as the operation's input. */
export function addStockInputFromFlow(state: AddFlowState): AddStockInput {
  if (!state.kind || !state.expiry || !state.locationId) {
    throw new DataError('invalidOperation', 'add flow is not complete');
  }
  return {
    kind: state.kind,
    productId: state.productId,
    barcode: state.barcode,
    name: state.name,
    categoryId: state.categoryId,
    containerMl: state.containerMl,
    expiry: state.expiry,
    quantity: state.quantity,
    locationId: state.locationId,
    essentialId: state.essentialId,
  };
}

const roundedOrNull = (v: number | null, min: number, max: number) => {
  if (v === null || !Number.isFinite(v)) return null;
  const r = Math.round(v);
  return r >= min && r <= max ? r : null;
};

function offFields(entry: ScanCacheEntry | undefined) {
  if (!entry || entry.status !== 'found') return {};
  const kcalOk = entry.kcalPer100 !== null && entry.kcalBasis !== null && entry.kcalPer100 >= 0 && entry.kcalPer100 <= 900;
  return {
    brand: entry.brand?.trim().slice(0, 80) || null,
    volumeMl: roundedOrNull(entry.volumeMl, 1, 1_000_000),
    massG: roundedOrNull(entry.massG, 1, 1_000_000),
    kcalPer100: kcalOk ? entry.kcalPer100 : null,
    kcalBasis: kcalOk ? entry.kcalBasis : null,
    source: 'off' as const,
  };
}

async function createProduct(input: AddStockInput): Promise<Product> {
  const db = getDb();
  const name = (input.name ?? '').trim();
  const base = {
    id: nextId(),
    barcode: null as Barcode | null,
    name,
    brand: null,
    kind: 'standard' as const,
    ...UNKNOWN_PRODUCT_DEFAULTS,
    usualLocationId: input.locationId,
    needsDetails: 0 as const,
    suggestionState: 'none' as const,
    petType: null,
    essentialId: input.essentialId ?? null,
    notes: null,
  };
  if (input.kind === 'water') {
    return write('products', {
      ...base,
      kind: 'waterContainer',
      categoryId: 'cat_water',
      unit: 'container',
      volumeMl: input.containerMl ?? 10000,
    });
  }
  if (!input.categoryId) throw new DataError('invalidOperation', 'a new product needs a category');
  const barcode = input.barcode ?? null;
  const cache = input.kind === 'foundNew' && barcode ? await db.scanCache.get(barcode) : undefined;
  return write('products', { ...base, barcode, categoryId: input.categoryId, ...offFields(cache) });
}

export async function addStock(input: AddStockInput): Promise<AddStockResult> {
  if (!Number.isInteger(input.quantity) || input.quantity < 1) {
    throw new RangeError('quantity must be an integer >= 1');
  }
  return runWrite(async () => {
    const db = getDb();
    const today = getClock().today();
    const before = await inventorySnapshot();

    // 1. The product: existing (`known`, or a barcode that already has a live product) or new.
    let product: Product | undefined;
    if (input.productId) {
      product = await db.products.get(input.productId);
      if (!product || product.deletedAt !== null) throw new DataError('notFound', `products/${input.productId}`);
    } else if (input.barcode && input.kind !== 'water') {
      product = (await db.products.where('barcode').equals(input.barcode).toArray()).find((p) => p.deletedAt === null);
    }
    const newProduct = product === undefined;
    const usualBefore = product?.usualLocationId ?? null;
    if (!product) product = await createProduct(input);
    else if (product.usualLocationId === null) {
      // §8.7: a product without a usual place takes the chosen one without a question.
      product = await write('products', { ...product, usualLocationId: input.locationId });
    }

    // 2–3. Merge or create the batch, and the `add` event.
    const groupId = nextId();
    const { batch, merge } = await placeUnits({
      groupId,
      productId: product.id,
      locationId: input.locationId,
      dates: datesFromAnswer(input.expiry),
      quantity: input.quantity,
      type: 'add',
    });

    // 4. Remember the location.
    const settings = await db.settings.get(SETTINGS_ID);
    if (settings && settings.lastUsedLocationId !== input.locationId) {
      await write('settings', { ...settings, lastUsedLocationId: input.locationId });
    }

    // 5. Link the queued lookup of an offline barcode to the new product.
    if (input.kind === 'offline' && product.barcode) {
      const pending = await db.pendingLookups.get(product.barcode);
      const now = getClock().now();
      await db.pendingLookups.put(
        pending
          ? { ...pending, productId: product.id }
          : { barcode: product.barcode, productId: product.id, createdAt: now, attempts: 0, lastAttemptAt: null, nextAttemptAt: now },
      );
    }

    // 6. The result.
    const after = await inventorySnapshot();
    const category = after.categories.find((c) => c.id === product.categoryId);
    const role = category?.role ?? 'other';
    // G 5: a bag gets its own before/after line; the home line counts home-counted batches only and
    // is left out when the chosen bag does not count toward home.
    const bag = after.locations.find((l) => l.id === input.locationId);
    const inBag = isBagLocation(bag) ? bag : null;
    let bagCover: AddResult['bagCover'] = null;
    if (inBag) {
      const brief = (r: BagReadiness) => ({
        coverHours: r.coverHours,
        waterHours: r.water.hours,
        foodHours: r.food.hours,
        waterStock: r.water.stock,
        foodStock: r.food.stock,
        limiting: r.limiting,
      });
      const b0 = computeBagReadiness(inBag, { ...before, kit: [], today });
      const b1 = computeBagReadiness(inBag, { ...after, kit: [], today });
      bagCover = {
        bagId: inBag.id,
        before: brief(b0),
        after: brief(b1),
        targetHours: inBag.targetHours,
        waterTarget: b1.water.target,
        foodTarget: b1.food.target,
        homeCounts: inBag.countsTowardHome,
      };
    }
    let coverLine: AddResult['coverLine'] = { type: 'unchanged' };
    if ((role === 'water' || role === 'food') && !(inBag && !inBag.countsTowardHome)) {
      if (category && missingDetails(product, category).length > 0) coverLine = { type: 'notCounted', role };
      else {
        const r0 = computeHomeReadiness({ ...before, today })[role];
        const r1 = computeHomeReadiness({ ...after, today })[role];
        coverLine = {
          type: role,
          daysBefore: r0.days,
          daysAfter: r1.days,
          stockAfter: r1.stock,
          target: r1.target,
          short: r1.short,
          met: r1.met,
        };
      }
    }
    const notification = await db.meta.get('notificationState');
    const prePermissionShownAt =
      (notification?.value as { prePermissionShownAt?: string | null } | undefined)?.prePermissionShownAt ?? null;
    const dated = batch.expiryDate !== null || batch.filledOn !== null;
    return {
      groupId,
      productId: product.id,
      batchId: batch.id,
      merge,
      newProduct,
      coverLine,
      askUsualPlace: !newProduct && shouldAskUsualPlace({ kind: input.kind, usualLocationId: usualBefore, locationId: input.locationId }),
      firstDatedSave: dated && prePermissionShownAt === null,
      bagCover,
    };
  });
}
