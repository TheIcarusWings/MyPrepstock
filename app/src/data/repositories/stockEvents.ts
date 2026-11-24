// SPDX-License-Identifier: GPL-3.0-only
// Stock events, the item History (docs/architecture.md 4.8). Written only by data/operations.
import type { Id, StockEvent } from '../../domain/types';
import { getDb } from '../context';

const newestFirst = (a: StockEvent, b: StockEvent) =>
  a.occurredAt < b.occurredAt ? 1 : a.occurredAt > b.occurredAt ? -1 : a.id < b.id ? 1 : -1;

export const stockEventsRepository = {
  get: (id: Id) => getDb().stockEvents.get(id),
  /** Live events of a product, newest first. */
  async listByProduct(productId: Id): Promise<StockEvent[]> {
    const rows = await getDb().stockEvents.where('productId').equals(productId).toArray();
    return rows.filter((e) => e.deletedAt === null).sort(newestFirst);
  },
  async listByGroup(groupId: Id): Promise<StockEvent[]> {
    return getDb().stockEvents.where('groupId').equals(groupId).toArray();
  },
};
