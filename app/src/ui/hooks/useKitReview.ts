// SPDX-License-Identifier: GPL-3.0-only
// Kit review read models (docs/architecture.md 4.11, 11.2): the review in progress and the last
// completed one, `null` when there is none.
import { currentKitReview, lastCompletedKitReview } from '../../data/queries';
import type { KitReview } from '../../domain/types';
import { useLive } from './useLive';

export function useCurrentKitReview(): KitReview | null | undefined {
  return useLive(() => currentKitReview(), []);
}

export function useLastCompletedKitReview(): KitReview | null | undefined {
  return useLive(() => lastCompletedKitReview(), []);
}
