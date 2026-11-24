// SPDX-License-Identifier: GPL-3.0-only
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.
// Kit review view model (docs/architecture.md 4.11, 19 T13): pure functions from the live rows to
// the sections, the facts printed under each check and the list each check opens. No React, no i18n.
import type {
  Batch,
  Category,
  EssentialStatus,
  Id,
  KitCheckId,
  LocalDate,
  Product,
  Settings,
} from '../../../domain/types';
import { addMonths } from '../../../domain/dates';
import { ROUTES } from '../../../routes';
import { CHECKLIST_ROUTE } from '../dashboard/destinations';
import type { DueList } from '../../hooks/useReadiness';

export type Check =
  | { id: KitCheckId; kind: 'loc'; locationId: Id }
  | { id: KitCheckId; kind: 'dates' | 'waterRefill' | 'lightPower' | 'essentials' };

export type SectionId = 'places' | 'dates' | 'supplies';

/** Reads a frozen check id; `null` for an id this version does not know (it is not shown). */
export function parseCheck(id: KitCheckId): Check | null {
  if (id.startsWith('loc:')) return { id, kind: 'loc', locationId: id.slice(4) };
  if (id === 'dates' || id === 'waterRefill' || id === 'lightPower' || id === 'essentials') {
    return { id, kind: id };
  }
  return null;
}

/** The checks of the review in its frozen order, under the three headings of the artboard. */
export function sections(checkIds: readonly KitCheckId[]): { id: SectionId; checks: Check[] }[] {
  const out: { id: SectionId; checks: Check[] }[] = [
    { id: 'places', checks: [] },
    { id: 'dates', checks: [] },
    { id: 'supplies', checks: [] },
  ];
  for (const id of checkIds) {
    const check = parseCheck(id);
    if (!check) continue;
    const at = check.kind === 'loc' ? 0 : check.kind === 'dates' ? 1 : 2;
    out[at]?.checks.push(check);
  }
  return out.filter((s) => s.checks.length > 0);
}

/** Two minutes a check: the "About 10 minutes left" of the artboard is 5 checks to go. */
export const MINUTES_PER_CHECK = 2;

export function minutesLeft(done: number, total: number): number {
  return Math.max(0, total - done) * MINUTES_PER_CHECK;
}

/** The meter fill, 0 to 1. */
export function progressFraction(done: number, total: number): number {
  return total === 0 ? 0 : done / total;
}

/** "Next review after this one": the interval after the day the review is marked done. */
export function nextAfterDone(today: LocalDate, settings: Pick<Settings, 'kitReviewIntervalMonths'>): LocalDate {
  return addMonths(today, settings.kitReviewIntervalMonths);
}

export interface KitFacts {
  /** Live batches with stock, per location id. */
  batchesByLocation: ReadonlyMap<Id, number>;
  /** Unsnoozed batch counts for "1 expired · 2 within 7 days · 2 within 30 days". */
  dates: { expired: number; soon: number; soonDays: number; later: number; laterDays: number };
  water: { count: number; filledOn: LocalDate | null; dueOn: LocalDate | null } | null;
  /** Products of the Light & power category with stock: "Lanterna", "Pilhas AA (8)". */
  lightPower: { name: string; quantity: number }[];
  essentials: { met: number; total: number; missing: EssentialStatus[] };
  waterCategoryId: Id | null;
  lightPowerCategoryId: Id | null;
}

interface FactsInput {
  settings: Pick<Settings, 'alertThresholds'>;
  categories: readonly Category[];
  products: readonly Product[];
  batches: readonly Batch[];
  due: DueList;
  essentials: { statuses: readonly EssentialStatus[]; met: number; total: number };
}

export function buildFacts(input: FactsInput): KitFacts {
  const productById = new Map(input.products.map((p) => [p.id, p]));
  const stocked = input.batches.filter((b) => b.deletedAt === null && b.quantity >= 1 && productById.has(b.productId));

  const batchesByLocation = new Map<Id, number>();
  for (const b of stocked) batchesByLocation.set(b.locationId, (batchesByLocation.get(b.locationId) ?? 0) + 1);

  // Buckets are positional (domain/expiry.ts bucketOf): `d7` is the smallest threshold, `d30` the middle.
  const [, middle, smallest] = input.settings.alertThresholds;
  const { byBucket } = input.due.summary;

  const containers = stocked.filter((b) => productById.get(b.productId)?.kind === 'waterContainer');
  const filled = containers.map((b) => b.filledOn).filter((d): d is LocalDate => d !== null).sort();
  const refills = input.due.entries
    .filter((e) => e.info.kind === 'refill' && e.info.dueDate !== null && containers.some((b) => b.id === e.batch.id))
    .map((e) => e.info.dueDate as LocalDate)
    .sort();
  const water =
    containers.length === 0
      ? null
      : {
          count: containers.reduce((sum, b) => sum + b.quantity, 0),
          filledOn: filled[0] ?? null,
          dueOn: refills[0] ?? null,
        };

  const lightPowerCategory = input.categories.find((c) => c.nameKey === 'lightPower');
  const quantities = new Map<Id, number>();
  for (const b of stocked) {
    const product = productById.get(b.productId);
    if (product && lightPowerCategory && product.categoryId === lightPowerCategory.id) {
      quantities.set(product.id, (quantities.get(product.id) ?? 0) + b.quantity);
    }
  }
  const lightPower = [...quantities]
    .map(([id, quantity]) => ({ name: productById.get(id)?.name ?? '', quantity }))
    .sort((a, b) => a.name.localeCompare(b.name));

  return {
    batchesByLocation,
    dates: {
      expired: byBucket.expired,
      soon: byBucket.d7,
      soonDays: smallest.days,
      later: byBucket.d30,
      laterDays: middle.days,
    },
    water,
    lightPower,
    // Water and food are targets with their own Dashboard rows; the review lists the items to find.
    essentials: {
      met: input.essentials.met,
      total: input.essentials.total,
      missing: input.essentials.statuses.filter(
        (s) => !s.met && s.item.rule.kind === 'linkedProducts',
      ),
    },
    waterCategoryId: input.categories.find((c) => c.role === 'water')?.id ?? null,
    lightPowerCategoryId: lightPowerCategory?.id ?? null,
  };
}

/**
 * Where a check leads: the filtered list the user ticks it from. `null` when there is nothing to
 * open (a place that was deleted since the review started).
 */
export function checkRoute(check: Check, facts: KitFacts, knownLocations: ReadonlySet<Id>): string | null {
  switch (check.kind) {
    case 'loc':
      return knownLocations.has(check.locationId)
        ? `${ROUTES.inventory}?location=${encodeURIComponent(check.locationId)}`
        : null;
    case 'dates':
      return ROUTES.expiring;
    case 'waterRefill':
      return facts.waterCategoryId === null
        ? null
        : `${ROUTES.inventory}?category=${encodeURIComponent(facts.waterCategoryId)}`;
    case 'lightPower':
      return facts.lightPowerCategoryId === null
        ? null
        : `${ROUTES.inventory}?category=${encodeURIComponent(facts.lightPowerCategoryId)}`;
    case 'essentials':
      return CHECKLIST_ROUTE;
  }
}
