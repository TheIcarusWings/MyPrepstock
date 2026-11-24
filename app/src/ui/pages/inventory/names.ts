// SPDX-License-Identifier: GPL-3.0-only
// Display names and volume text for the Inventory screen.
import i18n from '../../../i18n';
import { formatNumber } from '../../../i18n/format';
import { volumeParts } from '../../../domain/units';
import type { Category, Location, UnitSystem } from '../../../domain/types';

type Named = Pick<Category | Location, 'name' | 'nameKey'>;

/** User-typed name, else the translated built-in name (`categories:` / `locations:`). */
export function displayName(ns: 'categories' | 'locations', item: Named): string {
  if (item.name !== null) return item.name;
  if (item.nameKey === null) return '';
  return (i18n.t as unknown as (key: string, options: { ns: string }) => string)(item.nameKey, { ns });
}

/**
 * Volume as the inventory lists show it: litres with up to two decimals ("0.5 L", "52.5 L"),
 * or fluid ounces / gallons in the imperial system (§5.1). Never feeds a calculation.
 */
export function volumeText(ml: number, system: UnitSystem): string {
  if (system === 'metric') {
    return `${formatNumber(ml / 1000, { maximumFractionDigits: 2 })} L`;
  }
  const q = volumeParts(ml, 'imperial');
  return `${formatNumber(q.value, { maximumFractionDigits: 1 })} ${q.unit}`;
}
