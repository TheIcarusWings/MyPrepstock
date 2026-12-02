// SPDX-License-Identifier: GPL-3.0-only
// The words of a shopping line on screen (docs/design/shopping-list.md SL 6, SL 7): its name, the
// one sub-line that says why it is there, its amount, and the accessible name of its tick. Built on
// i18n/shopping, which the shared text and the printed sheet use too.
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { ceilMassParts, ceilVolumeParts, type ShoppingLine } from '../../../domain/shopping';
import type { Category, Location, Product, Settings, UnitSystem } from '../../../domain/types';
import { formatNumber, formatVolume, formatMass, unitSymbol, type UnitSymbol } from '../../../i18n/format';
import { aisleName, amountParts, amountText, lineName, type LineContext, type Translate } from '../../../i18n/shopping';

export interface LineText {
  ctx: LineContext;
  name(line: ShoppingLine): string;
  /** The plan list's sub-line (why the line is there). */
  sub(line: ShoppingLine): string;
  /** The shop row's sub-line ("Or any food with 5,320 kcal", "For the Go-bag"). */
  shopSub(line: ShoppingLine): string;
  amount(line: ShoppingLine): { value: string; unit: string } | null;
  amountText(line: ShoppingLine): string;
  /** "Água mineral 1.5 L, 12 bottles". */
  label(line: ShoppingLine): string;
  aisle(categoryId: string): string;
  bagName(id: string | null): string;
  /** A volume, mass or kcal amount rounded up: "17.5 L", "5,320 kcal", "1.8 kg". */
  resourceAmount(resource: 'water' | 'food' | 'petFood', amount: number): string;
}

function ceilText(resource: 'water' | 'food' | 'petFood', amount: number, system: UnitSystem, language: string): string {
  if (resource === 'food') return `${formatNumber(Math.ceil(amount))} ${unitSymbol('kcal', language)}`;
  const q = resource === 'water' ? ceilVolumeParts(amount, system) : ceilMassParts(amount, system);
  return `${formatNumber(q.value, { maximumFractionDigits: 1 })} ${unitSymbol(q.unit as UnitSymbol, language)}`;
}

export function useLineText(args: {
  products: readonly Product[] | undefined;
  categories: readonly Category[] | undefined;
  locations: readonly Location[] | undefined;
  settings: Settings | undefined;
}): LineText {
  const { t, i18n } = useTranslation('shopping');
  const { products, categories, locations, settings } = args;
  const language = i18n.language;
  return useMemo(() => {
    const tt = t as unknown as Translate;
    const unitSystem = settings?.unitSystem ?? 'metric';
    const ctx: LineContext = { t: tt, products: products ?? [], unitSystem, language };
    const bagName = (id: string | null) => {
      const l = (locations ?? []).find((x) => x.id === id);
      return l ? (l.name ?? tt(`locations:${l.nameKey ?? ''}`)) : '';
    };
    const resourceAmount = (resource: 'water' | 'food' | 'petFood', amount: number) => ceilText(resource, amount, unitSystem, language);
    const aisle = (id: string) => aisleName((categories ?? []).find((c) => c.id === id), tt);
    const days = settings?.targetDays ?? 7;
    const sub = (line: ShoppingLine): string => {
      if (line.gap) {
        const g = line.gap;
        if (g.bagId) return tt('shopping:line.bagGap', { bag: bagName(g.bagId), amount: resourceAmount(g.resource, g.toBuy) });
        if (line.plain && g.options.length === 0) {
          // The starter list: the Dashboard's arithmetic in one line.
          if (g.resource === 'water') return tt('shopping:line.starterWater', { perDay: formatVolume(g.perDay), days });
          if (g.resource === 'food') return tt('shopping:line.starterFood', { perDay: formatNumber(g.perDay), days });
          return tt('shopping:line.starterPet', { perDay: formatMass(g.perDay), days });
        }
        if (g.resource === 'water') return tt('shopping:line.water', { amount: resourceAmount('water', g.short) });
        if (g.resource === 'food') return tt('shopping:line.food', { amount: formatNumber(g.short) });
        return tt('shopping:line.petFood', { type: g.petType ?? 'other', amount: resourceAmount('petFood', g.short) });
      }
      if (line.rep) {
        const left = line.rep.urgent.daysLeft ?? 0;
        return left < 0 ? tt('shopping:line.expired', { count: -left }) : tt('shopping:line.expires', { count: left });
      }
      if (line.essentialReason === 'checklistBoth') return tt('shopping:line.checklistBoth', { bag: bagName(line.essentialBagId) });
      if (line.essentialReason === 'checklist') return tt('shopping:line.checklist');
      if (line.essentialReason === 'toPack') return tt('shopping:line.toPack');
      return aisle(line.categoryId);
    };
    const shopSub = (line: ShoppingLine): string => {
      if (line.gap?.resource === 'food' && !line.plain) {
        return tt('shopping:line.orAny', { amount: formatNumber(line.gap.toBuy) });
      }
      if (line.rep) {
        if (line.rep.urgentBagId) return tt('shopping:line.forBag', { bag: bagName(line.rep.urgentBagId) });
        return tt('shopping:line.replaces', { count: line.count ?? 0 });
      }
      if (line.kind === 'essential' && line.section === 'bag') return tt('shopping:line.forBag', { bag: bagName(line.bagId) });
      if (line.kind === 'manual' || line.kind === 'product') return '';
      return sub(line);
    };
    return {
      ctx,
      name: (line) => lineName(line, ctx),
      sub,
      shopSub,
      amount: (line) => amountParts(line, ctx),
      amountText: (line) => amountText(line, ctx),
      label: (line) => {
        const a = amountText(line, ctx);
        const n = lineName(line, ctx);
        return a ? tt('shopping:line.a11y', { name: n, amount: a }) : n;
      },
      aisle,
      bagName,
      resourceAmount,
    };
  }, [t, language, products, categories, locations, settings]);
}
