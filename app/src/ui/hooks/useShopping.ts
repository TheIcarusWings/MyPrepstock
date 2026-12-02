// SPDX-License-Identifier: GPL-3.0-only
// The shopping list's read model (docs/design/shopping-list.md SL 5): the inventory snapshot, the
// stored list rows and the `add` events, combined with `today` by domain/shopping in render. Nothing
// worked out is stored. Also the device-local plan/shop mode (`meta['shopping']`).
//   useShoppingList(scope)   lines, notToBuy, starter, horizon for `scope`
//   useShoppingSummary()     the Dashboard row: counts in scope All, the mode, the basket
//   useShoppingMeta()        `{ mode, scope, startedAt, queueTotal }`
import { useMemo } from 'react';
import { shoppingData } from '../../data/queries';
import { shoppingMeta } from '../../data/operations';
import { bagOfRequestId, basketCount, shoppingLines, toBuyCount, type ShoppingResult } from '../../domain/shopping';
import type { ListScope } from '../../domain/bag';
import type { ShoppingMeta } from '../../domain/types';
import { getPreset } from '../../presets';
import { useInventory } from './useInventory';
import { useLive } from './useLive';
import { useToday } from './useToday';

const ALL: ListScope = { kind: 'all' };

export function useShoppingData() {
  return useLive(() => shoppingData(), []);
}

export function useShoppingMeta(): ShoppingMeta | undefined {
  return useLive(() => shoppingMeta(), []);
}

export function useShoppingList(scope: ListScope = ALL): ShoppingResult | undefined {
  const inventory = useInventory();
  const data = useShoppingData();
  const today = useToday();
  const key = scope.kind === 'bag' ? `bag:${scope.bagId}` : scope.kind;
  return useMemo(() => {
    if (!inventory || !data) return undefined;
    const preset = getPreset(inventory.settings.countryPresetId);
    return shoppingLines({
      ...inventory,
      essentials: preset.essentials,
      kit: preset.kit,
      addEvents: data.addEvents,
      items: data.items,
      scope,
      today,
    });
    // `key` stands for `scope`, which callers may build anew on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inventory, data, today, key]);
}

export interface ShoppingSummary {
  toBuy: number;
  basket: number;
  total: number;
  gaps: number;
  replace: number;
  essentials: number;
  yours: number;
  mode: ShoppingMeta['mode'];
  /** Ids of the lines in scope All (the Expiring "On your list" markers, the picker note). */
  productIds: ReadonlySet<string>;
  essentialIds: ReadonlySet<string>;
  /** Bags whose water and food were asked for (SL 17 question 3). */
  requestedBags: ReadonlySet<string>;
}

/** Dashboard row (SL 4 entry 1): counted with scope All. */
export function useShoppingSummary(): ShoppingSummary | undefined {
  const list = useShoppingList(ALL);
  const meta = useShoppingMeta();
  const data = useShoppingData();
  return useMemo(() => {
    if (!list || !meta || !data) return undefined;
    const open = list.lines.filter((l) => !l.checked && !l.leftOut);
    return {
      toBuy: toBuyCount(list.lines),
      basket: basketCount(list.lines),
      total: list.lines.filter((l) => !l.leftOut).length,
      gaps: open.filter((l) => l.kind === 'gap').length,
      replace: open.filter((l) => l.kind === 'replace').length,
      essentials: open.filter((l) => l.kind === 'essential').length,
      yours: open.filter((l) => l.kind === 'manual' || l.kind === 'product').length,
      mode: meta.mode,
      productIds: new Set(list.lines.filter((l) => !l.leftOut && l.productId).map((l) => l.productId as string)),
      essentialIds: new Set(list.lines.filter((l) => !l.leftOut && l.essential).map((l) => l.essential?.id as string)),
      requestedBags: new Set(data.items.flatMap((r) => (bagOfRequestId(r.id) ? [bagOfRequestId(r.id) as string] : []))),
    };
  }, [list, meta, data]);
}
