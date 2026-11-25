// SPDX-License-Identifier: GPL-3.0-only
// The in-app reminder card data for the Dashboard (docs/architecture.md 10.3.7): the due rows of
// `notifications.dueInApp()` joined with the live inventory. The text is relative to today (a row
// can be read days after it became due), so it is written here, not taken from the notification.
import { daysBetween } from '../../../domain/dates';
import type { Batch, LocalDate, PlannedReminder, Product } from '../../../domain/types';

export interface InAppReminder {
  key: string;
  kind: 'expiry' | 'refill' | 'kitReview';
  /** The first product's name; null for the kit review. */
  name: string | null;
  /** Further products in the same reminder ("and 2 more"). */
  more: number;
  /** Days from today to the due date (negative once passed). */
  daysLeft: number;
  /** Where a tap goes: Expiring, the item, or the Kit review. */
  route: string;
}

export function inAppReminders(
  rows: readonly PlannedReminder[],
  products: readonly Pick<Product, 'id' | 'name' | 'kind'>[],
  batches: readonly Pick<Batch, 'id' | 'productId' | 'deletedAt'>[],
  today: LocalDate,
  routes: { expiring: string; kitReview: string; item: (productId: string) => string },
): InAppReminder[] {
  const productById = new Map(products.map((p) => [p.id, p]));
  const batchById = new Map(batches.filter((b) => b.deletedAt === null).map((b) => [b.id, b]));
  const out: InAppReminder[] = [];
  for (const row of rows) {
    const daysLeft = daysBetween(today, row.dueDate);
    if (row.kind === 'kitReview') {
      out.push({
        key: row.key,
        kind: 'kitReview',
        name: null,
        more: 0,
        daysLeft,
        route: routes.kitReview,
      });
      continue;
    }
    // Rows are rebuilt by the next reconcile; until then a used-up batch is simply left out.
    const productIds = [
      ...new Set(
        row.batchIds
          .map((id) => batchById.get(id)?.productId)
          .filter((id): id is string => id !== undefined && productById.has(id)),
      ),
    ];
    const first = productById.get(productIds[0] ?? '');
    if (!first) continue;
    out.push({
      key: row.key,
      kind: row.kind === 'refill' || first.kind === 'waterContainer' ? 'refill' : 'expiry',
      name: first.name,
      more: productIds.length - 1,
      daysLeft,
      route:
        productIds.length === 1 && row.kind === 'snooze' ? routes.item(first.id) : routes.expiring,
    });
  }
  return out;
}
