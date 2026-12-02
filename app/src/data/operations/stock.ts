// SPDX-License-Identifier: GPL-3.0-only
// Stock movements: use (§8.5), remove a whole batch (use / replace / donate / discard), refill
// (§8.8), delete an item, move and edit a batch (§8.6 rule 7), the Expiring-list actions (§8.13) and Undo (§4.8).
// Each function is one read-write transaction; every batch it touches gets one StockEvent, and the
// events of one action share a groupId, which is what Undo takes.
import { addDays } from '../../domain/dates';
import { mergeKeysEqual, planUse } from '../../domain/stock';
import {
  SETTINGS_ID,
  type Batch,
  type ExpiryAnswer,
  type Id,
  type LocalDate,
  type MetaValues,
  type Product,
  type StockEvent,
  type StockEventType,
} from '../../domain/types';
import { getClock, getDb, nextId } from '../context';
import { DataError } from '../errors';
import { runWrite, write } from '../write';
import { datesFromAnswer, liveBatch, liveBatchesOf, placeUnits, saveBatch, writeEvent } from './internal';
import { forgetProductLines } from './shopping';

/* ------------------------------------------------------------------ use (§8.5) */

/**
 * Takes `n` units oldest first, or from the chosen batch (`batchId`, label-check.md §6.2: never
 * spills into another batch). One `use` event per batch touched; returns the groupId for Undo.
 */
export async function useStock(productId: Id, n: number, options: { batchId?: Id } = {}): Promise<Id> {
  if (!Number.isInteger(n) || n < 1) throw new RangeError('n must be an integer >= 1');
  return runWrite(async () => {
    const db = getDb();
    const product = await db.products.get(productId);
    if (!product || product.deletedAt !== null) throw new DataError('notFound', `products/${productId}`);
    const settings = await db.settings.get(SETTINGS_ID);
    const batches = await liveBatchesOf(productId);
    const chosen = options.batchId !== undefined ? batches.find((b) => b.id === options.batchId) : undefined;
    if (options.batchId !== undefined && !chosen) throw new DataError('notFound', `batches/${options.batchId}`);
    const total = chosen ? chosen.quantity : batches.reduce((s, b) => s + b.quantity, 0);
    if (n > total) throw new RangeError(`n (${n}) exceeds the stock (${total})`);
    const plan = planUse(batches, product, { waterRotationMonths: settings?.waterRotationMonths ?? 6 }, n, options);
    const groupId = nextId();
    for (const line of plan) {
      const b = batches.find((x) => x.id === line.batchId) as Batch;
      const written = await saveBatch(b, b.quantity - line.take);
      await writeEvent({ groupId, batch: written, type: 'use', quantityBefore: b.quantity, quantityDelta: -line.take });
    }
    return groupId;
  });
}

/* ------------------------------------------------------------------ whole batch */

export type RemoveBatchType = Extract<StockEventType, 'use' | 'replace' | 'donate' | 'discard'>;

/** Removes the whole batch with one event of `type` (Expiring actions, item detail → Remove batch). */
export async function removeBatch(batchId: Id, type: RemoveBatchType): Promise<Id> {
  return runWrite(async () => {
    const b = await liveBatch(batchId);
    const groupId = nextId();
    const written = await saveBatch(b, 0);
    await writeEvent({ groupId, batch: written, type, quantityBefore: b.quantity, quantityDelta: -b.quantity });
    return groupId;
  });
}

/* ------------------------------------------------------------------ delete an item */

/** How long an item deletion stays undoable on this device (the toast lasts seconds; this only prunes). */
const DELETED_KEEP_MS = 24 * 3600 * 1000;

/**
 * Deletes an item: tombstones the product and every live batch in one transaction (the batches
 * with quantity 0, §4.7, plus one `discard` event each, all in one group). Remembered label
 * corrections are per barcode and stay. Returns the group Undo restores: `undo(groupId)` brings
 * back the product and each batch exactly. A product with no live batch has no events; its group
 * is remembered in `meta.deletedProducts`.
 */
export async function deleteProduct(productId: Id): Promise<Id> {
  return runWrite(async () => {
    const db = getDb();
    const product = await db.products.get(productId);
    if (!product || product.deletedAt !== null) throw new DataError('notFound', `products/${productId}`);
    const groupId = nextId();
    for (const b of await liveBatchesOf(productId)) {
      const written = await saveBatch(b, 0);
      await writeEvent({ groupId, batch: written, type: 'discard', quantityBefore: b.quantity, quantityDelta: -b.quantity });
    }
    const gone = await write('products', product, 'delete');
    // shopping-list.md SL 9.1: the item's shopping list lines go with it.
    await forgetProductLines(productId);
    const now = Date.parse(getClock().now());
    const kept: MetaValues['deletedProducts'] = {};
    const previous = (await db.meta.get('deletedProducts'))?.value as MetaValues['deletedProducts'] | undefined;
    for (const [id, entry] of Object.entries(previous ?? {})) if (now - Date.parse(entry.at) < DELETED_KEEP_MS) kept[id] = entry;
    kept[groupId] = { productId, updatedAt: gone.updatedAt, at: getClock().now() };
    await db.meta.put({ key: 'deletedProducts', value: kept });
    return groupId;
  });
}

/* ------------------------------------------------------------------ refill (§8.8) */

/**
 * `count` containers of a self-filled batch get `filledOn = date`. All of them: the batch's fill
 * date changes; some: the batch is split. The refilled units are merged per §8.6. Every batch
 * touched gets a `refill` event (delta 0 when the containers stay in their batch).
 */
export async function refill(batchId: Id, count: number, date: LocalDate): Promise<Id> {
  return runWrite(async () => {
    const b = await liveBatch(batchId);
    if (b.filledOn === null) throw new DataError('invalidOperation', 'refill needs a self-filled batch');
    if (!Number.isInteger(count) || count < 1 || count > b.quantity) throw new RangeError('count out of range');
    const groupId = nextId();
    const dates = { expiryDate: null, expiryPrecision: 'none' as const, filledOn: date };
    const others = (await liveBatchesOf(b.productId)).filter((x) => x.id !== b.id);
    const collides = others.some((x) => mergeKeysEqual(x, { ...b, filledOn: date }));
    if (count === b.quantity && !collides) {
      const written = await write('batches', { ...b, filledOn: date, snoozedUntil: null });
      await writeEvent({ groupId, batch: written, type: 'refill', quantityBefore: b.quantity, quantityDelta: 0, previousFilledOn: b.filledOn });
      return groupId;
    }
    const left = b.quantity - count;
    const source = await saveBatch(b, left);
    await writeEvent({ groupId, batch: source, type: 'refill', quantityBefore: b.quantity, quantityDelta: -count, previousFilledOn: b.filledOn });
    await placeUnits({ groupId, productId: b.productId, locationId: b.locationId, dates, quantity: count, type: 'refill', exclude: b.id });
    return groupId;
  });
}

/* ------------------------------------------------------------------ edit and move (§8.6 rule 7) */

export interface BatchEdit {
  quantity?: number;
  expiry?: ExpiryAnswer;
  locationId?: Id;
}

export interface EditResult {
  /** The group Undo restores; `null` only when the edit changed nothing. */
  groupId: Id | null;
  /** The batch the edited one was merged into, if its new key collided with another batch. */
  mergedInto: Id | null;
}

/** What saving an edit would do (label-check.md §6.3 merge preview), computed before saving. */
export function editTarget(
  batch: Pick<Batch, 'id' | 'productId' | 'expiryDate' | 'filledOn' | 'locationId'>,
  others: readonly Batch[],
  next: { expiryDate: string | null; filledOn: string | null; locationId: Id },
): Batch | null {
  const key = { productId: batch.productId, ...next };
  return others.find((x) => x.id !== batch.id && x.deletedAt === null && mergeKeysEqual(x, key)) ?? null;
}

/**
 * Edits a batch (label-check.md §6.3, §6.5). Every edit is one undoable group: a quantity or date
 * change writes an `adjust` event, a change of place a `move` event, each with the previous date
 * and place. If the new merge key equals another live batch's, the edited batch is merged into it
 * and tombstoned: an `adjust` on the survivor (+b) and an `adjust` on the edited batch (−b).
 */
export async function editBatch(batchId: Id, edit: BatchEdit): Promise<EditResult> {
  return runWrite(async () => {
    const b = await liveBatch(batchId);
    const quantity = edit.quantity ?? b.quantity;
    if (!Number.isInteger(quantity) || quantity < 0) throw new RangeError('quantity must be an integer >= 0');
    const dates = edit.expiry ? datesFromAnswer(edit.expiry) : { expiryDate: b.expiryDate, expiryPrecision: b.expiryPrecision, filledOn: b.filledOn };
    const locationId = edit.locationId ?? b.locationId;
    const moved = locationId !== b.locationId;
    const groupId = nextId();
    const keyChanged = moved || dates.expiryDate !== b.expiryDate || dates.filledOn !== b.filledOn;
    const dateChanged = dates.expiryDate !== b.expiryDate || dates.expiryPrecision !== b.expiryPrecision;
    const previousExpiry = dateChanged ? { date: b.expiryDate, precision: b.expiryPrecision } : null;
    const next = { ...b, ...dates, locationId, snoozedUntil: keyChanged ? null : b.snoozedUntil };

    if (quantity > 0 && keyChanged) {
      const others = (await liveBatchesOf(b.productId)).filter((x) => x.id !== b.id);
      if (others.some((x) => mergeKeysEqual(x, next))) {
        const gone = await saveBatch(next, 0);
        await writeEvent({
          groupId,
          batch: gone,
          type: 'adjust',
          quantityBefore: b.quantity,
          quantityDelta: -b.quantity,
          previousLocationId: moved ? b.locationId : null,
          previousFilledOn: b.filledOn,
          previousExpiry: { date: b.expiryDate, precision: b.expiryPrecision },
        });
        const placed = await placeUnits({ groupId, productId: b.productId, locationId, dates, quantity, type: 'adjust', exclude: b.id });
        return { groupId, mergedInto: placed.batch.id };
      }
    }
    const filledChanged = dates.filledOn !== b.filledOn;
    if (quantity === b.quantity && !moved && !dateChanged && !filledChanged) return { groupId: null, mergedInto: null };
    const written = await saveBatch(next, quantity);
    await writeEvent({
      groupId,
      batch: written,
      type: moved && quantity === b.quantity ? 'move' : 'adjust',
      quantityBefore: b.quantity,
      quantityDelta: quantity - b.quantity,
      previousLocationId: moved ? b.locationId : null,
      previousFilledOn: b.filledOn,
      previousExpiry,
    });
    return { groupId, mergedInto: null };
  });
}

/** Moves a whole batch to another location (merging on collision). */
export function moveBatch(batchId: Id, locationId: Id): Promise<EditResult> {
  return editBatch(batchId, { locationId });
}

/** Moves every live batch of a location (E7, before deleting it), in one transaction. */
export async function moveAllBatches(fromLocationId: Id, toLocationId: Id): Promise<number> {
  return runWrite(async () => {
    const batches = (await getDb().batches.where('locationId').equals(fromLocationId).toArray()).filter((b) => b.deletedAt === null);
    for (const b of batches) await moveBatch(b.id, toLocationId);
    return batches.length;
  });
}

/* ------------------------------------------------------------------ Expiring actions (§8.13) */

export type ExpiringAction = 'used' | 'replaced' | 'donate' | 'snooze' | 'refilled';

export type ExpiringActionResult =
  | { kind: 'group'; groupId: Id }
  | { kind: 'snooze'; batchId: Id; previousSnoozedUntil: LocalDate | null };

export async function expiringAction(batchId: Id, action: ExpiringAction): Promise<ExpiringActionResult> {
  const today = getClock().today();
  switch (action) {
    case 'used':
      return { kind: 'group', groupId: await removeBatch(batchId, 'use') };
    case 'replaced':
      return { kind: 'group', groupId: await removeBatch(batchId, 'replace') };
    case 'donate':
      return { kind: 'group', groupId: await removeBatch(batchId, 'donate') };
    case 'refilled':
      return runWrite(async () => {
        const b = await liveBatch(batchId);
        return { kind: 'group' as const, groupId: await refill(batchId, b.quantity, today) };
      });
    case 'snooze':
      return runWrite(async () => {
        const b = await liveBatch(batchId);
        await write('batches', { ...b, snoozedUntil: addDays(today, 7) });
        return { kind: 'snooze' as const, batchId, previousSnoozedUntil: b.snoozedUntil };
      });
  }
}

/** Undo of "Remind me in 7 days". */
export async function undoSnooze(batchId: Id, previousSnoozedUntil: LocalDate | null): Promise<boolean> {
  return runWrite(async () => {
    const b = await getDb().batches.get(batchId);
    if (!b || b.deletedAt !== null) return false;
    await write('batches', { ...b, snoozedUntil: previousSnoozedUntil });
    return true;
  });
}

/* ------------------------------------------------------------------ Undo (§4.8) */

/** The batch is in the state the event wrote: quantity, liveness, place and dates. */
function leftAsEventLeftIt(b: Batch, e: StockEvent): boolean {
  const quantity = b.deletedAt === null ? b.quantity : 0;
  return (
    quantity === e.quantityBefore + e.quantityDelta &&
    b.locationId === e.locationId &&
    b.expiryDate === e.expiryDate &&
    b.filledOn === e.filledOn
  );
}

export type UndoResult = { ok: true } | { ok: false; reason: 'changed' | 'notFound' };

/**
 * Restores each batch the group touched to `quantityBefore` (and its fill date, location and
 * liveness) and tombstones the group's events. Refused, changing nothing, when a batch was written
 * after the event, or when restoring would put two live batches on one merge key.
 */
export async function undo(groupId: Id): Promise<UndoResult> {
  return runWrite(async () => {
    const db = getDb();
    const events = (await db.stockEvents.where('groupId').equals(groupId).toArray()).filter((e) => e.deletedAt === null);
    const deletions = (await db.meta.get('deletedProducts'))?.value as MetaValues['deletedProducts'] | undefined;
    const deletion = deletions?.[groupId];
    if (events.length === 0 && !deletion) return { ok: false, reason: 'notFound' };
    // An item deletion (deleteProduct): the product comes back first, then its batches below.
    let revived: Product | null = null;
    if (deletion) {
      const product = await db.products.get(deletion.productId);
      if (!product) return { ok: false, reason: 'notFound' };
      if (product.deletedAt === null || product.updatedAt > deletion.updatedAt) return { ok: false, reason: 'changed' };
      const category = await db.categories.get(product.categoryId);
      if (!category || category.deletedAt !== null) return { ok: false, reason: 'changed' };
      if (product.barcode !== null) {
        const same = await db.products.where('barcode').equals(product.barcode).toArray();
        if (same.some((p) => p.id !== product.id && p.deletedAt === null)) return { ok: false, reason: 'changed' };
      }
      const usual = product.usualLocationId === null ? null : await db.locations.get(product.usualLocationId);
      revived = { ...product, usualLocationId: usual && usual.deletedAt === null ? product.usualLocationId : null };
    }
    // One action can write several events on one batch (two lines of a move or of an add that
    // merge into the same batch). They are taken back newest first, so the oldest one decides; the
    // batch is compared with the newest, the only one that describes it as it is now.
    const byTime = [...events].sort((a, b) =>
      a.updatedAt !== b.updatedAt ? (a.updatedAt < b.updatedAt ? -1 : 1) : a.id < b.id ? -1 : a.id > b.id ? 1 : 0,
    );
    const eventsOfBatch = new Map<Id, StockEvent[]>();
    for (const e of byTime) {
      const list = eventsOfBatch.get(e.batchId);
      if (list) list.push(e);
      else eventsOfBatch.set(e.batchId, [e]);
    }
    const restored = new Map<Id, Batch>();
    for (const [batchId, list] of eventsOfBatch) {
      const b = await db.batches.get(batchId);
      if (!b) return { ok: false, reason: 'notFound' };
      const last = list[list.length - 1] as StockEvent;
      if (b.updatedAt > last.updatedAt) return { ok: false, reason: 'changed' };
      // m5: timestamps alone miss a write made after the clock stepped back. The batch must still
      // be exactly what the action's last event on it left behind.
      if (!leftAsEventLeftIt(b, last)) return { ok: false, reason: 'changed' };
      let before = b;
      for (let i = list.length - 1; i >= 0; i -= 1) {
        const e = list[i] as StockEvent;
        before = {
          ...before,
          quantity: e.quantityBefore,
          locationId: e.previousLocationId ?? before.locationId,
          filledOn: e.type === 'refill' || e.type === 'move' || e.type === 'adjust' ? (e.previousFilledOn ?? before.filledOn) : before.filledOn,
          // label-check.md §6.5: an edit or a merge that changed the date is restored exactly.
          ...(e.previousExpiryPrecision != null
            ? { expiryDate: e.previousExpiryDate ?? null, expiryPrecision: e.previousExpiryPrecision }
            : {}),
        };
      }
      restored.set(b.id, before);
    }
    // The restored state must keep the merge-key invariant (§4.7).
    const productIds = new Set([...restored.values()].map((b) => b.productId));
    // Units cannot come back to a deleted item unless this undo brings the item back (a stale group).
    for (const productId of productIds) {
      const owner = revived?.id === productId ? revived : await db.products.get(productId);
      const back = [...restored.values()].some((b) => b.productId === productId && b.quantity > 0);
      if (back && (!owner || (owner.deletedAt !== null && revived?.id !== productId))) return { ok: false, reason: 'changed' };
    }
    for (const productId of productIds) {
      const current = await liveBatchesOf(productId);
      const after = new Map(current.map((b) => [b.id, b]));
      for (const b of restored.values()) {
        if (b.productId !== productId) continue;
        if (b.quantity > 0) after.set(b.id, b);
        else after.delete(b.id);
      }
      // Only pairs with a batch this undo restores: two batches a "Keep both" import left on one
      // merge key are not this undo's business (m4).
      const list = [...after.values()];
      for (let i = 0; i < list.length; i += 1)
        for (let j = i + 1; j < list.length; j += 1) {
          const a = list[i] as Batch;
          const c = list[j] as Batch;
          if ((restored.has(a.id) || restored.has(c.id)) && mergeKeysEqual(a, c)) {
            return { ok: false, reason: 'changed' };
          }
        }
    }
    if (revived) {
      for (const b of restored.values()) {
        const place = await db.locations.get(b.locationId);
        if (b.quantity > 0 && (!place || place.deletedAt !== null)) return { ok: false, reason: 'changed' };
      }
      await write('products', revived, 'put');
    }
    for (const b of restored.values()) await write('batches', b, b.quantity === 0 ? 'delete' : 'put');
    for (const e of events) await write('stockEvents', e, 'delete');
    if (deletion && deletions) {
      const { [groupId]: _done, ...rest } = deletions;
      await db.meta.put({ key: 'deletedProducts', value: rest });
    }
    return { ok: true };
  });
}
