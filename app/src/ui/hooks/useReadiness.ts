// SPDX-License-Identifier: GPL-3.0-only
// Derived read models (docs/architecture.md 11.1 rule 3, 11.2): live rows from useInventory() and
// today from useToday(), combined with the domain functions in render (useMemo). Never stored.
//   useReadiness()   computeReadiness (§8.1–8.3): water, food, pet food, coverDays, limiting,
//                    notCounted
//   useEssentials()  essentialsStatus (§8.11) for the selected country preset, with met / total
//   useDueList()     dueInfo for every live batch (§8.4), most urgent first, with the summary
//                    (to act on, tab badge, per bucket) and "Next after that"
//   useGapList()     gapList (§8.12)
//   useBags()        live go-bags in sortOrder (docs/design/go-bag.md G 3.7)
//   useBagReadiness(bagId)  computeBagReadiness (G 3.2): hours, kit, weight
//   useHomeContribution()   what the counting bags add to home cover (G 3.3)
// Home readiness, the home checklist and the gap list count home-counted batches only (G 3.1).
import { useMemo } from 'react';
import {
  computeBagReadiness,
  computeHomeReadiness,
  homeContribution,
  homeCountedBatches,
  liveBags,
  scopeBatches,
  type BagContribution,
  type BagReadiness,
  type ListScope,
} from '../../domain/bag';
import { gapList, type GapRow } from '../../domain/readiness';
import { essentialsCounts, essentialsStatus } from '../../domain/essentials';
import {
  compareDue,
  dueInfo,
  expiringSummary,
  nextAfter,
  type ExpiringSummary,
} from '../../domain/expiry';
import type {
  Batch,
  DueInfo,
  EssentialStatus,
  LiveBag,
  Location,
  Product,
  Readiness,
} from '../../domain/types';
import { bagSplitDismissed } from '../../data/queries';
import { getPreset } from '../../presets';
import { useLive } from './useLive';
import { useInventory } from './useInventory';
import { useToday } from './useToday';

export function useReadiness(): Readiness | undefined {
  const inventory = useInventory();
  const today = useToday();
  return useMemo(
    () => (inventory ? computeHomeReadiness({ ...inventory, today }) : undefined),
    [inventory, today],
  );
}

export interface EssentialsView {
  statuses: EssentialStatus[];
  met: number;
  total: number;
}

export function useEssentials(): EssentialsView | undefined {
  const inventory = useInventory();
  const readiness = useReadiness();
  return useMemo(() => {
    if (!inventory || !readiness) return undefined;
    const statuses = essentialsStatus(
      getPreset(inventory.settings.countryPresetId).essentials,
      inventory.household,
      inventory.products,
      homeCountedBatches(inventory.batches, inventory.locations),
      readiness,
    );
    return { statuses, ...essentialsCounts(statuses) };
  }, [inventory, readiness]);
}

export function useGapList(): GapRow[] | undefined {
  const inventory = useInventory();
  const readiness = useReadiness();
  const essentials = useEssentials();
  const today = useToday();
  return useMemo(() => {
    if (!inventory || !readiness || !essentials) return undefined;
    return gapList({
      readiness,
      essentials: essentials.statuses,
      categories: inventory.categories,
      products: inventory.products,
      batches: homeCountedBatches(inventory.batches, inventory.locations),
      today,
    });
  }, [inventory, readiness, essentials, today]);
}

/** Live go-bags in sortOrder (G 3.7). The scope controls show only while this is not empty. */
export function useBags(): LiveBag[] | undefined {
  const inventory = useInventory();
  return useMemo(() => (inventory ? liveBags(inventory.locations) : undefined), [inventory]);
}

/** Bag readiness (G 3.2) of a live bag; `null` when the id is not a live bag. */
export function useBagReadiness(bagId: string | null): { bag: LiveBag; readiness: BagReadiness } | null | undefined {
  const inventory = useInventory();
  const today = useToday();
  return useMemo(() => {
    if (!inventory) return undefined;
    const bag = liveBags(inventory.locations).find((b) => b.id === bagId);
    if (!bag) return null;
    const kit = getPreset(inventory.settings.countryPresetId).kit;
    return { bag, readiness: computeBagReadiness(bag, { ...inventory, kit, today }) };
  }, [inventory, today, bagId]);
}

/** What each bag that counts toward home adds to the home meters (G 3.3). */
export function useHomeContribution(): BagContribution[] | undefined {
  const inventory = useInventory();
  const today = useToday();
  return useMemo(() => (inventory ? homeContribution(inventory.locations, { ...inventory, today }) : undefined), [inventory, today]);
}

export interface DueEntry {
  info: DueInfo;
  batch: Batch;
  product: Product;
  location: Location | undefined;
}

export interface DueList {
  /** Every live batch of a live product, most urgent first (undated last). */
  entries: DueEntry[];
  /** Counts of unsnoozed batches: `toAct` ("8 to act on"), `badge` (tab badge), `byBucket`. */
  summary: ExpiringSummary;
  /** The first five `later` batches by due date ("Next after that"). */
  nextAfter: DueEntry[];
}

export function useDueList(): DueList | undefined {
  const inventory = useInventory();
  const today = useToday();
  return useMemo(() => {
    if (!inventory) return undefined;
    const products = new Map(inventory.products.map((p) => [p.id, p]));
    const locations = new Map(inventory.locations.map((l) => [l.id, l]));
    const entries: DueEntry[] = [];
    for (const batch of inventory.batches) {
      const product = products.get(batch.productId);
      if (!product) continue;
      entries.push({
        info: dueInfo(batch, product, inventory.settings, today),
        batch,
        product,
        location: locations.get(batch.locationId),
      });
    }
    entries.sort((a, b) => compareDue(a.info, b.info));
    const byBatch = new Map(entries.map((e) => [e.batch.id, e]));
    const infos = entries.map((e) => e.info);
    return {
      entries,
      summary: expiringSummary(infos),
      nextAfter: nextAfter(infos).flatMap((i) => byBatch.get(i.batchId) ?? []),
    };
  }, [inventory, today]);
}

/** Split suggestions dismissed on this device (bag id → signature). */
export function useBagSplitDismissed(): Record<string, string> | undefined {
  return useLive(() => bagSplitDismissed(), []);
}

/**
 * The due list narrowed to a list scope (go-bag G 8.4 rule 3): sections, counts and "Next after
 * that" follow the scope. The tab badge keeps counting every batch (it reads `useDueList`).
 */
export function scopeDueList(due: DueList, scope: ListScope, locations: readonly Location[]): DueList {
  if (scope.kind === 'all') return due;
  const keep = new Set(scopeBatches(scope, due.entries.map((e) => e.batch), locations).map((b) => b.id));
  const entries = due.entries.filter((e) => keep.has(e.batch.id));
  const byBatch = new Map(entries.map((e) => [e.batch.id, e]));
  const infos = entries.map((e) => e.info);
  return {
    entries,
    summary: expiringSummary(infos),
    nextAfter: nextAfter(infos).flatMap((i) => byBatch.get(i.batchId) ?? []),
  };
}
