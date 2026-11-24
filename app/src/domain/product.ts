// SPDX-License-Identifier: GPL-3.0-only
// MyPrepstock — product defaults, effective kcal and missing details (architecture.md §8.2, §8.9, §8.10).
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.

import type { Category, Flag, Product } from './types';

/** Energy of one whole unit, or `null` when it cannot be known (§8.2). `kcalPerUnit` wins. */
export function unitKcal(
  p: Pick<Product, 'kcalPerUnit' | 'kcalPer100' | 'kcalBasis' | 'massG' | 'volumeMl'>,
): number | null {
  if (p.kcalPerUnit !== null) return p.kcalPerUnit;
  if (p.kcalPer100 === null) return null;
  if (p.kcalBasis === 'g' && p.massG !== null) return Math.round((p.kcalPer100 * p.massG) / 100);
  if (p.kcalBasis === 'ml' && p.volumeMl !== null) return Math.round((p.kcalPer100 * p.volumeMl) / 100);
  return null;
}

export type MissingDetail = 'volume' | 'kcal' | 'mass';

/** Which details stop a product counting toward cover (§8.10). */
export function missingDetails(
  p: Pick<Product, 'kcalPerUnit' | 'kcalPer100' | 'kcalBasis' | 'massG' | 'volumeMl'>,
  category: Pick<Category, 'role'>,
): MissingDetail[] {
  if (category.role === 'water' && p.volumeMl === null) return ['volume'];
  if (category.role === 'food' && unitKcal(p) === null) return ['kcal'];
  if (category.role === 'petFood' && p.massG === null) return ['mass'];
  return [];
}

export function needsDetailsFlag(
  p: Pick<Product, 'kcalPerUnit' | 'kcalPer100' | 'kcalBasis' | 'massG' | 'volumeMl'>,
  category: Pick<Category, 'role'>,
): Flag {
  return missingDetails(p, category).length > 0 ? 1 : 0;
}

/** §8.9: the details-related fields of a product created from an unknown or not-found barcode, or by hand. */
export const UNKNOWN_PRODUCT_DEFAULTS = {
  unit: 'unit',
  unitLabel: null,
  volumeMl: null,
  massG: null,
  kcalPerUnit: null,
  kcalPer100: null,
  kcalBasis: null,
  source: 'manual',
} as const satisfies Partial<Product>;
