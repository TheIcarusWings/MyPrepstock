// SPDX-License-Identifier: GPL-3.0-only
// Helpers shared by the operations. Every function here runs inside the caller's runWrite().
import { lastDayOfMonth } from '../../domain/dates';
import { decideMerge, mergedPrecision } from '../../domain/stock';
import type {
  Batch,
  ExpiryAnswer,
  ExpiryPrecision,
  Id,
  LocalDate,
  StockEvent,
  StockEventType,
} from '../../domain/types';
import { getClock, getDb, nextId } from '../context';
import { DataError } from '../errors';
import { write } from '../write';

export async function liveBatch(id: Id): Promise<Batch> {
  const b = await getDb().batches.get(id);
  if (!b || b.deletedAt !== null) throw new DataError('notFound', `batches/${id}`);
  return b;
}

export async function liveBatchesOf(productId: Id): Promise<Batch[]> {
  const rows = await getDb().batches.where('productId').equals(productId).toArray();
  return rows.filter((b) => b.deletedAt === null);
}

/** Writes a batch with a new quantity; 0 tombstones it in the same transaction (§4.7). */
export function saveBatch(batch: Batch, quantity: number, patch: Partial<Batch> = {}): Promise<Batch> {
  const next = { ...batch, ...patch, quantity };
  return write('batches', next, quantity === 0 ? 'delete' : 'put');
}

export interface EventArgs {
  groupId: Id;
  /** The batch as written by this action. */
  batch: Batch;
  type: StockEventType;
  quantityBefore: number;
  quantityDelta: number;
  previousFilledOn?: LocalDate | null;
  previousLocationId?: Id | null;
  /** label-check.md §6.5: the batch's date before the event, when the event changed it. */
  previousExpiry?: { date: LocalDate | null; precision: ExpiryPrecision } | null;
}

/** One History row for one batch. Its updatedAt is never earlier than the batch's (for Undo). */
export function writeEvent(a: EventArgs): Promise<StockEvent> {
  return write(
    'stockEvents',
    {
      id: nextId(),
      groupId: a.groupId,
      productId: a.batch.productId,
      batchId: a.batch.id,
      type: a.type,
      quantityDelta: a.quantityDelta,
      quantityBefore: a.quantityBefore,
      locationId: a.batch.locationId,
      expiryDate: a.batch.expiryDate,
      filledOn: a.batch.filledOn,
      previousFilledOn: a.previousFilledOn ?? null,
      previousLocationId: a.previousLocationId ?? null,
      previousExpiryDate: a.previousExpiry ? a.previousExpiry.date : null,
      previousExpiryPrecision: a.previousExpiry ? a.previousExpiry.precision : null,
      occurredAt: getClock().now(),
    },
    'put',
    { notBefore: a.batch.updatedAt },
  );
}

export interface BatchDates {
  expiryDate: LocalDate | null;
  expiryPrecision: ExpiryPrecision;
  filledOn: LocalDate | null;
}

/** The stored fields of an expiry answer (§5.2 rule 4; §8.8 for fill dates). */
export function datesFromAnswer(answer: ExpiryAnswer): BatchDates {
  switch (answer.type) {
    case 'month':
      return { expiryDate: lastDayOfMonth(answer.month), expiryPrecision: 'month', filledOn: null };
    case 'day':
      return { expiryDate: answer.date, expiryPrecision: 'day', filledOn: null };
    case 'none':
      return { expiryDate: null, expiryPrecision: 'none', filledOn: null };
    case 'filled':
      return { expiryDate: null, expiryPrecision: 'none', filledOn: answer.date };
  }
}

/**
 * Puts `quantity` units with the given key into the product's stock, merging per §8.6 or creating a
 * batch, and writes the event. `exclude` leaves one batch out of the merge candidates (the batch
 * being edited). Returns the batch written and the merge decision.
 */
export async function placeUnits(args: {
  groupId: Id;
  productId: Id;
  locationId: Id;
  dates: BatchDates;
  quantity: number;
  type: StockEventType;
  exclude?: Id;
}) {
  const candidates = (await liveBatchesOf(args.productId)).filter((b) => b.id !== args.exclude);
  const merge = decideMerge(candidates, {
    productId: args.productId,
    locationId: args.locationId,
    expiryDate: args.dates.expiryDate,
    filledOn: args.dates.filledOn,
    quantity: args.quantity,
  });
  let batch: Batch;
  let quantityBefore = 0;
  let previousExpiry: EventArgs['previousExpiry'] = null;
  if (merge.action === 'merge') {
    const target = candidates.find((b) => b.id === merge.batchId) as Batch;
    quantityBefore = target.quantity;
    const precision = mergedPrecision(target.expiryPrecision, args.dates.expiryPrecision);
    // A merge that sharpens the precision is undone exactly (§6.5).
    if (precision !== target.expiryPrecision) previousExpiry = { date: target.expiryDate, precision: target.expiryPrecision };
    batch = await saveBatch(target, merge.quantityAfter, {
      expiryPrecision: precision,
      snoozedUntil: null,
    });
  } else {
    batch = await write('batches', {
      id: nextId(),
      productId: args.productId,
      quantity: args.quantity,
      expiryDate: args.dates.expiryDate,
      expiryPrecision: args.dates.expiryPrecision,
      locationId: args.locationId,
      filledOn: args.dates.filledOn,
      snoozedUntil: null,
    });
  }
  await writeEvent({
    groupId: args.groupId,
    batch,
    type: args.type,
    quantityBefore,
    quantityDelta: args.quantity,
    previousExpiry,
  });
  return { batch, merge };
}
