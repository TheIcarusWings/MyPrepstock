// SPDX-License-Identifier: GPL-3.0-only
import { describe, expect, it } from 'vitest';
import { computeReadiness } from '../../../domain/readiness';
import type { Pet } from '../../../domain/types';
import {
  SAMPLE_TODAY,
  sampleBatches,
  sampleCategories,
  sampleHousehold,
  samplePets,
  sampleProducts,
  sampleSettings,
} from '../../../../tests/fixtures/sample-household';
import {
  dayCells,
  foodTerms,
  limitingView,
  notCountedGroups,
  notCountedKind,
  petCounts,
  waterTerms,
} from './model';

const sample = computeReadiness({
  household: sampleHousehold,
  pets: samplePets,
  settings: sampleSettings,
  categories: sampleCategories,
  products: sampleProducts,
  batches: sampleBatches,
  today: SAMPLE_TODAY,
});

describe('limitingView', () => {
  it('water first: also names what food would last, in whole days', () => {
    expect(limitingView(sample)).toEqual({
      first: [{ kind: 'water' }],
      alsoLasts: { resource: 'food', days: 6 },
    });
  });

  it('food first: also names water', () => {
    const r = { ...sample, limiting: ['food' as const], water: { ...sample.water, days: 9.9 } };
    expect(limitingView(r)?.alsoLasts).toEqual({ resource: 'water', days: 9 });
  });

  it('pet food first, or a tie: nothing after the first sentence', () => {
    expect(limitingView({ ...sample, limiting: [{ petFood: 'dog' }] })?.alsoLasts).toBeNull();
    expect(limitingView({ ...sample, limiting: ['water', 'food'] })?.alsoLasts).toBeNull();
  });

  it('nothing to say without a cover', () => {
    expect(limitingView({ ...sample, coverDays: null, limiting: [] })).toBeNull();
  });
});

describe('arithmetic terms', () => {
  it('water: people, then one term per pet group; zero terms are dropped', () => {
    expect(waterTerms(sampleHousehold, samplePets, sampleSettings)).toEqual([
      { kind: 'people', count: 3, amount: 3000 },
      { kind: 'pet', petType: 'dog', count: 1, amount: 1000 },
    ]);
    expect(waterTerms({ adults: 1, children: 0 }, [], sampleSettings)).toEqual([
      { kind: 'people', count: 1, amount: 3000 },
    ]);
  });

  it('water: two pets of one type with the same need share a term, tombstoned pets are ignored', () => {
    const dog: Pet = samplePets[0]!;
    const pets: Pet[] = [dog, { ...dog, id: 'd2' }, { ...dog, id: 'd3', deletedAt: '2026-11-01T00:00:00.000Z' }];
    expect(waterTerms(sampleHousehold, pets, sampleSettings)[1]).toEqual({
      kind: 'pet',
      petType: 'dog',
      count: 2,
      amount: 1000,
    });
  });

  it('food: adults and children, never pets', () => {
    expect(foodTerms(sampleHousehold, sampleSettings)).toEqual([
      { kind: 'adults', count: 2, amount: 2000 },
      { kind: 'children', count: 1, amount: 1400 },
    ]);
    expect(foodTerms({ adults: 2, children: 0 }, sampleSettings)).toHaveLength(1);
  });

  it('petCounts keeps first-appearance order', () => {
    const dog = samplePets[0]!;
    expect(petCounts([dog, { ...dog, id: 'c', type: 'cat' }, { ...dog, id: 'd' }])).toEqual([
      { type: 'dog', count: 2 },
      { type: 'cat', count: 1 },
    ]);
  });
});

describe('dayCells', () => {
  it('one cell per day up to 14, filled with min(target, whole days)', () => {
    expect(dayCells(5.2, 7)).toEqual({ total: 7, filled: 5 });
    expect(dayCells(9.9, 7)).toEqual({ total: 7, filled: 7 });
    expect(dayCells(null, 7)).toEqual({ total: 7, filled: 0 });
  });

  it('a longer target is drawn in proportion on 14 cells', () => {
    expect(dayCells(15, 30)).toEqual({ total: 14, filled: 7 });
  });
});

describe('not counted', () => {
  it('names the role when all items share it', () => {
    expect(notCountedKind([{ role: 'food' }, { role: 'food' }])).toBe('food');
    expect(notCountedKind([{ role: 'water' }])).toBe('water');
    expect(notCountedKind([{ role: 'food' }, { role: 'water' }])).toBe('other');
  });

  it('groups by reason in order of first appearance', () => {
    expect(
      notCountedGroups([
        { productId: 'a', reason: 'noKcal' },
        { productId: 'b', reason: 'expired' },
        { productId: 'c', reason: 'noKcal' },
      ]),
    ).toEqual([
      { reason: 'noKcal', productIds: ['a', 'c'] },
      { reason: 'expired', productIds: ['b'] },
    ]);
  });
});
