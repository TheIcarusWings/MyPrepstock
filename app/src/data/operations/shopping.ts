// SPDX-License-Identifier: GPL-3.0-only
// The shopping list's writes (docs/design/shopping-list.md SL 9.1): the user's own lines, ticks,
// "Not this trip", pack choices, a bag's water and food on request, the clean-up of stale rows, and
// clearing a line when what it asked for is added (SL 8), with the expired batch taken out of stock
// in the same transaction. Every write goes through data/write.ts, so each appends a change-log entry.
import { carriesNothing, expiredDueBatches, isBagRequestId, staleRows } from '../../domain/shopping';
import { SETTINGS_ID, type Batch, type Id, type ShoppingItem, type ShoppingMeta } from '../../domain/types';
import { getClock, getDb, nextId } from '../context';
import { DataError } from '../errors';
import { runWrite, write, type Writable } from '../write';
import { liveBatchesOf, saveBatch, writeEvent } from './internal';

const EMPTY: Omit<ShoppingItem, 'id' | 'kind' | 'createdAt' | 'updatedAt' | 'deletedAt'> = {
  name: null,
  categoryId: null,
  productId: null,
  anyProduct: 0,
  quantity: null,
  replacesBatchId: null,
  checkedAt: null,
  leftOut: 0,
};

const cleanQuantity = (q: number | null | undefined): number | null =>
  q === null || q === undefined || !Number.isFinite(q) ? null : Math.min(9999, Math.max(1, Math.round(q)));

/** The row of a line, tombstoned or not. */
async function rowOf(lineId: Id): Promise<ShoppingItem | undefined> {
  return getDb().shoppingItems.get(lineId);
}

/** A worked-out line's row as it is now, live or a fresh one with the fixed id (SL 9.1: revived by a write). */
async function autoRow(lineId: Id): Promise<Writable<'shoppingItems'>> {
  const row = await rowOf(lineId);
  if (row && row.deletedAt === null) return row;
  return { ...EMPTY, id: lineId, kind: 'auto' };
}

/** Writes an `auto` row, or tombstones it when it carries nothing any more (SL 9.1). */
async function saveAuto(row: Writable<'shoppingItems'>): Promise<ShoppingItem | null> {
  if (carriesNothing(row)) {
    const existing = await rowOf(row.id);
    if (existing && existing.deletedAt === null) await write('shoppingItems', { ...existing, ...row }, 'delete');
    return null;
  }
  return write('shoppingItems', row);
}

export interface ManualInput {
  name: string;
  quantity?: number | null;
  categoryId?: Id | null;
}

/** "Add an item" (artboard 135): a line typed by the user. */
export function addManual(input: ManualInput): Promise<ShoppingItem> {
  return runWrite(() =>
    write('shoppingItems', {
      ...EMPTY,
      id: nextId(),
      kind: 'manual',
      name: input.name.trim().slice(0, 120),
      quantity: cleanQuantity(input.quantity),
      categoryId: input.categoryId ?? null,
    }),
  );
}

export interface ProductLineInput {
  productId: Id;
  quantity?: number | null;
  /** Expiring, More: the batch this line replaces. */
  replacesBatchId?: Id | null;
}

/**
 * "Use this", item detail and Expiring (SL 5.6): a line tied to a product. A live line for the same
 * product is updated instead of adding a second one.
 */
export function addProduct(input: ProductLineInput): Promise<ShoppingItem> {
  return runWrite(async () => {
    const db = getDb();
    const product = await db.products.get(input.productId);
    if (!product || product.deletedAt !== null) throw new DataError('notFound', `products/${input.productId}`);
    const existing = (await db.shoppingItems.toArray()).find(
      (r) => r.deletedAt === null && r.kind === 'product' && r.productId === input.productId,
    );
    if (existing) {
      return write('shoppingItems', {
        ...existing,
        quantity: cleanQuantity(input.quantity) ?? existing.quantity,
        replacesBatchId: input.replacesBatchId ?? existing.replacesBatchId,
      });
    }
    return write('shoppingItems', {
      ...EMPTY,
      id: nextId(),
      kind: 'product',
      productId: input.productId,
      quantity: cleanQuantity(input.quantity),
      replacesBatchId: input.replacesBatchId ?? null,
    });
  });
}

export interface LineEdit {
  name?: string;
  quantity?: number | null;
  categoryId?: Id | null;
}

/** The details sheet of the user's own line: name, amount, aisle. */
export function editLine(lineId: Id, edit: LineEdit): Promise<ShoppingItem> {
  return runWrite(async () => {
    const row = await rowOf(lineId);
    if (!row || row.deletedAt !== null || row.kind === 'auto') throw new DataError('notFound', `shoppingItems/${lineId}`);
    return write('shoppingItems', {
      ...row,
      ...(edit.name !== undefined && row.kind === 'manual' ? { name: edit.name.trim().slice(0, 120) } : {}),
      ...(edit.quantity !== undefined ? { quantity: cleanQuantity(edit.quantity) } : {}),
      ...(edit.categoryId !== undefined && row.kind === 'manual' ? { categoryId: edit.categoryId } : {}),
    });
  });
}

/** "Remove from list" (the user's own lines) or a bag request. Returns the row for Undo. */
export function removeLine(lineId: Id): Promise<ShoppingItem | null> {
  return runWrite(async () => {
    const row = await rowOf(lineId);
    if (!row || row.deletedAt !== null) return null;
    await write('shoppingItems', row, 'delete');
    return row;
  });
}

/** Undo of "Remove from list": the row comes back as it was. */
export function restoreLine(row: ShoppingItem): Promise<ShoppingItem> {
  return runWrite(() => write('shoppingItems', { ...row, deletedAt: null }));
}

/**
 * A tick (SL 6, SL 7): saved at once. Own lines carry it on their row; worked-out lines on an `auto`
 * row with the line's fixed id, tombstoned again when it carries nothing. Folded `product` rows
 * follow their `rep_` line.
 */
export function setChecked(lineId: Id, checked: boolean, foldedRowIds: readonly Id[] = []): Promise<void> {
  return runWrite(async () => {
    const at = checked ? getClock().now() : null;
    const row = await rowOf(lineId);
    if (row && row.deletedAt === null && row.kind !== 'auto') {
      await write('shoppingItems', { ...row, checkedAt: at });
    } else {
      await saveAuto({ ...(await autoRow(lineId)), checkedAt: at });
    }
    for (const id of foldedRowIds) {
      const folded = await rowOf(id);
      if (folded && folded.deletedAt === null && (folded.checkedAt !== null) !== checked) {
        await write('shoppingItems', { ...folded, checkedAt: at });
      }
    }
  });
}

/** "Not this trip" and "Put back" (worked-out lines only). A left-out line is not ticked. */
export function setLeftOut(lineId: Id, leftOut: boolean): Promise<void> {
  return runWrite(async () => {
    const row = await autoRow(lineId);
    if (row.kind !== 'auto') throw new DataError('invalidOperation', 'only worked-out lines are left out');
    await saveAuto({ ...row, leftOut: leftOut ? 1 : 0, ...(leftOut ? { checkedAt: null } : {}) });
  });
}

/** The pack choice of a water, food or pet-food line: a product, "Any", or the default (`null`). */
export function setPack(lineId: Id, choice: Id | 'any' | null): Promise<void> {
  return runWrite(async () => {
    const row = await autoRow(lineId);
    await saveAuto({
      ...row,
      productId: choice === 'any' || choice === null ? null : choice,
      anyProduct: choice === 'any' ? 1 : 0,
    });
  });
}

/**
 * Owner decision, 2 Dec 2026 (SL 17 question 3): a bag's water and food join the list on request.
 * The two rows are the request; they stay until the bag's gap closes (the clean-up then forgets them).
 */
export function requestBagSupplies(bagId: Id): Promise<void> {
  return runWrite(async () => {
    for (const id of [`water_${bagId}`, `food_${bagId}`]) {
      const row = await rowOf(id);
      if (row && row.deletedAt === null) continue;
      await write('shoppingItems', { ...EMPTY, id, kind: 'auto' });
    }
  });
}

/**
 * SL 9.1 clean-up, when the list opens and on resume, in one transaction: stale `auto` rows (their
 * line has not been worked out for more than 24 hours) and `product` rows whose product is gone.
 */
export function cleanUpShopping(generatedIds: ReadonlySet<string>): Promise<number> {
  return runWrite(async () => {
    const db = getDb();
    const items = await db.shoppingItems.toArray();
    const products = new Set((await db.products.toArray()).filter((p) => p.deletedAt === null).map((p) => p.id));
    const stale = staleRows(items, generatedIds, products, getClock().now());
    for (const row of stale) await write('shoppingItems', row, 'delete');
    return stale.length;
  });
}

/** "Delete item": the product's list lines go with it, in the caller's transaction. */
export async function forgetProductLines(productId: Id): Promise<void> {
  const db = getDb();
  for (const row of await db.shoppingItems.toArray()) {
    if (row.deletedAt !== null || row.productId !== productId) continue;
    if (row.kind === 'product') await write('shoppingItems', row, 'delete');
    else await saveAuto({ ...row, productId: null });
  }
}

export interface ClearedLine {
  /** The Undo group of the expired batches taken out of stock, or `null` when none was. */
  removedGroupId: Id | null;
  removed: Array<{ quantity: number; expiryDate: string | null }>;
  /** Batches of the product that had not expired and stay in stock. */
  kept: Array<{ quantity: number; expiryDate: string | null }>;
}

/**
 * SL 8 "Saving clears the line", inside the add's transaction (`runWrite` joins it): the line's row and
 * the rows folded into it are tombstoned. When the line is a replacement (`rep_`, or a product line
 * from Expiring), every expired due batch of the product gets a `replace` event and is tombstoned in
 * its own group, exactly as "Replaced" does (owner decision, 2 Dec 2026: removed on save, with Undo).
 */
export function clearAfterAdd(lineId: Id, productId: Id, addedBatchIds: readonly Id[] = []): Promise<ClearedLine> {
  return runWrite(async () => {
    const db = getDb();
    const row = await rowOf(lineId);
    const replaces = lineId.startsWith('rep_') || (row?.kind === 'product' && row.replacesBatchId !== null);
    const lineRows = (await db.shoppingItems.toArray()).filter(
      (r) =>
        r.deletedAt === null &&
        (r.id === lineId || (lineId.startsWith('rep_') && r.kind === 'product' && r.productId === productId)),
    );
    for (const r of lineRows) {
      if (isBagRequestId(r.id)) {
        // A bag request stays until the bag's gap closes; only the tick goes.
        if (r.checkedAt !== null) await write('shoppingItems', { ...r, checkedAt: null });
        continue;
      }
      await write('shoppingItems', r, 'delete');
    }
    const out: ClearedLine = { removedGroupId: null, removed: [], kept: [] };
    if (!replaces) return out;
    const product = await db.products.get(productId);
    const settings = await db.settings.get(SETTINGS_ID);
    if (!product || product.deletedAt !== null || !settings) return out;
    const today = getClock().today();
    const batches = await liveBatchesOf(productId);
    const keep = new Set(addedBatchIds);
    const expired = expiredDueBatches(product, batches, settings, today, keep);
    if (expired.length > 0) {
      const groupId = nextId();
      for (const b of expired) {
        const written = await saveBatch(b, 0);
        await writeEvent({ groupId, batch: written, type: 'replace', quantityBefore: b.quantity, quantityDelta: -b.quantity });
        out.removed.push({ quantity: b.quantity, expiryDate: b.expiryDate });
      }
      out.removedGroupId = groupId;
    }
    const gone = new Set(expired.map((b) => b.id));
    out.kept = batches
      .filter((b: Batch) => !gone.has(b.id) && !keep.has(b.id) && b.expiryDate !== null)
      .map((b) => ({ quantity: b.quantity, expiryDate: b.expiryDate }));
    return out;
  });
}

/* ------------------------------------------------------------------ device-local state (meta) */

export const DEFAULT_SHOPPING_META: ShoppingMeta = { mode: 'plan', scope: 'all', startedAt: null, queueTotal: null };

/** `meta['shopping']`: plan or shop mode and the scope, on this device only (SL 9.1). */
export async function shoppingMeta(): Promise<ShoppingMeta> {
  const row = await getDb().meta.get('shopping');
  return { ...DEFAULT_SHOPPING_META, ...((row?.value as ShoppingMeta | undefined) ?? {}) };
}

export function setShoppingMeta(patch: Partial<ShoppingMeta>): Promise<ShoppingMeta> {
  return runWrite(async () => {
    const next = { ...(await shoppingMeta()), ...patch };
    await getDb().meta.put({ key: 'shopping', value: next });
    return next;
  });
}
