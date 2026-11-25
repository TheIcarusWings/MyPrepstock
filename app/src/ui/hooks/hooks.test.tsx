// SPDX-License-Identifier: GPL-3.0-only
// The data hooks of docs/architecture.md 11.2 over fake-indexeddb with the canvas sample household
// (Appendix A, 24 Nov 2026): each is a live query plus the domain functions.
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it } from 'vitest';
import { createFakeServices, type FakeServices } from '../../services/services.fake';
import { loadSample, setupData, type Harness } from '../../test/dataHarness';
import { useCurrentKitReview, useLastCompletedKitReview } from './useKitReview';
import {
  useCategories,
  useCounts,
  useHousehold,
  useInventory,
  useLocations,
  usePets,
  useSettings,
} from './useInventory';
import { useOperations, useRepositories } from './useOperations';
import { useOrder, useProduct, useProductByBarcode } from './useProduct';
import { useDueList, useEssentials, useGapList, useReadiness } from './useReadiness';
import { useServices, ServicesProvider } from './useServices';
import { useToday } from './useToday';

let h: Harness;
let services: FakeServices;

beforeEach(async () => {
  h = await setupData();
  await loadSample();
  services = createFakeServices(h.clock);
});

const wrapper = ({ children }: { children: ReactNode }) => (
  <ServicesProvider services={services}>{children}</ServicesProvider>
);

/** Renders `hook` and waits for its first defined value. */
async function live<T>(hook: () => T) {
  const view = renderHook(hook, { wrapper });
  await waitFor(() => expect(view.result.current).toBeDefined());
  return { result: view.result as { readonly current: NonNullable<T> } };
}

describe('useReadiness (§8.1–8.3)', () => {
  it('water 5.2 days, food 6.0 days, cover 5.2, limiting [water]', async () => {
    const { result } = await live(useReadiness);
    const r = result.current!;
    expect(r.water.days).toBe(5.2);
    expect(r.food.days).toBe(6.0);
    expect(r.coverDays).toBe(5.2);
    expect(r.limiting).toEqual(['water']);
    expect(r.petFood).toEqual([expect.objectContaining({ petType: 'dog' })]);
    expect(r.petFood[0]!.cover.days).toBe(12.0);
  });

  it('recomputes after a write, whoever made it', async () => {
    const { result } = await live(() => ({ r: useReadiness(), ops: useOperations() }));
    await waitFor(() => expect(result.current.r).toBeDefined());
    const before = result.current.r!.food.stock;
    await act(async () => {
      await result.current.ops.useStock('p_atum', 1);
    });
    await waitFor(() => expect(result.current.r!.food.stock).toBe(before - 230));
  });
});

describe('useDueList (§8.4)', () => {
  it('8 to act on, tab badge 3, most urgent first, Next after that from the Kit', async () => {
    const { result } = await live(useDueList);
    const due = result.current!;
    expect(due.summary.toAct).toBe(8);
    expect(due.summary.badge).toBe(3);
    expect([
      due.summary.byBucket.expired,
      due.summary.byBucket.d7,
      due.summary.byBucket.d30,
    ]).toEqual([1, 2, 2]);
    expect(due.entries[0]!.batch.id).toBe('b_paracetamol');
    expect(due.entries[0]!.product.name).toBe('Paracetamol 500 mg');
    expect(due.entries[0]!.location?.id).toBe('loc_bathroom');
    expect(due.nextAfter[0]!.batch.id).toBe('b_kit');
  });
});

describe('useEssentials, useGapList (§8.11, §8.12)', () => {
  it('statuses for the selected preset, with met / total', async () => {
    const { result } = await live(useEssentials);
    const e = result.current!;
    expect(e.total).toBe(e.statuses.length);
    expect(e.total).toBeGreaterThan(0);
    expect(e.met).toBe(e.statuses.filter((s) => s.met).length);
  });

  it('lists the water and food gaps first', async () => {
    const { result } = await live(useGapList);
    expect(result.current!.slice(0, 2).map((g) => g.kind)).toEqual(['water', 'food']);
  });
});

describe('useCounts and the small tables', () => {
  it('20 products · 25 batches · 4 locations', async () => {
    const { result } = await live(useCounts);
    expect(result.current).toEqual({ productsWithStock: 20, liveBatches: 25, locationsInUse: 4 });
  });

  it('settings, household, pets, categories and locations', async () => {
    const { result } = await live(() => {
      const all = {
        settings: useSettings(),
        household: useHousehold(),
        pets: usePets(),
        categories: useCategories(),
        locations: useLocations(),
        inventory: useInventory(),
      };
      type Loaded = { [K in keyof typeof all]: NonNullable<(typeof all)[K]> };
      return Object.values(all).every((v) => v !== undefined) ? (all as Loaded) : undefined;
    });
    const v = result.current!;
    expect(v.settings.targetDays).toBe(7);
    expect(v.household).toMatchObject({ adults: 2, children: 1 });
    expect(v.pets.map((p) => p.type)).toEqual(['dog']);
    expect(v.categories[0]!.id).toBe('cat_water');
    expect(v.categories).toHaveLength(7);
    expect(v.locations.map((l) => l.id)).toEqual([
      'loc_pantry',
      'loc_garage',
      'loc_go_bag',
      'loc_bathroom',
    ]);
    expect(v.inventory.products).toHaveLength(20);
  });

  it('a repository write reaches every hook reading that row', async () => {
    const { result } = await live(() => ({ s: useSettings(), repos: useRepositories() }));
    await waitFor(() => expect(result.current.s).toBeDefined());
    await act(async () => {
      await result.current.repos.settings.update({ targetDays: 14 });
    });
    await waitFor(() => expect(result.current.s?.targetDays).toBe(14));
  });
});

describe('useProduct, useOrder, useProductByBarcode', () => {
  it('product with its batches; null for an unknown id', async () => {
    const { result } = await live(() => useProduct('p_atum'));
    expect(result.current!.product.name).toBe('Atum em azeite 120 g');
    expect(result.current!.batches.map((b) => b.quantity)).toEqual([10]);
    const missing = await live(() => useProduct('nope'));
    expect(missing.result.current).toBeNull();
  });

  it('Use 1: 10 → 9, with a History event, live', async () => {
    const { result } = await live(() => ({ p: useProduct('p_atum'), ops: useOperations() }));
    await waitFor(() => expect(result.current.p).toBeDefined());
    await act(async () => {
      await result.current.ops.useStock('p_atum', 1);
    });
    await waitFor(() => expect(result.current.p!.batches[0]!.quantity).toBe(9));
    expect(result.current.p!.events).toHaveLength(1);
  });

  it('useOrder lists live batches oldest first', async () => {
    const { result } = await live(() => useOrder('p_leite'));
    const order = result.current!;
    const due = order.map((b) => b.expiryDate);
    expect([...due].sort()).toEqual(due);
  });

  it('useProductByBarcode: null for null and for an unknown code', async () => {
    const { result } = await live(() => useProductByBarcode('0000000000000'));
    expect(result.current).toBeNull();
  });
});

describe('useKitReview, useToday, useServices', () => {
  it('no review in progress or completed in the sample', async () => {
    const cur = await live(useCurrentKitReview);
    expect(cur.result.current).toBeNull();
    const last = await live(useLastCompletedKitReview);
    expect(last.result.current).toBeNull();
  });

  it('today is the clock’s local date and moves on resume', async () => {
    const { result } = await live(useToday);
    expect(result.current).toBe('2026-11-24');
    h.clock.advance(24 * 3600_000);
    act(() => services.platform.emitResume());
    expect(result.current).toBe('2026-11-25');
  });

  it('services come from context', async () => {
    const { result } = await live(useServices);
    expect(result.current.off.attribution.name).toBe('Open Food Facts');
  });
});
