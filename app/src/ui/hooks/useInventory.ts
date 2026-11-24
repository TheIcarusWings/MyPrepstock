// SPDX-License-Identifier: GPL-3.0-only
// Live reads of the small tables (docs/architecture.md 11.2). Each returns `undefined` while the
// first read is in flight.
//   useInventory()   inventorySnapshot(): household, pets, settings, categories, locations,
//                    products, batches (live rows only)
//   useCounts()      counts(): products with stock, live batches, locations in use
//   useSettings(), useHousehold(), usePets(), useCategories(), useLocations()
// Writes go through useRepositories() / useOperations(); the live queries deliver the new state.
import {
  counts,
  inventorySnapshot,
  type InventoryCounts,
  type InventorySnapshot,
} from '../../data/queries';
import type { Category, Household, Location, Pet, Settings } from '../../domain/types';
import { useLive } from './useLive';
import { useServices } from './useServices';

export type { InventoryCounts, InventorySnapshot } from '../../data/queries';

const bySortOrder = <T extends { sortOrder: number; id: string }>(a: T, b: T) =>
  a.sortOrder - b.sortOrder || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

export function useInventory(): InventorySnapshot | undefined {
  return useLive(() => inventorySnapshot(), []);
}

/** "20 products · 25 batches · 4 locations" (Inventory header, PDF header). */
export function useCounts(): InventoryCounts | undefined {
  return useLive(() => counts(), []);
}

export function useSettings(): Settings | undefined {
  const { repositories } = useServices();
  return useLive(() => repositories.settings.get(), [repositories]);
}

export function useHousehold(): Household | undefined {
  const { repositories } = useServices();
  return useLive(() => repositories.household.get(), [repositories]);
}

/** Live pets in card order. */
export function usePets(): Pet[] | undefined {
  const { repositories } = useServices();
  return useLive(() => repositories.pets.listSorted(), [repositories]);
}

/** Live categories in display order. */
export function useCategories(): Category[] | undefined {
  const { repositories } = useServices();
  return useLive(
    async () => (await repositories.categories.list()).sort(bySortOrder),
    [repositories],
  );
}

/** Live locations in display order. */
export function useLocations(): Location[] | undefined {
  const { repositories } = useServices();
  return useLive(() => repositories.locations.listSorted(), [repositories]);
}
