// SPDX-License-Identifier: GPL-3.0-only
import { describe, expect, it } from 'vitest';
import { checkDigitFor, hasValidCheckDigit, isAcceptableScan, normaliseBarcode } from '../../../src/domain/barcode';
import { allChecksDone, buildCheckIds, latestCompletedOn, nextReviewDate, reviewProgress } from '../../../src/domain/kitReview';
import { UNKNOWN_PRODUCT_DEFAULTS, missingDetails, missingPiece, needsDetailsFlag, unitKcal } from '../../../src/domain/product';
import type { KitReview } from '../../../src/domain/types';
import { sampleBatches, sampleCategories, sampleLocations, sampleProducts } from '../../fixtures/sample-household';

const product = (id: string) => sampleProducts.find((p) => p.id === id)!;
const category = (id: string) => sampleCategories.find((c) => c.id === id)!;
const catOf = (id: string) => category(product(id).categoryId);

describe('§8.2 unitKcal', () => {
  it('kcalPerUnit wins over kcalPer100', () => {
    expect(unitKcal({ kcalPerUnit: 230, kcalPer100: 999, kcalBasis: 'g', massG: 120, volumeMl: null })).toBe(230);
  });
  it('round(kcalPer100 × massG / 100) for basis g', () => {
    expect(unitKcal({ kcalPerUnit: null, kcalPer100: 192, kcalBasis: 'g', massG: 120, volumeMl: null })).toBe(230);
  });
  it('round(kcalPer100 × volumeMl / 100) for basis ml', () => {
    expect(unitKcal({ kcalPerUnit: null, kcalPer100: 47, kcalBasis: 'ml', massG: null, volumeMl: 1000 })).toBe(470);
  });
  it('null when the needed size is missing or nothing is set', () => {
    expect(unitKcal({ kcalPerUnit: null, kcalPer100: 192, kcalBasis: 'g', massG: null, volumeMl: 1000 })).toBeNull();
    expect(unitKcal({ kcalPerUnit: null, kcalPer100: 47, kcalBasis: 'ml', massG: 500, volumeMl: null })).toBeNull();
    expect(unitKcal({ kcalPerUnit: null, kcalPer100: null, kcalBasis: null, massG: 500, volumeMl: 500 })).toBeNull();
  });
  it('kcalPerUnit 0 is a value, not missing', () => {
    expect(unitKcal({ kcalPerUnit: 0, kcalPer100: null, kcalBasis: null, massG: null, volumeMl: null })).toBe(0);
  });
});

describe('§8.10 missingDetails', () => {
  it('Barras de cereais (Food, no kcal) → ["kcal"], needsDetails 1', () => {
    expect(missingDetails(product('p_barras'), catOf('p_barras'))).toEqual(['kcal']);
    expect(needsDetailsFlag(product('p_barras'), catOf('p_barras'))).toBe(1);
  });
  it('Mel 500 g → ["kcal"]', () => {
    expect(missingDetails(product('p_mel'), catOf('p_mel'))).toEqual(['kcal']);
  });
  it('water without a volume → ["volume"]; with volume → []', () => {
    const water = { ...product('p_agua15'), volumeMl: null };
    expect(missingDetails(water, catOf('p_agua15'))).toEqual(['volume']);
    expect(missingDetails(product('p_agua15'), catOf('p_agua15'))).toEqual([]);
  });
  it('pet food without a mass → ["mass"]', () => {
    expect(missingDetails({ ...product('p_racao'), massG: null }, catOf('p_racao'))).toEqual(['mass']);
    expect(missingDetails(product('p_racao'), catOf('p_racao'))).toEqual([]);
  });
  it('other roles are never missing anything', () => {
    expect(missingDetails(product('p_kit'), catOf('p_kit'))).toEqual([]);
    expect(needsDetailsFlag(product('p_kit'), catOf('p_kit'))).toBe(0);
  });
  it('every fixture product has needsDetails equal to the rule', () => {
    for (const p of sampleProducts) expect(p.needsDetails).toBe(needsDetailsFlag(p, category(p.categoryId)));
  });
  it('§8.9 unknown-product defaults', () => {
    expect(UNKNOWN_PRODUCT_DEFAULTS).toMatchObject({ unit: 'unit', source: 'manual', volumeMl: null, massG: null, kcalPerUnit: null, kcalPer100: null });
  });
});

describe('§8.10 missingPiece: what "Not counted" asks for', () => {
  const food = { role: 'food' } as const;
  const tostas = { kcalPerUnit: null, kcalPer100: 389, kcalBasis: 'g' as const, massG: null, volumeMl: null };
  it('kcal per 100 g and no weight: the weight is missing, not the kcal', () => {
    expect(missingPiece(tostas, food)).toBe('mass');
    expect(missingPiece({ ...tostas, massG: 250 }, food)).toBeNull();
    expect(missingPiece({ ...tostas, kcalPerUnit: 973 }, food)).toBeNull();
  });
  it('kcal per 100 ml and no volume: the volume', () => {
    expect(missingPiece({ ...tostas, kcalBasis: 'ml' }, food)).toBe('volume');
  });
  it('no kcal at all: the kcal; other roles as missingDetails', () => {
    expect(missingPiece(product('p_mel'), catOf('p_mel'))).toBe('kcal');
    expect(missingPiece({ ...product('p_agua15'), volumeMl: null }, catOf('p_agua15'))).toBe('volume');
    expect(missingPiece({ ...product('p_racao'), massG: null }, catOf('p_racao'))).toBe('mass');
    expect(missingPiece(product('p_kit'), catOf('p_kit'))).toBeNull();
  });
});

const review = (over: Partial<KitReview>): KitReview => ({
  id: 'r',
  createdAt: '2026-09-14T00:00:00.000Z',
  updatedAt: '2026-09-14T00:00:00.000Z',
  deletedAt: null,
  startedOn: '2026-09-14',
  completedOn: null,
  checkIds: ['dates', 'essentials'],
  done: {},
  note: null,
  ...over,
});

describe('§4.11 kit review', () => {
  it('with the 4 seeded locations and a water container there are 8 checks', () => {
    const ids = buildCheckIds(sampleLocations, true);
    expect(ids).toEqual(['loc:loc_pantry', 'loc:loc_garage', 'loc:loc_go_bag', 'loc:loc_bathroom', 'dates', 'waterRefill', 'lightPower', 'essentials']);
    expect(ids).toHaveLength(8);
    expect(sampleBatches.some((b) => b.filledOn !== null)).toBe(true);
  });
  it('waterRefill is omitted without a water container batch; tombstoned locations are skipped; sortOrder rules', () => {
    const locs = [
      { id: 'b', sortOrder: 1, deletedAt: null },
      { id: 'a', sortOrder: 1, deletedAt: null },
      { id: 'z', sortOrder: 0, deletedAt: null },
      { id: 'gone', sortOrder: 0, deletedAt: 'x' },
    ];
    expect(buildCheckIds(locs, false)).toEqual(['loc:z', 'loc:a', 'loc:b', 'dates', 'lightPower', 'essentials']);
  });
  it('"3 of 8 checks done"', () => {
    const checkIds = buildCheckIds(sampleLocations, true);
    const done = { [checkIds[0]!]: 'x', [checkIds[1]!]: 'x', dates: 'x', 'loc:ghost': 'x' };
    expect(reviewProgress({ checkIds, done })).toEqual({ done: 3, total: 8 });
    expect(allChecksDone({ checkIds, done })).toBe(false);
    expect(allChecksDone({ checkIds: ['dates'], done: { dates: 'x' } })).toBe(true);
  });
  it('last done 14 Sep 2026 → next review 14 Mar 2027', () => {
    expect(nextReviewDate([review({ completedOn: '2026-09-14' })], '2026-01-01', 6)).toBe('2027-03-14');
  });
  it('a review marked done on 24 Nov 2026 → 24 May 2027', () => {
    expect(nextReviewDate([review({ completedOn: '2026-11-24' })], null, 6)).toBe('2027-05-24');
  });
  it('uses the latest completed live review; falls back to onboarding; null with no anchor', () => {
    const rs = [review({ completedOn: '2026-03-01' }), review({ completedOn: '2026-09-14' }), review({ completedOn: '2026-12-01', deletedAt: 'x' }), review({ completedOn: null })];
    expect(latestCompletedOn(rs)).toBe('2026-09-14');
    expect(nextReviewDate([review({})], '2026-10-31', 4)).toBe('2027-02-28');
    expect(nextReviewDate([], null, 6)).toBeNull();
    expect(latestCompletedOn([])).toBeNull();
  });
});

describe('barcode', () => {
  it('normalises: trims, strips spaces and hyphens, keeps digits exactly', () => {
    expect(normaliseBarcode(' 5601 0453-00150 ')).toBe('5601045300150');
    expect(normaliseBarcode('036000291452')).toBe('036000291452');
  });
  it('rejects non-digits and lengths outside 8–14', () => {
    for (const bad of ['', '1234567', '123456789012345', '56010A5300150', 'abcdefgh']) expect(normaliseBarcode(bad)).toBeNull();
    expect(normaliseBarcode('12345678')).toBe('12345678');
    expect(normaliseBarcode('12345678901234')).toBe('12345678901234');
  });
  it('check digit: EAN-13, UPC-A, EAN-8, GTIN-14', () => {
    expect(hasValidCheckDigit('4006381333931')).toBe(true);
    expect(hasValidCheckDigit('036000291452')).toBe(true);
    expect(hasValidCheckDigit('96385074')).toBe(true);
    expect(hasValidCheckDigit('04006381333931')).toBe(true);
    expect(hasValidCheckDigit('4006381333932')).toBe(false);
    expect(checkDigitFor('400638133393')).toBe(1);
  });
  it('lengths without a GS1 format (9–11) and non-digits have no valid check digit', () => {
    expect(hasValidCheckDigit('123456789')).toBe(false);
    expect(hasValidCheckDigit('4006381333x31')).toBe(false);
  });
  it('accepts a scan only when well-formed with a valid check digit', () => {
    expect(isAcceptableScan('4006381333931')).toBe(true);
    expect(isAcceptableScan('4006381333932')).toBe(false);
    expect(isAcceptableScan('hello')).toBe(false);
  });
});
