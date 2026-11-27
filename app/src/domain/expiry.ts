// SPDX-License-Identifier: GPL-3.0-only
// MyPrepstock — due dates, expiry buckets and the Expiring-list counts (architecture.md §8.4).
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.

import { daysBetween } from './dates';
import type { AlertThreshold, Batch, DueInfo, ExpiryBucket, LocalDate, Product, Settings } from './types';
import { refillBy } from './water';

export type Thresholds = readonly [AlertThreshold, AlertThreshold, AlertThreshold];

/** Due date and its kind: refill-by for self-filled water, else the expiry date. */
export function dueDateOf(
  batch: Pick<Batch, 'expiryDate' | 'filledOn'>,
  product: Pick<Product, 'kind'>,
  waterRotationMonths: number,
): { dueDate: LocalDate | null; kind: DueInfo['kind'] } {
  if (product.kind === 'waterContainer' && batch.filledOn !== null) {
    return { dueDate: refillBy(batch.filledOn, waterRotationMonths), kind: 'refill' };
  }
  if (batch.expiryDate !== null) return { dueDate: batch.expiryDate, kind: 'expiry' };
  return { dueDate: null, kind: 'none' };
}

/** Positional bucket (`d7` is the smallest threshold whatever its number). The `enabled` switches are ignored. */
export function bucketOf(daysLeft: number | null, thresholds: Thresholds): ExpiryBucket {
  if (daysLeft === null) return 'none';
  if (daysLeft < 0) return 'expired';
  if (daysLeft <= thresholds[2].days) return 'd7';
  if (daysLeft <= thresholds[1].days) return 'd30';
  if (daysLeft <= thresholds[0].days) return 'd90';
  return 'later';
}

export function isSnoozed(batch: Pick<Batch, 'snoozedUntil'>, today: LocalDate): boolean {
  return batch.snoozedUntil !== null && today < batch.snoozedUntil;
}

export function dueInfo(
  batch: Pick<Batch, 'id' | 'expiryDate' | 'filledOn' | 'snoozedUntil'>,
  product: Pick<Product, 'kind'>,
  settings: Pick<Settings, 'alertThresholds' | 'waterRotationMonths'>,
  today: LocalDate,
): DueInfo {
  const { dueDate, kind } = dueDateOf(batch, product, settings.waterRotationMonths);
  const daysLeft = dueDate === null ? null : daysBetween(today, dueDate);
  return {
    batchId: batch.id,
    dueDate,
    kind,
    daysLeft,
    bucket: bucketOf(daysLeft, settings.alertThresholds),
    snoozed: isSnoozed(batch, today),
  };
}

export interface ExpiringSummary {
  /** Unsnoozed batches in `expired`, `d7`, `d30`, `d90`: "8 batches to act on". */
  toAct: number;
  /** Unsnoozed `expired` + `d7`: the tab badge. Hidden when 0. */
  badge: number;
  /** Unsnoozed batch count per bucket. */
  byBucket: Record<ExpiryBucket, number>;
}

export function expiringSummary(infos: readonly DueInfo[]): ExpiringSummary {
  const byBucket: Record<ExpiryBucket, number> = { expired: 0, d7: 0, d30: 0, d90: 0, later: 0, none: 0 };
  for (const info of infos) if (!info.snoozed) byBucket[info.bucket] += 1;
  return {
    toAct: byBucket.expired + byBucket.d7 + byBucket.d30 + byBucket.d90,
    badge: byBucket.expired + byBucket.d7,
    byBucket,
  };
}

/** Orders by due date ascending, undated last, then batch id. */
export function compareDue(a: DueInfo, b: DueInfo): number {
  if (a.dueDate !== b.dueDate) {
    if (a.dueDate === null) return 1;
    if (b.dueDate === null) return -1;
    return a.dueDate < b.dueDate ? -1 : 1;
  }
  return a.batchId < b.batchId ? -1 : a.batchId > b.batchId ? 1 : 0;
}

/** "Next after that": the first `limit` (default 5) `later` batches by due date. */
export function nextAfter(infos: readonly DueInfo[], limit = 5): DueInfo[] {
  return infos
    .filter((i) => i.bucket === 'later')
    .sort(compareDue)
    .slice(0, limit);
}

/** The earliest-due info (the inventory row badge), or `null` when there are no batches. */
export function earliestDue(infos: readonly DueInfo[]): DueInfo | null {
  const sorted = [...infos].sort(compareDue);
  return sorted[0] ?? null;
}

/**
 * How many distinct due dates a product's live batches have (label-check.md §6.4): "3 dates · first
 * Mar 2028". Batches with no date count as one date; places do not matter.
 */
export function distinctDueDates(infos: readonly Pick<DueInfo, 'dueDate'>[]): number {
  return new Set(infos.map((i) => i.dueDate ?? 'none')).size;
}
