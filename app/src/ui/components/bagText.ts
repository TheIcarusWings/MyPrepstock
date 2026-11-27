// SPDX-License-Identifier: GPL-3.0-only
// Shared go-bag display helpers (docs/design/go-bag.md G 3.2 display unit, G 3.6 rule 2): the
// target in its own unit ("72 h", "7 days"), whole hours or days of cover, and the weight estimate
// in kilograms with one decimal ("27.6 kg"), always shown after the word "about".
import i18n from '../../i18n';
import { bagUnit, type BagUnit } from '../../domain/bag';
import { formatMeasure } from '../../i18n/format';

type TFn = (key: string, options?: Record<string, unknown>) => string;

function common(): TFn {
  return ((key: string, options?: Record<string, unknown>) =>
    (i18n.t as unknown as TFn)(`common:${key}`, options)) as TFn;
}

/** "72 h" for an hour target, "7 days" for a target of whole weeks or more. */
export function bagTargetText(targetHours: number, t: TFn = common()): string {
  return bagUnit(targetHours) === 'days'
    ? t('bag.target.days', { count: targetHours / 24 })
    : t('bag.target.hours', { count: targetHours });
}

/** The headline figure in the bag's unit: whole hours, or whole days rounded down. */
export function coverInUnit(hours: number | null, unit: BagUnit): number {
  const h = hours ?? 0;
  return unit === 'days' ? Math.floor(h / 24) : h;
}

/** The target in the bag's unit (168 → 7 for days). */
export function targetInUnit(targetHours: number, unit: BagUnit): number {
  return unit === 'days' ? targetHours / 24 : targetHours;
}

/** "27.6 kg": the estimate in kilograms with one decimal. */
export function formatWeight(grams: number): string {
  return formatMeasure(grams / 1000, 'kg', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}
