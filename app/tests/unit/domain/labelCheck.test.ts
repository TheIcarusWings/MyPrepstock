// SPDX-License-Identifier: GPL-3.0-only
// The plausibility rules R1–R13 of docs/design/label-check.md §3.4: one case per rule at, just
// inside and just outside each threshold, the evaluation order, one flag per field, kept flags, the
// worked examples of the spec, the MULTI and DRAINED matchers, the fixes, and the owner's real
// products (5601312109990, 5601312178866, a water pack "6 x 1,5 l").
import { describe, expect, it } from 'vitest';
import {
  allMatches,
  applyFix,
  cacheValues,
  checkLabel,
  correctionFromProduct,
  densityClassOf,
  draftFromCache,
  draftFromProduct,
  editNumbers,
  emptyDraft,
  massesIn,
  matchesDrained,
  matchMulti,
  migratedSources,
  needsCheck,
  parseEnergyInput,
  parseSizeInput,
  productPatchFromDraft,
  withValues,
  type CheckCtx,
  type CheckInput,
  type LabelFlag,
} from '../../../src/domain/labelCheck';
import type { CategoryRole, LabelDraft, LabelFlagId, ScanCacheEntry } from '../../../src/domain/types';
import { makeProduct } from '../../fixtures/sample-household';

const none = { volumeMl: null, massG: null, kcalPer100: null, kcalBasis: null, kcalPerUnit: null } as const;
const v = (over: Partial<CheckInput>): CheckInput => ({ ...none, ...over });
const ids = (input: CheckInput, ctx: CheckCtx, dismissed: LabelFlagId[] = []) => checkLabel(input, ctx, dismissed).map((f) => f.id);
const all = (input: CheckInput, ctx: CheckCtx) => allMatches(input, ctx).map((f) => f.id);
const food: CheckCtx = { role: 'food' };
const water: CheckCtx = { role: 'water' };
const pet: CheckCtx = { role: 'petFood' };
const flagOf = (input: CheckInput, ctx: CheckCtx, id: LabelFlagId): LabelFlag => {
  const f = allMatches(input, ctx).find((x) => x.id === id);
  if (!f) throw new Error(`no ${id}`);
  return f;
};
const draft = (over: Partial<LabelDraft> = {}): LabelDraft => ({ ...emptyDraft(), ...over });

/* ------------------------------------------------------------------ the owner's real cases */

describe('the owner’s products (fixtures)', () => {
  it('5601312109990, not on Open Food Facts: 490 g and 59 kcal per 100 g raises no flag (§3.4 last row)', () => {
    expect(ids(v({ massG: 490, kcalPer100: 59, kcalBasis: 'g' }), food)).toEqual([]);
  });

  it('5601312178866 "Tostas de trigo", Continente: Open Food Facts has no size and no nutrition', () => {
    const cache: ScanCacheEntry = {
      barcode: '5601312178866',
      status: 'found',
      fetchedAt: '2026-11-26T10:00:00.000Z',
      name: 'Tostas de trigo',
      brand: 'Continente',
      quantityText: null,
      volumeMl: null,
      massG: null,
      kcalPer100: null,
      kcalBasis: null,
      categoryHint: 'cat_food',
      lang: 'pt',
    };
    const d = draftFromCache(cache);
    expect(d).toMatchObject({ massG: null, kcalPer100: null, sizeSource: null, energySource: null, checked: false });
    expect(ids(d, food)).toEqual(['missingSize']);
    // Once the size is typed, the energy is what is missing.
    expect(ids(withValues(d, { massG: 250 }), food)).toEqual(['missingEnergy']);
  });

  it('a water pack listed as "6 x 1,5 l" with 9 L: R3, "single ones" gives 1.5 L and a pack of 6', () => {
    const d = draft({ volumeMl: 9000, sizeSource: 'off', context: { quantityText: '6 x 1,5 l', offTags: null, kjPer100: null, drainedMassG: null } });
    const [flag] = checkLabel(d, { role: 'water', ...d.context });
    expect(flag).toMatchObject({ id: 'multipack', field: 'size', params: { n: 6, each: 1500, total: 9000, unit: 'ml' } });
    expect(flag?.fixes.map((f) => [f.id, f.primary])).toEqual([
      ['singles', true],
      ['wholePacks', false],
    ]);
    const fixed = applyFix(d, flag as LabelFlag, 'singles').draft;
    expect(fixed).toMatchObject({ volumeMl: 1500, packCount: 6, sizeSource: 'user', checked: true });
    expect(checkLabel(fixed, { role: 'water', ...fixed.context })).toEqual([]);
  });
});

/* ------------------------------------------------------------------ R1 … R13 */

describe('R1 missingSize', () => {
  it('water without a volume or a mass; pet food without a mass; food without a size and kcal each', () => {
    expect(ids(v({}), water)).toEqual(['missingSize']);
    expect(ids(v({ volumeMl: 1500 }), water)).toEqual([]);
    expect(ids(v({}), pet)).toEqual(['missingSize']);
    expect(ids(v({ volumeMl: 1000 }), pet)).toEqual(['missingSize']); // pet food is weighed
    expect(ids(v({ massG: 2000 }), pet)).toEqual([]);
    expect(all(v({ kcalPer100: 300, kcalBasis: 'g' }), food)).toContain('missingSize');
    // A food with energy for the whole pack needs no size.
    expect(all(v({ kcalPerUnit: 400 }), food)).not.toContain('missingSize');
  });
  it('is not raised for other roles', () => {
    expect(ids(v({}), { role: 'other' })).toEqual([]);
  });
});

describe('R2 unitMismatch', () => {
  it('water with a mass and no volume: "Use 1.5 L" moves it to the volume (worked example)', () => {
    const d = draft({ massG: 1500, sizeSource: 'off' });
    const flag = flagOf(d, water, 'unitMismatch');
    expect(flag.params).toMatchObject({ size: 1500 });
    expect(applyFix(d, flag, 'useVolume').draft).toMatchObject({ volumeMl: 1500, massG: null, sizeSource: 'user' });
  });
  it('not with a volume, not for food', () => {
    expect(all(v({ massG: 1500, volumeMl: 1500 }), water)).not.toContain('unitMismatch');
    expect(all(v({ massG: 1500 }), food)).not.toContain('unitMismatch');
  });
});

describe('R3 multipack', () => {
  const ctx = (quantityText: string, role: CategoryRole = 'food'): CheckCtx => ({ role, quantityText });
  it('n × each within 2 %: inside, at the edge, outside', () => {
    expect(all(v({ massG: 500 }), ctx('4 x 125 g'))).toContain('multipack');
    expect(all(v({ massG: 510 }), ctx('4 x 125 g'))).toContain('multipack'); // 2 % of 500 = 10
    expect(all(v({ massG: 511 }), ctx('4 x 125 g'))).not.toContain('multipack');
    expect(all(v({ massG: 125 }), ctx('4 x 125 g'))).not.toContain('multipack'); // already single
  });
  it('n must be 2 or more, and the units must agree', () => {
    expect(all(v({ massG: 125 }), ctx('1 x 125 g'))).not.toContain('multipack');
    expect(all(v({ volumeMl: 500 }), ctx('4 x 125 g'))).not.toContain('multipack');
  });
  it('a big water volume that is a whole number of common bottles; the smallest n wins', () => {
    expect(flagOf(v({ volumeMl: 9000 }), water, 'multipack').params).toMatchObject({ n: 6, each: 1500 });
    expect(flagOf(v({ volumeMl: 6000 }), water, 'multipack').params).toMatchObject({ n: 3, each: 2000 });
    expect(all(v({ volumeMl: 3000 }), water)).not.toContain('multipack'); // not more than 3 L
    expect(all(v({ volumeMl: 5000 }), water)).toContain('multipack'); // 10 × 500
    expect(all(v({ volumeMl: 3100 }), water)).not.toContain('multipack'); // no common bottle size within 2 %
  });
});

describe('MULTI and DRAINED matchers', () => {
  it.each([
    ['6 x 1,5 l', { n: 6, each: 1500, unit: 'ml' }],
    ['6×1.5L', { n: 6, each: 1500, unit: 'ml' }],
    ['1,5 l x 6', { n: 6, each: 1500, unit: 'ml' }],
    ['4 x 125 g', { n: 4, each: 125, unit: 'g' }],
    ['6 * 33 cl', { n: 6, each: 330, unit: 'ml' }],
    ['2 x 1 kg', { n: 2, each: 1000, unit: 'g' }],
  ])('MULTI matches %s', (text, expected) => {
    expect(matchMulti(text)).toEqual(expected);
  });
  it.each(['Bolachas 2x', '100 g', '120 g (78 g)', 'Pack de 6', ''])('MULTI does not match %j', (text) => {
    expect(matchMulti(text)).toBeNull();
  });
  it('DRAINED words of the label languages; masses in a text', () => {
    expect(matchesDrained('peso escorrido 240 g')).toBe(true);
    expect(matchesDrained('Abtropfgewicht 140 g')).toBe(true);
    expect(matchesDrained('固形量 80g')).toBe(true);
    expect(matchesDrained('после слива 150 г')).toBe(true);
    expect(matchesDrained('400 g')).toBe(false);
    expect(massesIn('120 g (78 g)')).toEqual([120, 78]);
    expect(massesIn('1,2 kg')).toEqual([1200]);
  });
});

describe('R4 twoWeights', () => {
  const tuna = v({ massG: 120, kcalPer100: 197, kcalBasis: 'g' });
  it('tuna "120 g (78 g)": two fixes, no default, kcal for each weight (worked example)', () => {
    const flag = flagOf(tuna, { role: 'food', quantityText: '120 g (78 g)' }, 'twoWeights');
    expect(flag.params).toMatchObject({ a: 120, b: 78, kcalA: 236, kcalB: 154 });
    expect(flag.fixes.map((f) => [f.id, f.primary])).toEqual([
      ['drained', false],
      ['net', false],
    ]);
    const d = draft({ ...tuna, sizeSource: 'off', energySource: 'off' });
    expect(applyFix(d, flag, 'drained').draft).toMatchObject({ massG: 78, massKind: 'drained', checked: true });
    expect(applyFix(d, flag, 'net').draft).toMatchObject({ massG: 120, massKind: 'net' });
    // Answered: not raised again.
    const answered = applyFix(d, flag, 'drained').draft;
    expect(all(answered, { role: 'food', quantityText: '120 g (78 g)' })).not.toContain('twoWeights');
  });
  it('b at 30 % of a raises it, just under does not', () => {
    expect(all(v({ massG: 100 }), { role: 'food', quantityText: '100 g (30 g)' })).toContain('twoWeights');
    expect(all(v({ massG: 100 }), { role: 'food', quantityText: '100 g (29 g)' })).not.toContain('twoWeights');
  });
  it('a drained word with the drained weight from Open Food Facts', () => {
    expect(flagOf(v({ massG: 400 }), { role: 'food', quantityText: 'peso escorrido', drainedMassG: 240 }, 'twoWeights').params).toMatchObject({ a: 400, b: 240 });
  });
  it('a label that ties the table to the drained weight puts that fix first', () => {
    const flag = flagOf(tuna, { role: 'food', quantityText: '120 g (78 g)', labelText: 'Valores por 100 g escorrido' }, 'twoWeights');
    expect(flag.fixes[0]).toEqual({ id: 'drained', primary: true });
  });
  it('one mass is not two weights', () => {
    expect(all(v({ massG: 400 }), { role: 'food', quantityText: '400 g' })).not.toContain('twoWeights');
  });
});

describe('R5 sizeOutlier', () => {
  it.each([
    ['food', { massG: 4 }, true],
    ['food', { massG: 5 }, false],
    ['food', { massG: 25_000 }, false],
    ['food', { massG: 25_001 }, true],
    ['food', { volumeMl: 9 }, true],
    ['food', { volumeMl: 10 }, false],
    ['water', { volumeMl: 199 }, true],
    ['water', { volumeMl: 200 }, false],
    ['water', { volumeMl: 25_001 }, true],
    ['petFood', { massG: 49 }, true],
    ['petFood', { massG: 50 }, false],
    ['petFood', { massG: 30_000 }, false],
    ['petFood', { massG: 30_001 }, true],
  ] as const)('%s %j → %s', (role, over, raised) => {
    expect(all(v({ ...over, kcalPerUnit: role === 'food' ? 100 : null }), { role }).includes('sizeOutlier')).toBe(raised);
  });
  it('a 25 L water pack is R3 first (one flag per field)', () => {
    expect(ids(v({ volumeMl: 24_000 }), water)).toEqual(['multipack']);
  });
  it('Keep records the flag so it is not raised again', () => {
    const d = draft({ massG: 4, kcalPerUnit: 20, sizeSource: 'user', energySource: 'user' });
    const flag = flagOf(d, food, 'sizeOutlier');
    const kept = applyFix(d, flag, 'keep').draft;
    expect(kept.dismissedFlags).toEqual(['sizeOutlier']);
    expect(checkLabel(kept, food, kept.dismissedFlags).map((f) => f.id)).not.toContain('sizeOutlier');
    // Changing the size clears the kept flag of that field.
    expect(withValues(kept, { massG: 3 }).dismissedFlags).toEqual([]);
  });
});

describe('R6 missingEnergy', () => {
  it('food with a size and no energy; not without a size', () => {
    expect(ids(v({ massG: 400 }), food)).toEqual(['missingEnergy']);
    expect(ids(v({}), food)).toEqual(['missingSize']);
    expect(ids(v({ massG: 400, kcalPer100: 98, kcalBasis: 'g' }), food)).toEqual([]);
  });
});

describe('R7 waterHasEnergy', () => {
  it('per 100 above 1, per unit above 10', () => {
    expect(all(v({ volumeMl: 1500, kcalPer100: 1, kcalBasis: 'ml' }), water)).not.toContain('waterHasEnergy');
    expect(all(v({ volumeMl: 1500, kcalPer100: 1.1, kcalBasis: 'ml' }), water)).toContain('waterHasEnergy');
    expect(all(v({ volumeMl: 1500, kcalPerUnit: 10 }), water)).not.toContain('waterHasEnergy');
    expect(all(v({ volumeMl: 1500, kcalPerUnit: 11 }), water)).toContain('waterHasEnergy');
  });
  it('"Remove the energy" clears it; "Move to Food" asks the host', () => {
    const d = draft({ volumeMl: 330, kcalPer100: 42, kcalBasis: 'ml', sizeSource: 'off', energySource: 'off' });
    const flag = flagOf(d, water, 'waterHasEnergy');
    expect(applyFix(d, flag, 'removeEnergy').draft).toMatchObject({ kcalPer100: null, kcalBasis: null, energySource: null });
    expect(applyFix(d, flag, 'moveToFood').effect).toEqual({ kind: 'moveToFood' });
  });
});

describe('R8 maybeKj', () => {
  it('typed 412 with the label’s 412 kJ: "Use 98 kcal" (worked example)', () => {
    const d = draft({ massG: 400, kcalPer100: 412, kcalBasis: 'g', sizeSource: 'user', energySource: 'user', context: { quantityText: null, offTags: null, kjPer100: 412, drainedMassG: null } });
    const flag = flagOf(d, { role: 'food', ...d.context }, 'maybeKj');
    expect(flag.params).toMatchObject({ value: 412, kcal: 98 });
    expect(applyFix(d, flag, 'useKcal').draft).toMatchObject({ kcalPer100: 98, energySource: 'user' });
  });
  it('within 2 % of the kJ figure, and just outside', () => {
    expect(all(v({ massG: 400, kcalPer100: 404, kcalBasis: 'g' }), { role: 'food', kjPer100: 412 })).toContain('maybeKj');
    expect(all(v({ massG: 400, kcalPer100: 403, kcalBasis: 'g' }), { role: 'food', kjPer100: 412 })).not.toContain('maybeKj');
  });
  it('typed 1640 per 100 g: "Use 392 kcal" (worked example); 900 and 3767 are not', () => {
    expect(flagOf(v({ massG: 400, kcalPer100: 1640, kcalBasis: 'g', energySource: 'user' }), food, 'maybeKj').params.kcal).toBe(392);
    expect(all(v({ massG: 400, kcalPer100: 900, kcalBasis: 'g', energySource: 'user' }), food)).not.toContain('maybeKj');
    expect(all(v({ massG: 400, kcalPer100: 3766, kcalBasis: 'g', energySource: 'user' }), food)).toContain('maybeKj');
    expect(all(v({ massG: 400, kcalPer100: 3767, kcalBasis: 'g', energySource: 'user' }), food)).not.toContain('maybeKj');
    // Only a typed (or read) figure: an Open Food Facts value is never above 900 anyway.
    expect(all(v({ massG: 400, kcalPer100: 1640, kcalBasis: 'g', energySource: 'off' }), food)).not.toContain('maybeKj');
  });
});

describe('R9 energyImpossible', () => {
  it('more than 900 kcal per 100 g, and not when R8 explains it', () => {
    expect(all(v({ massG: 400, kcalPerUnit: 3600 }), food)).not.toContain('energyImpossible'); // d = 900
    expect(all(v({ massG: 400, kcalPerUnit: 3604 }), food)).toContain('energyImpossible'); // d = 901
    expect(ids(v({ massG: 400, kcalPer100: 1640, kcalBasis: 'g', energySource: 'user' }), food)).toEqual(['maybeKj']);
    expect(all(v({ massG: 400, kcalPer100: 4000, kcalBasis: 'g', energySource: 'user' }), food)).toContain('energyImpossible');
  });
});

describe('R10 energyEqualsSize', () => {
  it('rice 1 kg with 1000 kcal each (worked example); 99 is too small to matter', () => {
    expect(ids(v({ massG: 1000, kcalPerUnit: 1000 }), food)).toEqual(['energyEqualsSize']);
    expect(all(v({ massG: 99, kcalPerUnit: 99 }), food)).not.toContain('energyEqualsSize');
    expect(all(v({ massG: 100, kcalPerUnit: 100 }), food)).toContain('energyEqualsSize');
    expect(all(v({ massG: 400, kcalPer100: 400, kcalBasis: 'g' }), food)).toContain('energyEqualsSize');
  });
});

describe('R11 perPackEqualsPer100', () => {
  const beans = v({ massG: 400, kcalPerUnit: 98, kcalPer100: 98, kcalBasis: 'g' });
  it('beans 400 g, 98 for the whole pack and 98 per 100 g: "Use 392 kcal each" (worked example)', () => {
    const flag = flagOf(beans, food, 'perPackEqualsPer100');
    expect(flag.params).toMatchObject({ kcalPerUnit: 98, kcalPer100: 98, computed: 392 });
    const d = draft({ ...beans, sizeSource: 'user', energySource: 'user' });
    const fixed = applyFix(d, flag, 'useComputed').draft;
    expect(fixed).toMatchObject({ kcalPerUnit: null, kcalPer100: 98 });
    expect(checkLabel(fixed, food)).toEqual([]);
  });
  it('the size must be 150 or more; the tolerance is max(2, 2 %)', () => {
    expect(all(v({ massG: 149, kcalPerUnit: 98, kcalPer100: 98, kcalBasis: 'g' }), food)).not.toContain('perPackEqualsPer100');
    expect(all(v({ massG: 400, kcalPerUnit: 100, kcalPer100: 98, kcalBasis: 'g' }), food)).toContain('perPackEqualsPer100');
    expect(all(v({ massG: 400, kcalPerUnit: 101, kcalPer100: 98, kcalBasis: 'g' }), food)).not.toContain('perPackEqualsPer100');
    expect(all(v({ massG: 1000, kcalPerUnit: 357, kcalPer100: 350, kcalBasis: 'g' }), food)).toContain('perPackEqualsPer100');
  });
});

describe('R12 perPackDisagrees', () => {
  it('more than max(20, 15 %) apart; two fixes, no default', () => {
    // 350 per 100 g × 1 kg = 3,500; 15 % = 525.
    expect(all(v({ massG: 1000, kcalPerUnit: 4025, kcalPer100: 350, kcalBasis: 'g' }), food)).not.toContain('perPackDisagrees');
    const flag = flagOf(v({ massG: 1000, kcalPerUnit: 4026, kcalPer100: 350, kcalBasis: 'g' }), food, 'perPackDisagrees');
    expect(flag.fixes.every((f) => !f.primary)).toBe(true);
    // Small figures: 20 kcal is the floor.
    expect(all(v({ massG: 100, kcalPerUnit: 70, kcalPer100: 50, kcalBasis: 'g' }), food)).not.toContain('perPackDisagrees');
    expect(all(v({ massG: 100, kcalPerUnit: 71, kcalPer100: 50, kcalBasis: 'g' }), food)).toContain('perPackDisagrees');
  });
  it('"Use 3500" drops the per-pack figure, "Use 4026" drops the per-100 one', () => {
    const d = draft({ massG: 1000, kcalPerUnit: 4026, kcalPer100: 350, kcalBasis: 'g', sizeSource: 'user', energySource: 'user' });
    const flag = flagOf(d, food, 'perPackDisagrees');
    expect(applyFix(d, flag, 'useComputed').draft).toMatchObject({ kcalPerUnit: null, kcalPer100: 350 });
    expect(applyFix(d, flag, 'usePerUnit').draft).toMatchObject({ kcalPerUnit: 4026, kcalPer100: null, kcalBasis: null });
  });
});

describe('R13 densityOutOfClass', () => {
  it('classes from the Open Food Facts tags; the first match in table order', () => {
    expect(densityClassOf(null, 'g')).toBe('anyFood');
    expect(densityClassOf(['en:vegetable-oils'], 'g')).toBe('oilsFats');
    expect(densityClassOf(['en:pastas', 'en:chocolates'], 'g')).toBe('driedStaples');
    expect(densityClassOf(['en:cereals-and-potatoes'], 'g')).toBe('anyFood');
    expect(densityClassOf(['en:cereals-and-potatoes', 'en:dried-products'], 'g')).toBe('driedStaples');
    expect(densityClassOf(['en:canned-fishes'], 'g')).toBe('cannedFishMeat');
    expect(densityClassOf(['en:soups'], 'g')).toBe('cannedVeg');
    expect(densityClassOf(null, 'ml')).toBe('drinks');
  });
  it('rice 1 kg, 350 kcal per 100 g raises nothing (worked example)', () => {
    expect(ids(v({ massG: 1000, kcalPer100: 350, kcalBasis: 'g' }), { role: 'food', offTags: ['en:rices'] })).toEqual([]);
  });
  it('at and just outside each range', () => {
    const at = (d: number, offTags: string[] | null, basis: 'g' | 'ml' = 'g') =>
      all(basis === 'g' ? v({ massG: 400, kcalPer100: d, kcalBasis: 'g' }) : v({ volumeMl: 330, kcalPer100: d, kcalBasis: 'ml' }), { role: 'food', offTags }).includes('densityOutOfClass');
    expect(at(10, null)).toBe(false);
    expect(at(9, null)).toBe(true);
    expect(at(650, ['en:fats'])).toBe(false);
    expect(at(649, ['en:fats'])).toBe(true);
    expect(at(250, ['en:pastas'])).toBe(false);
    expect(at(249, ['en:pastas'])).toBe(true);
    expect(at(600, ['en:pastas'])).toBe(false);
    expect(at(601, ['en:pastas'])).toBe(true);
    expect(at(750, ['en:nuts'])).toBe(false);
    expect(at(751, ['en:nuts'])).toBe(true);
    expect(at(60, ['en:canned-fishes'])).toBe(false);
    expect(at(59, ['en:canned-fishes'])).toBe(true);
    expect(at(200, ['en:canned-legumes'])).toBe(false);
    expect(at(201, ['en:canned-legumes'])).toBe(true);
    expect(at(150, null, 'ml')).toBe(false);
    expect(at(151, null, 'ml')).toBe(true);
  });
  it('says low or high', () => {
    expect(flagOf(v({ massG: 500, kcalPer100: 59, kcalBasis: 'g' }), { role: 'food', offTags: ['en:pastas'] }, 'densityOutOfClass').params).toMatchObject({ d: 59, high: false, densityClass: 'driedStaples' });
  });
});

describe('order and one flag per field', () => {
  it('rules run in order R1 … R13 and the first per field wins; kept ones let the next show', () => {
    // A 1 kg rice with 1000 kcal each and a pasta tag: R10 then R13 match the energy.
    const input = v({ massG: 1000, kcalPerUnit: 1000 });
    const ctx: CheckCtx = { role: 'food', offTags: ['en:pastas'] };
    expect(all(input, ctx)).toEqual(['energyEqualsSize', 'densityOutOfClass']);
    expect(ids(input, ctx)).toEqual(['energyEqualsSize']);
    expect(ids(input, ctx, ['energyEqualsSize'])).toEqual(['densityOutOfClass']);
  });
  it('a size flag and an energy flag show together', () => {
    expect(ids(v({ massG: 4, kcalPerUnit: 4000 }), food)).toEqual(['sizeOutlier', 'energyImpossible']);
  });
});

/* ------------------------------------------------------------------ edits, drafts and corrections */

describe('inline edit parsing (§3.3)', () => {
  it('sizes: g, kg, ml, cl, L; a bare number takes the shown unit, else g for food and L for water', () => {
    expect(parseSizeInput('400 g', 'food', null)).toEqual({ massG: 400, volumeMl: null });
    expect(parseSizeInput('1,5 kg', 'food', null)).toEqual({ massG: 1500, volumeMl: null });
    expect(parseSizeInput('33 cl', 'food', null)).toEqual({ massG: null, volumeMl: 330 });
    expect(parseSizeInput('1.5 L', 'water', null)).toEqual({ massG: null, volumeMl: 1500 });
    expect(parseSizeInput('1,5', 'water', null)).toEqual({ massG: null, volumeMl: 1500 });
    expect(parseSizeInput('400', 'food', null)).toEqual({ massG: 400, volumeMl: null });
    expect(parseSizeInput('500', 'food', 'ml')).toEqual({ massG: null, volumeMl: 500 });
    expect(parseSizeInput('2', 'food', 'kg')).toEqual({ massG: 2000, volumeMl: null });
    expect(parseSizeInput('500 г', 'food', null)).toEqual({ massG: 500, volumeMl: null });
    expect(parseSizeInput('abc', 'food', null)).toBeNull();
    expect(parseSizeInput('0 g', 'food', null)).toBeNull();
  });
  it('energy: either decimal mark, with or without kcal', () => {
    expect(parseEnergyInput('98')).toBe(98);
    expect(parseEnergyInput('59,5')).toBe(59.5);
    expect(parseEnergyInput('350 kcal')).toBe(350);
    expect(parseEnergyInput('1 640')).toBe(1640);
    expect(parseEnergyInput('kJ')).toBeNull();
  });
  it('an edit sets the field’s source to user and keeps the other field’s', () => {
    const d = draft({ massG: 1000, kcalPer100: 350, kcalBasis: 'g', sizeSource: 'off', energySource: 'off' });
    expect(withValues(d, { massG: 500 })).toMatchObject({ sizeSource: 'user', energySource: 'off' });
    expect(withValues(d, { kcalPer100: 360 })).toMatchObject({ sizeSource: 'off', energySource: 'user' });
  });
});

describe('drafts, product patches and corrections (§3.7, §5)', () => {
  const cache: ScanCacheEntry = {
    barcode: '5601045300150',
    status: 'found',
    fetchedAt: '2026-11-20T10:00:00.000Z',
    name: 'Água',
    brand: null,
    quantityText: '6 x 1,5 l',
    volumeMl: 9000,
    massG: null,
    kcalPer100: null,
    kcalBasis: null,
    categoryHint: 'cat_water',
    lang: 'pt',
  };
  it('from the cache: Open Food Facts sources; a live correction is laid over it', () => {
    expect(draftFromCache(cache)).toMatchObject({ volumeMl: 9000, sizeSource: 'off', fromCorrection: false });
    const correction = {
      id: cache.barcode, barcode: cache.barcode, createdAt: 'x', updatedAt: 'x', deletedAt: null,
      volumeMl: 1500, massG: null, massKind: null, kcalPer100: null, kcalBasis: null, kcalPerUnit: null,
      sizeSource: 'user' as const, energySource: null, packCount: 6, dismissedFlags: [], checkedAt: '2026-11-26T10:00:00.000Z',
    };
    expect(draftFromCache(cache, correction)).toMatchObject({ volumeMl: 1500, sizeSource: 'user', packCount: 6, checked: true, fromCorrection: true });
    expect(draftFromCache(cache, { ...correction, deletedAt: '2026-11-27T10:00:00.000Z' }).fromCorrection).toBe(false);
  });
  it('a confirmed draft writes checkedAt; an out-of-range per-100 figure is never saved', () => {
    const now = '2026-11-26T10:00:00.000Z';
    expect(productPatchFromDraft(draft({ massG: 400, kcalPer100: 98, kcalBasis: 'g', checked: true }), now)).toMatchObject({ checkedAt: now, sizeSource: 'user', energySource: 'user' });
    expect(productPatchFromDraft(draft({ massG: 400, kcalPer100: 98, kcalBasis: 'g' }), now)).not.toHaveProperty('checkedAt');
    expect(productPatchFromDraft(draft({ massG: 400, kcalPer100: 1640, kcalBasis: 'g' }), now)).toMatchObject({ kcalPer100: null, kcalBasis: null, energySource: null });
  });
  it('a correction is kept only for the user’s numbers or a confirmation, and only with a barcode', () => {
    const p = makeProduct('p1', { name: 'Água', categoryId: 'cat_water', barcode: '5601045300150', volumeMl: 9000, sizeSource: 'off' });
    expect(correctionFromProduct(p)).toBeNull();
    expect(correctionFromProduct({ ...p, checkedAt: '2026-11-26T10:00:00.000Z' })).toMatchObject({ id: '5601045300150', sizeSource: 'off' });
    expect(correctionFromProduct({ ...p, volumeMl: 1500, sizeSource: 'user' }, 6)).toMatchObject({ volumeMl: 1500, packCount: 6 });
    expect(correctionFromProduct({ ...p, barcode: null, sizeSource: 'user' })).toBeNull();
  });
  it('the migration: off when the value equals the cache, user otherwise; a file without a cache', () => {
    const p = makeProduct('p1', { name: 'Água', categoryId: 'cat_water', barcode: cache.barcode, volumeMl: 9000, source: 'off' });
    expect(migratedSources(p, cache)).toEqual({ sizeSource: 'off', energySource: null });
    expect(migratedSources({ ...p, volumeMl: 1500 }, cache)).toEqual({ sizeSource: 'user', energySource: null });
    expect(migratedSources({ ...p, source: 'manual' }, cache)).toEqual({ sizeSource: 'user', energySource: null });
    expect(migratedSources(p, null)).toEqual({ sizeSource: 'user', energySource: null });
    expect(migratedSources(p, 'unknown')).toEqual({ sizeSource: 'off', energySource: null });
    expect(migratedSources({ ...p, kcalPerUnit: 10 }, 'unknown')).toEqual({ sizeSource: 'off', energySource: 'user' });
  });
  it('a form edit makes the number the user’s and clears its kept flags', () => {
    const p = makeProduct('p1', { name: 'Arroz', categoryId: 'cat_food', massG: 1000, kcalPerUnit: 1000, dismissedFlags: ['energyEqualsSize', 'sizeOutlier'] });
    const { next, numbersChanged } = editNumbers(p, { kcalPerUnit: 3500 });
    expect(numbersChanged).toBe(true);
    expect(next).toMatchObject({ energySource: 'user', dismissedFlags: ['sizeOutlier'] });
    expect(editNumbers(p, { massG: null, kcalPerUnit: null }).next).toMatchObject({ sizeSource: null, energySource: null, massKind: null });
    expect(editNumbers(p, { notes: 'x' }).numbersChanged).toBe(false);
  });
  it('cacheValues drops what a product cannot hold', () => {
    expect(cacheValues({ ...cache, volumeMl: 0, kcalPer100: 950, kcalBasis: 'ml' })).toEqual({ volumeMl: null, massG: null, kcalPer100: null, kcalBasis: null, kcalPerUnit: null });
  });
  it('"Not checked yet": food, water and pet food until confirmed; never a self-filled container', () => {
    const p = makeProduct('p1', { name: 'Arroz', categoryId: 'cat_food' });
    expect(needsCheck(p, 'food')).toBe(true);
    expect(needsCheck({ ...p, checkedAt: '2026-11-26T10:00:00.000Z' }, 'food')).toBe(false);
    expect(needsCheck(p, 'other')).toBe(false);
    expect(needsCheck({ ...p, kind: 'waterContainer' }, 'water')).toBe(false);
    expect(draftFromProduct({ ...p, checkedAt: 'x' }).checked).toBe(true);
  });
});
