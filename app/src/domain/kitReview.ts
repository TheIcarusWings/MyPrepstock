// SPDX-License-Identifier: GPL-3.0-only
// MyPrepstock — kit review checks and next review date (architecture.md §4.11).
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.

import { addMonths } from './dates';
import type { KitCheckId, KitReview, LocalDate, Location } from './types';

/**
 * Check ids frozen when a review starts: `loc:<id>` per live location in `sortOrder`, then `dates`,
 * `waterRefill` (only when a self-filled water batch exists), `lightPower`, `essentials`.
 */
export function buildCheckIds(
  locations: readonly Pick<Location, 'id' | 'sortOrder' | 'deletedAt'>[],
  hasWaterContainerBatch: boolean,
): KitCheckId[] {
  const locs = locations
    .filter((l) => l.deletedAt === null)
    .sort((a, b) => a.sortOrder - b.sortOrder || (a.id < b.id ? -1 : 1))
    .map((l) => `loc:${l.id}`);
  return [...locs, 'dates', ...(hasWaterContainerBatch ? ['waterRefill'] : []), 'lightPower', 'essentials'];
}

/** "3 of 8 checks done". Ticks for ids that are not in `checkIds` are ignored. */
export function reviewProgress(review: Pick<KitReview, 'checkIds' | 'done'>): { done: number; total: number } {
  return {
    done: review.checkIds.filter((id) => Object.prototype.hasOwnProperty.call(review.done, id)).length,
    total: review.checkIds.length,
  };
}

export function allChecksDone(review: Pick<KitReview, 'checkIds' | 'done'>): boolean {
  const { done, total } = reviewProgress(review);
  return done === total;
}

/** Latest `completedOn` of the live, completed reviews; `null` if none. */
export function latestCompletedOn(reviews: readonly Pick<KitReview, 'completedOn' | 'deletedAt'>[]): LocalDate | null {
  let latest: LocalDate | null = null;
  for (const r of reviews) {
    if (r.deletedAt === null && r.completedOn !== null && (latest === null || r.completedOn > latest)) latest = r.completedOn;
  }
  return latest;
}

/**
 * `addMonths(anchor, interval)` where the anchor is the latest `completedOn`, else the local date of
 * onboarding completion (converted by the caller, who knows the zone). `null` when there is no anchor.
 */
export function nextReviewDate(
  reviews: readonly Pick<KitReview, 'completedOn' | 'deletedAt'>[],
  onboardingCompletedOn: LocalDate | null,
  intervalMonths: number,
): LocalDate | null {
  const anchor = latestCompletedOn(reviews) ?? onboardingCompletedOn;
  return anchor === null ? null : addMonths(anchor, intervalMonths);
}
