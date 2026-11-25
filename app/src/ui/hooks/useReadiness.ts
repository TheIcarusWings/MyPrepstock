// SPDX-License-Identifier: GPL-3.0-only
// Derived read models (docs/architecture.md 11.1 rule 3, 11.2): live rows from useInventory() and
// today from useToday(), combined with the domain functions in render (useMemo). Never stored.
//   useReadiness()   computeReadiness (§8.1–8.3): water, food, pet food, coverDays, limiting,
//                    notCounted
//   useEssentials()  essentialsStatus (§8.11) for the selected country preset, with met / total
//   useDueList()     dueInfo for every live batch (§8.4), most urgent first, with the summary
//                    (to act on, tab badge, per bucket) and "Next after that"
//   useGapList()     gapList (§8.12)
import { useMemo } from 'react';
import { computeReadiness, gapList, type GapRow } from '../../domain/readiness';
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
  Location,
  Product,
  Readiness,
} from '../../domain/types';
import { getPreset } from '../../presets';
import { useInventory } from './useInventory';
import { useToday } from './useToday';

export function useReadiness(): Readiness | undefined {
  const inventory = useInventory();
  const today = useToday();
  return useMemo(
    () => (inventory ? computeReadiness({ ...inventory, today }) : undefined),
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
      inventory.batches,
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
      batches: inventory.batches,
      today,
    });
  }, [inventory, readiness, essentials, today]);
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
