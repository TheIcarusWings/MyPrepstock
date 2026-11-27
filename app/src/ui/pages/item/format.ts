// SPDX-License-Identifier: GPL-3.0-only
// Text helpers of the item detail screen: names of categories and locations, units, amounts in the
// display unit system (docs/architecture.md 5.1) and the date forms of 5.2 rule 4.
import i18n from '../../../i18n';
import { unitKey, type QuantityForm } from '../../../i18n/format';
import {
  countText,
  formatDate,
  formatKcal,
  formatMeasure,
  formatMonth,
  type UnitSymbol,
} from '../../../i18n/format';
import { toYearMonth } from '../../../domain/dates';
import { massParts, volumeParts } from '../../../domain/units';
import type {
  Category,
  ExpiryPrecision,
  LocalDate,
  Location,
  Product,
  UnitSystem,
} from '../../../domain/types';

/** `t` for keys that are built at run time (`categories:<nameKey>`), where the typed `t` cannot go. */
function dynamic(ns: string, key: string, options: Record<string, unknown> = {}): string {
  const t = i18n.t as unknown as (k: string, o?: Record<string, unknown>) => string;
  return t(key, { ns, ...options });
}

export function locationName(location: Pick<Location, 'name' | 'nameKey'>): string {
  return location.name ?? dynamic('locations', location.nameKey ?? '');
}

export function categoryName(category: Pick<Category, 'name' | 'nameKey'>): string {
  return category.name ?? dynamic('categories', category.nameKey ?? '');
}

/** "bottle" / "bottles" (`custom` shows the user's label unchanged). */
export function unitName(product: Pick<Product, 'unit' | 'unitLabel'>, count: number, form: QuantityForm = 'subject'): string {
  if (product.unit === 'custom') return product.unitLabel ?? '';
  return dynamic('units', unitKey(product.unit, form), { count });
}

/** "12 bottles", "12本". `object` after a verb: "Use 1 bottle", ru "Использовать 1 бутылку". */
export function quantityText(product: Pick<Product, 'unit' | 'unitLabel'>, count: number, form: QuantityForm = 'subject'): string {
  return countText(count, unitName(product, count, form).trim());
}

function parts(value: number, unit: UnitSymbol): string {
  return formatMeasure(value, unit, { maximumFractionDigits: 1 });
}

/** "1.5 L", "500 ml"; US customary when the setting says so (display only). */
export function volumeText(ml: number, system: UnitSystem): string {
  const q = volumeParts(ml, system);
  return parts(q.value, q.unit);
}

/** "250 g", "3 kg". */
export function massText(g: number, system: UnitSystem): string {
  const q = massParts(g, system);
  return parts(q.value, q.unit);
}

export function kcalText(kcal: number): string {
  return formatKcal(kcal);
}

/** The device-local calendar date of an instant (History shows when the user did it). */
export function localDateOfInstant(instant: string): LocalDate {
  const d = new Date(instant);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** "Mar 2027" for a month-only answer, else "31 Mar 2027" (5.2 rule 4; tiles and lists). */
export function dateByPrecision(date: LocalDate, precision: ExpiryPrecision): string {
  return precision === 'month' ? formatMonth(toYearMonth(date)) : formatDate(date);
}
