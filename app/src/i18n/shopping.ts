// SPDX-License-Identifier: GPL-3.0-only
// The words of a shopping list line (docs/design/shopping-list.md SL 6, SL 10), shared by the screens,
// the text that is shared and the printed sheet, so the three never disagree: the name, the amount
// with its unit, and the aisle. Product names are data and are never translated; checklist labels,
// units and category names come from their own namespaces (SL 13).
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.

import { ceilMassParts, ceilVolumeParts, COUNT_CAP, type ShoppingLine } from '../domain/shopping';
import type { ShoppingTextFormat } from '../domain/shoppingText';
import type { Category, Product, UnitSystem } from '../domain/types';
import { countText, formatNumber, unitSymbol, type UnitSymbol } from './format';

/** A translate function over any namespace (`units:bottle`, `presets:…`, `shopping:…`). */
export type Translate = (key: string, options?: Record<string, unknown>) => string;

export interface LineContext {
  t: Translate;
  products: readonly Product[];
  unitSystem: UnitSystem;
  language?: string;
}

const productOf = (line: ShoppingLine, products: readonly Product[]): Product | undefined =>
  line.productId ? products.find((p) => p.id === line.productId) : undefined;

/** "Água mineral 1.5 L", "Battery radio", "Sacos do lixo 50 L", or "Water" for a plain amount. */
export function lineName(line: ShoppingLine, ctx: LineContext): string {
  const p = productOf(line, ctx.products);
  if (p) return p.name;
  if (line.essential) return ctx.t(`presets:${line.essential.labelKey}`);
  if (line.name) return line.name;
  if (line.plain) {
    if (line.plain.resource === 'water') return ctx.t('shopping:line.plainWater');
    if (line.plain.resource === 'food') return ctx.t('shopping:line.plainFood');
    return ctx.t('shopping:line.plainPetFood', { type: line.gap?.petType ?? 'other' });
  }
  return '';
}

/** A plain amount's number and symbol, rounded up (SL 5.3): `{ value: "17.5", unit: "L" }`. */
export function plainParts(line: ShoppingLine, unitSystem: UnitSystem, language?: string): { value: string; unit: string } | null {
  if (!line.plain) return null;
  const { resource, amount } = line.plain;
  if (resource === 'food') return { value: formatNumber(amount), unit: unitSymbol('kcal', language) };
  const q = resource === 'water' ? ceilVolumeParts(amount, unitSystem) : ceilMassParts(amount, unitSystem);
  return { value: formatNumber(q.value, { maximumFractionDigits: 1 }), unit: unitSymbol(q.unit as UnitSymbol, language) };
}

/** A count shown on a line: "999+" past the cap. */
export function countLabel(count: number): string {
  return count > COUNT_CAP ? `${formatNumber(COUNT_CAP)}+` : formatNumber(count);
}

/** The unit word for `count` of the line's product or checklist line ("bottles", "unit"), or ''. */
export function unitWord(line: ShoppingLine, count: number, ctx: LineContext): string {
  const p = productOf(line, ctx.products);
  const unit = p ? p.unit : line.essential?.unit;
  if (!unit) return '';
  if (unit === 'custom') return (p?.unitLabel ?? '').trim();
  return ctx.t(`units:${unit}`, { count });
}

/** The amount column: `{ value: "12", unit: "bottles" }`, `{ value: "17.5", unit: "L" }`, or `null`. */
export function amountParts(line: ShoppingLine, ctx: LineContext): { value: string; unit: string } | null {
  const plain = plainParts(line, ctx.unitSystem, ctx.language);
  if (plain) return plain;
  if (line.count === null || line.count <= 0) return null;
  return { value: countLabel(line.count), unit: unitWord(line, line.count, ctx) };
}

/** "12 bottles", "17.5 L", or '' (for labels and announcements). */
export function amountText(line: ShoppingLine, ctx: LineContext): string {
  const parts = amountParts(line, ctx);
  if (!parts) return '';
  if (line.plain) return `${parts.value} ${parts.unit}`;
  const count = line.count ?? 0;
  if (count > COUNT_CAP) return `${parts.value} ${parts.unit}`.trim();
  return countText(count, parts.unit, ctx.language);
}

/** The aisle's name as the app shows it. */
export function aisleName(category: Pick<Category, 'name' | 'nameKey'> | undefined, t: Translate): string {
  if (!category) return t('categories:toolsOther');
  return category.name ?? t(`categories:${category.nameKey ?? 'toolsOther'}`);
}

/** The formatters of domain/shoppingText for the current language (SL 10). */
export function textFormat(args: LineContext & { categories: readonly Category[]; heading: string }): ShoppingTextFormat {
  const { categories, heading, language } = args;
  return {
    heading,
    aisle: (id) => aisleName(categories.find((c) => c.id === id), args.t),
    name: (line) => lineName(line, args),
    count: (n) => countLabel(n),
    plain: (line) => {
      const p = plainParts(line, args.unitSystem, language);
      return p ? `${p.value} ${p.unit}` : '';
    },
    upper: (text) => text.toLocaleUpperCase(language),
    ...(language ? { locale: language } : {}),
  };
}
