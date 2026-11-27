// SPDX-License-Identifier: GPL-3.0-only
// Response mapping against the recorded staging fixtures (docs/architecture.md 10.2 rule 2).
import { describe, expect, it } from 'vitest';
import tuna from '../../../tests/fixtures/off/found-tuna-pt.json';
import water from '../../../tests/fixtures/off/found-water-pt.json';
import nutella from '../../../tests/fixtures/off/found-sparse-nutella.json';
import notFound from '../../../tests/fixtures/off/not-found.json';
import multipack from '../../../tests/fixtures/off/found-water-multipack.json';
import { checkLabel, draftFromCache } from '../../domain/labelCheck';
import { categoryHintFrom, mapResponse, parseKcalPer100, parseQuantity } from './mapProduct';

const NOW = '2026-11-24T09:00:00.000Z';

describe('mapResponse with recorded fixtures', () => {
  it('Portuguese tuna: name, brand, 120 g, 197 kcal per 100 g, food', () => {
    expect(mapResponse('5601029004014', 200, tuna, NOW)).toEqual({
      status: 'found',
      entry: {
        barcode: '5601029004014',
        status: 'found',
        fetchedAt: NOW,
        name: 'atum em posta em óleo vegetal',
        brand: 'Bom Petisco',
        quantityText: '120 g (78 g)',
        volumeMl: null,
        massG: 120,
        kcalPer100: 197,
        kcalBasis: 'g',
        categoryHint: 'cat_food',
        lang: 'pt',
        kjPer100: 828,
        offTags: tuna.product.categories_tags,
        drainedMassG: null,
      },
    });
  });

  it('water: 5 l -> 5000 ml, cat_water, no kcal', () => {
    const r = mapResponse('5604172000353', 200, water, NOW);
    expect(r.status).toBe('found');
    if (r.status !== 'found') return;
    expect(r.entry).toMatchObject({
      name: 'Água Mineral Natural',
      brand: 'Monchique',
      quantityText: '5 l',
      volumeMl: 5000,
      massG: null,
      kcalPer100: null,
      kcalBasis: null,
      categoryHint: 'cat_water',
    });
  });

  it('sparse record: empty quantity text becomes null', () => {
    const r = mapResponse('3017620422003', 200, nutella, NOW);
    expect(r.status === 'found' && r.entry).toMatchObject({
      name: 'Nutella',
      quantityText: null,
      volumeMl: null,
      massG: null,
      kcalPer100: null,
      lang: 'fr',
    });
  });

  it('404 with the v3 failure body is notFound; so is a 200 saying product_not_found', () => {
    expect(mapResponse('5601045000106', 404, notFound, NOW).status).toBe('notFound');
    expect(mapResponse('5601045000106', 200, notFound, NOW).status).toBe('notFound');
  });

  it('an empty name counts as not found', () => {
    const body = { ...tuna, product: { ...tuna.product, product_name: '  ' } };
    expect(mapResponse('5601029004014', 200, body, NOW).status).toBe('notFound');
  });

  it('429 and 503 are rate-limited; other statuses and bad bodies are errors', () => {
    expect(mapResponse('1', 429, null, NOW)).toEqual({ status: 'rateLimited' });
    expect(mapResponse('1', 503, null, NOW)).toEqual({ status: 'rateLimited' });
    expect(mapResponse('1', 500, null, NOW)).toEqual({ status: 'error', kind: 'http' });
    expect(mapResponse('1', 200, 'oops', NOW)).toEqual({ status: 'error', kind: 'parse' });
    expect(mapResponse('1', 200, { status: 'success' }, NOW)).toEqual({
      status: 'error',
      kind: 'parse',
    });
  });
});

describe('label check fields (docs/design/label-check.md §5.3)', () => {
  it('tuna: kJ per 100 g for R8 and the category tags for R13; no drained-weight field', () => {
    const r = mapResponse('5601029004014', 200, tuna, NOW);
    if (r.status !== 'found') throw new Error('expected found');
    expect(r.entry.kjPer100).toBe(828);
    expect(r.entry.offTags).toContain('en:canned-fishes');
    expect(r.entry.offTags?.length).toBeLessThanOrEqual(20);
    expect(r.entry.drainedMassG).toBeNull();
  });

  it('a product without energy or tags keeps them null', () => {
    const r = mapResponse('3017620422003', 200, nutella, NOW);
    if (r.status !== 'found') throw new Error('expected found');
    expect(r.entry.kjPer100).toBeNull();
    expect(mapResponse('5601045000106', 404, notFound, NOW)).toMatchObject({ entry: { kjPer100: null, offTags: null } });
  });

  it('the water pack "6 x 1,5 l": 9 L in the cache, and the check card raises R3', () => {
    const r = mapResponse('5601045399991', 200, multipack, NOW);
    if (r.status !== 'found') throw new Error('expected found');
    expect(r.entry).toMatchObject({ quantityText: '6 x 1,5 l', volumeMl: 9000, categoryHint: 'cat_water', kcalPer100: null });
    const draft = draftFromCache(r.entry);
    expect(checkLabel(draft, { role: 'water', ...draft.context }).map((f) => [f.id, f.params.n, f.params.each])).toEqual([
      ['multipack', 6, 1500],
    ]);
  });
});

describe('field rules', () => {
  it('quantity units', () => {
    expect(parseQuantity(1.5, 'l')).toEqual({ volumeMl: 1500, massG: null });
    expect(parseQuantity(33, 'cl')).toEqual({ volumeMl: 330, massG: null });
    expect(parseQuantity('250', 'ml')).toEqual({ volumeMl: 250, massG: null });
    expect(parseQuantity(1, 'kg')).toEqual({ volumeMl: null, massG: 1000 });
    expect(parseQuantity(4, 'pieces')).toEqual({ volumeMl: null, massG: null });
    expect(parseQuantity(null, 'g')).toEqual({ volumeMl: null, massG: null });
  });

  it('kcal: basis ml when a volume was parsed; estimates and prepared sets ignored; legacy accepted', () => {
    const set = (extra: object) => ({
      nutrition: {
        aggregated_set: {
          per: '100ml',
          preparation: 'as_sold',
          nutrients: { 'energy-kcal': { value: 42, unit: 'kcal', source: 'packaging' } },
          ...extra,
        },
      },
    });
    expect(parseKcalPer100(set({}))).toBe(42);
    expect(parseKcalPer100(set({ preparation: 'prepared' }))).toBeNull();
    expect(parseKcalPer100(set({ per: 'serving' }))).toBeNull();
    expect(
      parseKcalPer100(set({ nutrients: { 'energy-kcal': { value: 5, source: 'estimate' } } })),
    ).toBeNull();
    expect(parseKcalPer100({ nutriments: { 'energy-kcal_100g': 389 } })).toBe(389);
    const r = mapResponse(
      '5449000054227',
      200,
      {
        product: {
          product_name: 'Cola',
          product_quantity: 500,
          product_quantity_unit: 'ml',
          ...set({}),
        },
      },
      NOW,
    );
    expect(r.status === 'found' && r.entry.kcalBasis).toBe('ml');
  });

  it('category hints', () => {
    expect(categoryHintFrom(['en:beverages', 'en:waters'])).toBe('cat_water');
    expect(categoryHintFrom(['en:pet-foods', 'en:dog-foods'])).toBe('cat_pets');
    expect(categoryHintFrom(['en:cat-pet-foods'])).toBe('cat_pets');
    expect(categoryHintFrom(['en:snacks'])).toBe('cat_food');
    expect(categoryHintFrom([])).toBeNull();
    expect(categoryHintFrom(undefined)).toBeNull();
  });
});
