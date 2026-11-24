// SPDX-License-Identifier: GPL-3.0-only
// Batches (docs/architecture.md 4.7). Quantity changes that the user makes go through
// data/operations (they write StockEvents and keep the merge-key invariant); this repository is for
// reads and for the few writes that carry no stock movement.
import type { Batch, Id } from '../../domain/types';
import { getDb } from '../context';
import { syncedRepository } from './synced';

const repo = syncedRepository('batches');

export const batchesRepository = {
  get: repo.get,
  getLive: repo.getLive,
  list: repo.list,
  listAll: repo.listAll,
  async listByProduct(productId: Id): Promise<Batch[]> {
    return (await getDb().batches.where('productId').equals(productId).toArray()).filter((b) => b.deletedAt === null);
  },
  async listByLocation(locationId: Id): Promise<Batch[]> {
    return (await getDb().batches.where('locationId').equals(locationId).toArray()).filter((b) => b.deletedAt === null);
  },
};
