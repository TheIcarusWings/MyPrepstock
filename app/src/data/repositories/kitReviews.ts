// SPDX-License-Identifier: GPL-3.0-only
// Kit reviews (docs/architecture.md 4.11). At most one review is in progress; the write path enforces it.
import type { KitCheckId, KitReview, LocalDate } from '../../domain/types';
import { getClock } from '../context';
import { DataError } from '../errors';
import { runWrite } from '../write';
import { syncedRepository } from './synced';

const repo = syncedRepository('kitReviews');

export const kitReviewsRepository = {
  ...repo,
  async current(): Promise<KitReview | undefined> {
    return (await repo.list()).find((r) => r.completedOn === null);
  },
  /** Starts a review with frozen check ids (domain/kitReview buildCheckIds), or returns the open one. */
  start(checkIds: KitCheckId[], today: LocalDate = getClock().today()): Promise<KitReview> {
    return runWrite(async () => {
      const open = await kitReviewsRepository.current();
      if (open) return open;
      return repo.put({ startedOn: today, completedOn: null, checkIds, done: {}, note: null });
    });
  },
  /** Ticks or unticks one check ("Saved as you go"). */
  setCheck(id: string, checkId: KitCheckId, done: boolean): Promise<KitReview> {
    return runWrite(async () => {
      const r = await repo.getLive(id);
      if (!r) throw new DataError('notFound', `kitReviews/${id}`);
      const next = { ...r.done };
      if (done) next[checkId] = getClock().now();
      else delete next[checkId];
      return repo.update(id, { done: next });
    });
  },
  complete(id: string, today: LocalDate = getClock().today()): Promise<KitReview> {
    return repo.update(id, { completedOn: today });
  },
};
