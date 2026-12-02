// SPDX-License-Identifier: GPL-3.0-only
// Saving the add flow (docs/architecture.md 9.7). One transaction that creates the product if
// needed (§8.9), writes the check card's numbers and the barcode's correction (docs/design/
// label-check.md §3, §5.2), merges or creates one batch per date (§8.6; label-check.md §6.1),
// writes the `add` events under one groupId, remembers the location, links a pending lookup
// (offline kind), and returns the AddResult the Saved screen shows.
import { allLines } from '../../domain/addFlow';
import { cacheValues, productPatchFromDraft } from '../../domain/labelCheck';
import { missingDetails, UNKNOWN_PRODUCT_DEFAULTS } from '../../domain/product';
import { computeBagReadiness, computeHomeReadiness, isBagLocation, type BagReadiness } from '../../domain/bag';
import { shouldAskUsualPlace } from '../../domain/stock';
import {
  SETTINGS_ID,
  type AddFlowState,
  type AddKind,
  type AddLine,
  type AddLineResult,
  type AddResult,
  type Barcode,
  type ExpiryAnswer,
  type Id,
  type LabelDraft,
  type Product,
  type ScanCacheEntry,
  type UnitId,
} from '../../domain/types';
import { getClock, getDb, nextId } from '../context';
import { DataError } from '../errors';
import { inventorySnapshot } from '../queries';
import { rememberCorrection } from '../repositories/labelCorrections';
import { runWrite, write } from '../write';
import { datesFromAnswer, placeUnits } from './internal';
import { clearAfterAdd, type ClearedLine } from './shopping';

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
  /**
   * label-check.md §6.1: every date of the add, equal dates already summed. When given, `expiry` and
   * `quantity` are ignored. One batch per date, in this order.
   */
  lines?: AddLine[];
  locationId: Id;
  /**
   * A kit gap row or the essentials picker: the checklist line the product is linked to (go-bag G 8.1
   * item 3). A new product takes it; an existing one takes it only while it has no line
   * (add-essentials.md E 4).
   */
  essentialId?: string | null;
  /** add-essentials.md E 7.2: the unit of a new product created from a checklist line. */
  unit?: UnitId | null;
  /**
   * The check card's numbers (label-check.md §3): always for a new product, for an existing one only
   * when the check was answered in this flow. `checked` sets `checkedAt`.
   */
  label?: LabelDraft | null;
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
    lines: allLines(state),
    locationId: state.locationId,
    essentialId: state.essentialId,
    unit: state.presetUnit,
    label: state.kind === 'known' && !state.labelAnswered ? null : state.label,
  };
}

function offFields(entry: ScanCacheEntry | undefined) {
  if (!entry || entry.status !== 'found') return {};
  const v = cacheValues(entry);
  return {
    brand: entry.brand?.trim().slice(0, 80) || null,
    ...v,
    sizeSource: v.massG !== null || v.volumeMl !== null ? ('off' as const) : null,
    energySource: v.kcalPer100 !== null ? ('off' as const) : null,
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
    sizeSource: null,
    energySource: null,
    massKind: null,
    checkedAt: null,
    dismissedFlags: [],
  };
  if (input.kind === 'water') {
    return write('products', {
      ...base,
      kind: 'waterContainer',
      categoryId: 'cat_water',
      unit: 'container',
      volumeMl: input.containerMl ?? 10000,
      sizeSource: 'user',
    });
  }
  if (!input.categoryId) throw new DataError('invalidOperation', 'a new product needs a category');
  const barcode = input.barcode ?? null;
  const cache = input.kind === 'foundNew' && barcode ? await db.scanCache.get(barcode) : undefined;
  const label = input.label ? productPatchFromDraft(input.label, getClock().now()) : {};
  const unit = input.kind === 'manual' && input.unit ? { unit: input.unit } : {};
  return write('products', { ...base, ...unit, barcode, categoryId: input.categoryId, ...offFields(cache), ...label });
}

/** An existing product gets the numbers of a check answered in this flow. */
async function applyLabel(product: Product, label: LabelDraft): Promise<Product> {
  const { checkedAt, ...values } = productPatchFromDraft(label, getClock().now());
  return write('products', { ...product, ...values, checkedAt: checkedAt ?? product.checkedAt });
}

export async function addStock(input: AddStockInput): Promise<AddStockResult> {
  const lines = input.lines && input.lines.length > 0 ? input.lines : [{ expiry: input.expiry, quantity: input.quantity }];
  for (const line of lines) {
    if (!Number.isInteger(line.quantity) || line.quantity < 1) throw new RangeError('quantity must be an integer >= 1');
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
    else {
      if (input.label) product = await applyLabel(product, input.label);
      // add-essentials.md E 4: a scanned or known product added for a line is linked to it, unless
      // it already counts for another line (it keeps that one; Saved says so).
      if (input.essentialId && product.essentialId === null) {
        product = await write('products', { ...product, essentialId: input.essentialId });
      }
      if (product.usualLocationId === null) {
        // §8.7: a product without a usual place takes the chosen one without a question.
        product = await write('products', { ...product, usualLocationId: input.locationId });
      }
    }
    // label-check.md §3.7: the user's numbers are remembered for the barcode.
    if (input.label) await rememberCorrection(product, input.label.packCount);

    // 2–3. One batch per date, each merged against the live batches including those written by an
    // earlier line of this add, and one `add` event each, all in one group (§6.1 Saving).
    const groupId = nextId();
    const results: AddLineResult[] = [];
    for (const line of lines) {
      const placed = await placeUnits({
        groupId,
        productId: product.id,
        locationId: input.locationId,
        dates: datesFromAnswer(line.expiry),
        quantity: line.quantity,
        type: 'add',
      });
      results.push({
        batchId: placed.batch.id,
        merge: placed.merge,
        quantity: line.quantity,
        expiryDate: placed.batch.expiryDate,
        expiryPrecision: placed.batch.expiryPrecision,
        filledOn: placed.batch.filledOn,
      });
    }
    const first = results[0] as AddLineResult;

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
    const dated = results.some((r) => r.expiryDate !== null || r.filledOn !== null);
    return {
      groupId,
      productId: product.id,
      batchId: first.batchId,
      merge: first.merge,
      lines: results,
      newProduct,
      coverLine,
      askUsualPlace: !newProduct && shouldAskUsualPlace({ kind: input.kind, usualLocationId: usualBefore, locationId: input.locationId }),
      firstDatedSave: dated && prePermissionShownAt === null,
      bagCover,
    };
  });
}

/**
 * "Add what you bought" (docs/design/shopping-list.md SL 8): the add and the shopping line it was
 * for, in one transaction. The line is cleared; a replacement takes the expired batch out of stock.
 */
export async function addStockForLine(
  input: AddStockInput,
  lineId: Id,
): Promise<AddStockResult & { shopping: ClearedLine }> {
  return runWrite(async () => {
    const result = await addStock(input);
    const shopping = await clearAfterAdd(lineId, result.productId, result.lines.map((l) => l.batchId));
    return { ...result, shopping };
  });
}
