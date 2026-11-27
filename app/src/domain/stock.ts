// SPDX-License-Identifier: GPL-3.0-only
// MyPrepstock — oldest-first use plan, batch merge rule, usual-place question
// (architecture.md §8.5, §8.6, §8.7).
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.

import { dueDateOf } from './expiry';
import type {
  AddKind,
  Batch,
  BatchMergeKey,
  ExpiryPrecision,
  Id,
  MergeDecision,
  Product,
  Settings,
  UsePlanLine,
} from './types';

function cmp<T extends string>(a: T, b: T): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * Live batches of one product, oldest first: due date ascending (nulls last), then `createdAt`, then `id`.
 * The due date is the expiry date, or the refill-by date for self-filled water.
 */
export function useOrder<B extends Pick<Batch, 'id' | 'createdAt' | 'expiryDate' | 'filledOn' | 'deletedAt'>>(
  batches: readonly B[],
  product: Pick<Product, 'kind'>,
  settings: Pick<Settings, 'waterRotationMonths'>,
): B[] {
  const due = new Map<Id, string | null>();
  const live = batches.filter((b) => b.deletedAt === null);
  for (const b of live) due.set(b.id, dueDateOf(b, product, settings.waterRotationMonths).dueDate);
  return live.sort((a, b) => {
    const da = due.get(a.id) ?? null;
    const db = due.get(b.id) ?? null;
    if (da !== db) {
      if (da === null) return 1;
      if (db === null) return -1;
      return cmp(da, db);
    }
    return cmp(a.createdAt, b.createdAt) || cmp(a.id, b.id);
  });
}

/**
 * Takes `n` units from the oldest batches first. Never takes more than a batch holds and never more
 * than `n` in total; if `n` exceeds the stock the whole stock is taken. `n < 1` plans nothing.
 * With `batchId` (label-check.md §6.2, "Use from another batch") the plan is exactly one line from
 * that batch, `1 ≤ take ≤ batch.quantity`; it never spills into another batch. An unknown or
 * tombstoned batch plans nothing.
 */
export function planUse<B extends Pick<Batch, 'id' | 'createdAt' | 'expiryDate' | 'filledOn' | 'deletedAt' | 'quantity'>>(
  batches: readonly B[],
  product: Pick<Product, 'kind'>,
  settings: Pick<Settings, 'waterRotationMonths'>,
  n: number,
  options: { batchId?: Id } = {},
): UsePlanLine[] {
  if (options.batchId !== undefined) {
    const chosen = batches.find((b) => b.id === options.batchId && b.deletedAt === null && b.quantity >= 1);
    if (!chosen || Math.floor(n) < 1) return [];
    return [{ batchId: chosen.id, take: Math.min(Math.floor(n), chosen.quantity) }];
  }
  const plan: UsePlanLine[] = [];
  let left = Math.floor(n);
  for (const b of useOrder(batches, product, settings)) {
    if (left <= 0) break;
    const take = Math.min(b.quantity, left);
    if (take > 0) {
      plan.push({ batchId: b.id, take });
      left -= take;
    }
  }
  return plan;
}

export function mergeKey(b: BatchMergeKey): BatchMergeKey {
  return { productId: b.productId, expiryDate: b.expiryDate, locationId: b.locationId, filledOn: b.filledOn };
}

export function mergeKeysEqual(a: BatchMergeKey, b: BatchMergeKey): boolean {
  return (
    a.productId === b.productId &&
    a.expiryDate === b.expiryDate &&
    a.locationId === b.locationId &&
    a.filledOn === b.filledOn
  );
}

/** Decides whether an incoming batch merges into a live batch of the same product (§8.6). */
export function decideMerge(
  liveBatches: readonly Pick<Batch, 'id' | 'productId' | 'expiryDate' | 'locationId' | 'filledOn' | 'quantity' | 'deletedAt'>[],
  incoming: BatchMergeKey & { quantity: number },
): MergeDecision {
  const match = liveBatches.find((b) => b.deletedAt === null && mergeKeysEqual(b, incoming));
  if (!match) return { action: 'create' };
  return {
    action: 'merge',
    batchId: match.id,
    quantityBefore: match.quantity,
    quantityAfter: match.quantity + incoming.quantity,
  };
}

/** After a merge, precision becomes `day` if either side was `day`, else the existing one stays. */
export function mergedPrecision(existing: ExpiryPrecision, incoming: ExpiryPrecision): ExpiryPrecision {
  return existing === 'day' || incoming === 'day' ? 'day' : existing;
}

/** §8.7: ask only for a known product with a usual place that differs from the chosen one. */
export function shouldAskUsualPlace(args: {
  kind: AddKind;
  usualLocationId: Id | null;
  locationId: Id;
}): boolean {
  return args.kind === 'known' && args.usualLocationId !== null && args.locationId !== args.usualLocationId;
}
