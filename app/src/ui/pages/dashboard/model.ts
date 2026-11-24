// SPDX-License-Identifier: GPL-3.0-only
// The Dashboard's pure view logic: what to print and in which order, with no React and no text.
// The numbers themselves come from domain/ (docs/architecture.md 8.1 to 8.3, 8.12); this file only
// arranges them (arithmetic terms, the limiting sub-line, day cells, the Expiring rows).
import { filledDayCells } from '../../../domain/readiness';
import type {
  CategoryRole,
  Household,
  NotCountedReason,
  Pet,
  PetType,
  Readiness,
  Settings,
} from '../../../domain/types';
import type { DueEntry, DueList } from '../../hooks/useReadiness';

/* ------------------------------------------------------------------ */
/* Household line and arithmetic (§8.1)                                */
/* ------------------------------------------------------------------ */

export interface PetCount {
  type: PetType;
  count: number;
}

/** Pets per type, in the order each type first appears. */
export function petCounts(pets: readonly Pet[]): PetCount[] {
  const out: PetCount[] = [];
  for (const pet of pets) {
    if (pet.deletedAt !== null) continue;
    const found = out.find((p) => p.type === pet.type);
    if (found) found.count += 1;
    else out.push({ type: pet.type, count: 1 });
  }
  return out;
}

export type ArithTerm =
  | { kind: 'people' | 'adults' | 'children'; count: number; amount: number }
  | { kind: 'pet'; petType: PetType; count: number; amount: number };

/**
 * "3 people × 3 L + 1 dog × 1 L": one term for the people, then one per (pet type, daily water)
 * group. A term whose count or amount is 0 is left out (no pets, no children).
 */
export function waterTerms(
  household: Pick<Household, 'adults' | 'children'>,
  pets: readonly Pet[],
  settings: Pick<Settings, 'waterMlPerPersonPerDay'>,
): ArithTerm[] {
  const terms: ArithTerm[] = [];
  const people = household.adults + household.children;
  if (people > 0 && settings.waterMlPerPersonPerDay > 0) {
    terms.push({ kind: 'people', count: people, amount: settings.waterMlPerPersonPerDay });
  }
  const groups: Array<{ petType: PetType; amount: number; count: number }> = [];
  for (const pet of pets) {
    if (pet.deletedAt !== null || pet.waterMlPerDay <= 0) continue;
    const found = groups.find((g) => g.petType === pet.type && g.amount === pet.waterMlPerDay);
    if (found) found.count += 1;
    else groups.push({ petType: pet.type, amount: pet.waterMlPerDay, count: 1 });
  }
  for (const g of groups) terms.push({ kind: 'pet', ...g });
  return terms;
}

/** "2 adults × 2,000 + 1 child × 1,400". Pet food is not energy for people, so pets are absent. */
export function foodTerms(
  household: Pick<Household, 'adults' | 'children'>,
  settings: Pick<Settings, 'kcalPerAdultPerDay' | 'kcalPerChildPerDay'>,
): ArithTerm[] {
  const terms: ArithTerm[] = [];
  if (household.adults > 0 && settings.kcalPerAdultPerDay > 0) {
    terms.push({ kind: 'adults', count: household.adults, amount: settings.kcalPerAdultPerDay });
  }
  if (household.children > 0 && settings.kcalPerChildPerDay > 0) {
    terms.push({ kind: 'children', count: household.children, amount: settings.kcalPerChildPerDay });
  }
  return terms;
}

/* ------------------------------------------------------------------ */
/* Headline (§8.3)                                                     */
/* ------------------------------------------------------------------ */

/** At most this many day cells are drawn; a longer target is drawn in proportion. */
export const MAX_DAY_CELLS = 14;

export interface DayCells {
  total: number;
  filled: number;
}

/** The row of day cells: `min(targetDays, headlineDays)` filled out of `targetDays`. */
export function dayCells(coverDays: number | null, targetDays: number): DayCells {
  const filled = filledDayCells(coverDays, targetDays);
  if (targetDays <= MAX_DAY_CELLS) return { total: targetDays, filled };
  return { total: MAX_DAY_CELLS, filled: Math.round((filled / targetDays) * MAX_DAY_CELLS) };
}

export type ResourceRef = { kind: 'water' } | { kind: 'food' } | { kind: 'petFood'; petType: PetType };

export interface LimitingView {
  /** The resources that run out first, in the order water, food, pet food. */
  first: ResourceRef[];
  /**
   * "Food would last 6 days." Only when exactly water or exactly food runs out first: the other
   * one of the two is named with its whole days. Left out for ties and when pet food limits.
   */
  alsoLasts: { resource: 'water' | 'food'; days: number } | null;
}

/** The sub-line under the headline; `null` when there is no cover to compare (no daily need). */
export function limitingView(readiness: Readiness): LimitingView | null {
  if (readiness.limiting.length === 0) return null;
  const first = readiness.limiting.map(
    (l): ResourceRef =>
      l === 'water' ? { kind: 'water' } : l === 'food' ? { kind: 'food' } : { kind: 'petFood', petType: l.petFood },
  );
  let alsoLasts: LimitingView['alsoLasts'] = null;
  if (readiness.limiting.length === 1) {
    const only = readiness.limiting[0];
    const other = only === 'water' ? ('food' as const) : only === 'food' ? ('water' as const) : null;
    const days = other === null ? null : readiness[other].days;
    if (other !== null && days !== null) alsoLasts = { resource: other, days: Math.floor(days) };
  }
  return { first, alsoLasts };
}

/* ------------------------------------------------------------------ */
/* Gap rows (§8.12)                                                    */
/* ------------------------------------------------------------------ */

export type NotCountedKind = 'food' | 'water' | 'petFood' | 'other';

export interface NotCountedGroup {
  reason: NotCountedReason;
  productIds: string[];
}

/** "2 food items not counted": the role when every item has the same one, else a plain count. */
export function notCountedKind(items: ReadonlyArray<{ role: CategoryRole }>): NotCountedKind {
  const roles = new Set(items.map((i) => i.role));
  if (roles.size !== 1) return 'other';
  const [role] = [...roles];
  return role === 'food' || role === 'water' || role === 'petFood' ? role : 'other';
}

/** The items grouped by reason, in order of first appearance: "No kcal yet: Mel 500 g, …". */
export function notCountedGroups(
  items: ReadonlyArray<{ productId: string; reason: NotCountedReason }>,
): NotCountedGroup[] {
  const groups: NotCountedGroup[] = [];
  for (const item of items) {
    const found = groups.find((g) => g.reason === item.reason);
    if (found) found.productIds.push(item.productId);
    else groups.push({ reason: item.reason, productIds: [item.productId] });
  }
  return groups;
}

/* ------------------------------------------------------------------ */
/* Expiring soon (§8.4)                                                */
/* ------------------------------------------------------------------ */

/** How many batches the Dashboard lists before "See all". */
export const EXPIRING_ROWS = 3;

/** The most urgent unsnoozed batches that are due within the alert window (`expired` to `d90`). */
export function expiringRows(due: DueList, limit = EXPIRING_ROWS): DueEntry[] {
  return due.entries
    .filter(
      (e) =>
        !e.info.snoozed &&
        (e.info.bucket === 'expired' ||
          e.info.bucket === 'd7' ||
          e.info.bucket === 'd30' ||
          e.info.bucket === 'd90'),
    )
    .slice(0, limit);
}
