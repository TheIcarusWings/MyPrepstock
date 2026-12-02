// SPDX-License-Identifier: GPL-3.0-only
// The shopping list's test input (docs/design/shopping-list.md SL 16): Appendix A on 24 Nov 2026 with
// the Portugal preset, optionally with the Go-bag flagged as a bag (go-bag fixture style).
import { shoppingLines, type ShoppingInput, type ShoppingResult } from '../../../src/domain/shopping';
import type { ListScope } from '../../../src/domain/bag';
import type { Batch, Location, Product, ShoppingItem } from '../../../src/domain/types';
import { getPreset } from '../../../src/presets';
import {
  SAMPLE_TODAY,
  sampleBatches,
  sampleCategories,
  sampleHousehold,
  sampleLocations,
  samplePets,
  sampleProducts,
  sampleSettings,
} from '../../fixtures/sample-household';

export const TODAY = SAMPLE_TODAY;

export interface Over {
  products?: Product[];
  batches?: Batch[];
  locations?: Location[];
  items?: ShoppingItem[];
  addEvents?: ShoppingInput['addEvents'];
  scope?: ListScope;
  preset?: 'pt' | 'custom';
  today?: string;
  pets?: ShoppingInput['pets'];
}

/** Appendix A with the Go-bag as a bag that counts toward home. */
export const bagLocations = (): Location[] =>
  structuredClone(sampleLocations).map((l) => (l.id === 'loc_go_bag' ? { ...l, isBag: true } : l));

export function input(over: Over = {}): ShoppingInput {
  const preset = getPreset(over.preset ?? 'pt');
  return {
    household: sampleHousehold,
    pets: over.pets ?? samplePets,
    settings: { ...sampleSettings, countryPresetId: over.preset ?? 'pt' },
    categories: sampleCategories,
    locations: over.locations ?? structuredClone(sampleLocations),
    products: over.products ?? structuredClone(sampleProducts),
    batches: over.batches ?? structuredClone(sampleBatches),
    essentials: preset.essentials,
    kit: preset.kit,
    addEvents: over.addEvents ?? [],
    items: over.items ?? [],
    scope: over.scope ?? { kind: 'all' },
    today: over.today ?? TODAY,
  };
}

export const run = (over: Over = {}): ShoppingResult => shoppingLines(input(over));

export function item(id: string, over: Partial<ShoppingItem> = {}): ShoppingItem {
  return {
    id,
    createdAt: '2026-11-20T09:00:00.000Z',
    updatedAt: '2026-11-20T09:00:00.000Z',
    deletedAt: null,
    kind: 'auto',
    name: null,
    categoryId: null,
    productId: null,
    anyProduct: 0,
    quantity: null,
    replacesBatchId: null,
    checkedAt: null,
    leftOut: 0,
    ...over,
  };
}
