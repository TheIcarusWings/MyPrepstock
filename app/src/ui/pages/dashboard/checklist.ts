// SPDX-License-Identifier: GPL-3.0-only
// "Start from the recommended checklist" (docs/architecture.md 8.11): one placeholder product for
// each `linkedProducts` line of the selected preset that has no linked product yet. A placeholder is
// a product with no batches: it counts nowhere (§4.6) and is the "Checklist item" the user later
// fills in. Running it twice creates nothing the second time.
import type { EssentialItem, Product } from '../../../domain/types';
import type { Repositories } from '../../../services/types';

export type PlaceholderProduct = Omit<Product, 'id' | 'createdAt' | 'updatedAt' | 'deletedAt'>;

/** The placeholders still to create, in checklist order. */
export function placeholdersToCreate(
  essentials: readonly EssentialItem[],
  products: readonly Pick<Product, 'essentialId' | 'deletedAt'>[],
  label: (item: EssentialItem) => string,
): PlaceholderProduct[] {
  const linked = new Set(
    products.filter((p) => p.deletedAt === null && p.essentialId !== null).map((p) => p.essentialId),
  );
  return essentials
    .filter((item) => item.rule.kind === 'linkedProducts' && !linked.has(item.id))
    .map((item): PlaceholderProduct => ({
      barcode: null,
      name: label(item),
      brand: null,
      categoryId: item.categoryId,
      kind: 'standard',
      unit: 'unit',
      unitLabel: null,
      volumeMl: null,
      massG: null,
      kcalPerUnit: null,
      kcalPer100: null,
      kcalBasis: null,
      usualLocationId: null,
      source: 'preset',
      needsDetails: 0,
      suggestionState: 'none',
      petType: null,
      essentialId: item.id,
      notes: null,
      sizeSource: null,
      energySource: null,
      massKind: null,
      checkedAt: null,
      dismissedFlags: [],
    }));
}

/** Creates the missing placeholders one by one; returns how many were created. */
export async function startFromChecklist(
  products: Repositories['products'],
  essentials: readonly EssentialItem[],
  existing: readonly Pick<Product, 'essentialId' | 'deletedAt'>[],
  label: (item: EssentialItem) => string,
): Promise<number> {
  const missing = placeholdersToCreate(essentials, existing, label);
  for (const placeholder of missing) await products.put(placeholder);
  return missing.length;
}
