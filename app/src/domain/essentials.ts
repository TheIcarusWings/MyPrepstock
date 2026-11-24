// SPDX-License-Identifier: GPL-3.0-only
// MyPrepstock — essentials checklist status (architecture.md §8.11).
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.

import type { Batch, EssentialItem, EssentialStatus, Household, Product, Readiness } from './types';

/**
 * Status of each checklist line. Expired batches still count for `linkedProducts` (the Expiring list
 * handles the date); only live batches of live products are summed.
 */
export function essentialsStatus(
  essentials: readonly EssentialItem[],
  household: Pick<Household, 'adults' | 'children'>,
  products: readonly Product[],
  batches: readonly Batch[],
  readiness: Pick<Readiness, 'water' | 'food'>,
): EssentialStatus[] {
  const people = household.adults + household.children;
  return essentials.map((item) => {
    let needed = 1;
    let have: number;
    if (item.rule.kind === 'linkedProducts') {
      needed = item.base + item.perPerson * people;
      const ids = new Set(products.filter((p) => p.deletedAt === null && p.essentialId === item.id).map((p) => p.id));
      have = batches
        .filter((b) => b.deletedAt === null && ids.has(b.productId))
        .reduce((s, b) => s + b.quantity, 0);
    } else if (item.rule.kind === 'waterTarget') {
      have = readiness.water.met ? 1 : 0;
    } else {
      have = readiness.food.met ? 1 : 0;
    }
    return { item, needed, have, met: have >= needed };
  });
}

export function essentialsCounts(statuses: readonly EssentialStatus[]): { met: number; total: number } {
  return { met: statuses.filter((s) => s.met).length, total: statuses.length };
}
