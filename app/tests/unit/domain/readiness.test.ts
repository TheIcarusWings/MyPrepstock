// SPDX-License-Identifier: GPL-3.0-only
import { describe, expect, it } from 'vitest';
import { essentialsCounts, essentialsStatus } from '../../../src/domain/essentials';
import {
  computeReadiness,
  dailyNeeds,
  daysOfCover,
  filledDayCells,
  gapList,
  headlineDays,
  isCountable,
  meterFill,
  type ReadinessInput,
} from '../../../src/domain/readiness';
import type { Batch, Pet, Product } from '../../../src/domain/types';
import { testPreset } from '../../fixtures/preset-test';
import {
  SAMPLE_TODAY,
  makeBatch,
  makeProduct,
  sampleBatches,
  sampleCategories,
  sampleHousehold,
  samplePets,
  sampleProducts,
  sampleProductsForTestPreset,
  sampleSettings,
} from '../../fixtures/sample-household';

const input = (over: Partial<ReadinessInput> = {}): ReadinessInput => ({
  household: sampleHousehold,
  pets: samplePets,
  settings: sampleSettings,
  categories: sampleCategories,
  products: sampleProducts,
  batches: sampleBatches,
  today: SAMPLE_TODAY,
  ...over,
});

const sample = computeReadiness(input());

describe('Appendix A totals', () => {
  it('has 20 products, 25 batches, 15/4/5/1 per location, 4 locations', () => {
    expect(sampleProducts).toHaveLength(20);
    expect(sampleBatches).toHaveLength(25);
    const by = (id: string) => sampleBatches.filter((b) => b.locationId === id).length;
    expect([by('loc_pantry'), by('loc_garage'), by('loc_go_bag'), by('loc_bathroom')]).toEqual([15, 4, 5, 1]);
  });
});

describe('§8.1 daily needs and targets', () => {
  const needs = dailyNeeds(sampleHousehold, samplePets, sampleSettings);
  it('water a day = 3 × 3000 + 1 × 1000 = 10,000 ml', () => {
    expect(needs.waterPerDayMl).toBe(10000);
  });
  it('water target = 70,000 ml', () => {
    expect(sample.water.target).toBe(70000);
  });
  it('food a day = 2 × 2000 + 1 × 1400 = 5,400 kcal', () => {
    expect(needs.kcalPerDay).toBe(5400);
  });
  it('food target = 37,800 kcal', () => {
    expect(sample.food.target).toBe(37800);
  });
  it('dog food a day = 250 g, target 1,750 g', () => {
    expect(needs.petFoodPerDayG).toEqual({ dog: 250 });
    expect(sample.petFood[0]?.cover.target).toBe(1750);
  });
  it('tombstoned pets are ignored', () => {
    const dead: Pet = { ...(samplePets[0] as Pet), deletedAt: '2026-10-01T00:00:00.000Z' };
    expect(dailyNeeds(sampleHousehold, [dead], sampleSettings).waterPerDayMl).toBe(9000);
  });
});

describe('§8.2 stock and cover', () => {
  it('water stock = 52,500 ml', () => expect(sample.water.stock).toBe(52500));
  it('water days = 5.2 (not 5.3)', () => expect(sample.water.days).toBe(5.2));
  it('water short = 17,500 ml', () => expect(sample.water.short).toBe(17500));
  it('water is not met', () => expect(sample.water.met).toBe(false));
  it('food stock = 32,480 kcal', () => expect(sample.food.stock).toBe(32480));
  it('food days = 6.0', () => expect(sample.food.days).toBe(6.0));
  it('food short = 5,320 kcal', () => expect(sample.food.short).toBe(5320));
  it('dog food stock 3,000 g gives 12.0 days', () => {
    expect(sample.petFood[0]?.cover.stock).toBe(3000);
    expect(sample.petFood[0]?.cover.days).toBe(12.0);
    expect(sample.petFood[0]?.cover.met).toBe(true);
  });
  it('Água mineral alone = 27 L, 2.7 days', () => {
    const stock = 18 * 1500;
    expect(stock).toBe(27000);
    expect(daysOfCover(stock, 10000)).toBe(2.7);
  });
  it('quantity-step hint for 12 bottles = 18 L, 1.8 days', () => {
    expect(12 * 1500).toBe(18000);
    expect(daysOfCover(18000, 10000)).toBe(1.8);
  });
  it('after adding 12 bottles: 70,500 ml, 7.0 days, met', () => {
    const extra = makeBatch('b_extra', { productId: 'p_agua15', locationId: 'loc_garage', quantity: 12, expiryDate: '2027-12-31', expiryPrecision: 'month' });
    const after = computeReadiness(input({ batches: [...sampleBatches, extra] }));
    expect(after.water.stock).toBe(70500);
    expect(after.water.days).toBe(7.0);
    expect(after.water.met).toBe(true);
    expect(after.water.short).toBe(0);
  });
  it('merge case 12 → 24 bottles also gives 7.0 days', () => {
    const merged = sampleBatches.map((b) => (b.id === 'b_agua15_garage' ? { ...b, quantity: 24 } : b));
    expect(computeReadiness(input({ batches: merged })).water.days).toBe(7.0);
  });
  it('Atum: 10 cans = 2,300 kcal, after using 1 = 2,070 kcal', () => {
    const atum = (q: number) => q * 230;
    expect(atum(10)).toBe(2300);
    const used = sampleBatches.map((b) => (b.id === 'b_atum' ? { ...b, quantity: 9 } : b));
    expect(computeReadiness(input({ batches: used })).food.stock).toBe(32480 - 230);
    expect(atum(9)).toBe(2070);
  });
  it('days is not capped; meter fill is', () => {
    expect(daysOfCover(100000, 10000)).toBe(10);
    expect(meterFill({ stock: 100000, target: 70000 })).toBe(1);
    expect(meterFill({ stock: 52500, target: 70000 })).toBe(0.75);
    expect(meterFill({ stock: 5, target: 0 })).toBe(0);
  });
  it('days is null when perDay is 0', () => {
    expect(daysOfCover(500, 0)).toBeNull();
  });
});

describe('§8.2 countable batches', () => {
  it('expired stock is excluded (Q3): Paracetamol-like expired food', () => {
    const expiredFood = makeBatch('b_old', { productId: 'p_atum', locationId: 'loc_pantry', quantity: 5, expiryDate: '2026-11-23', expiryPrecision: 'day' });
    const r = computeReadiness(input({ batches: [...sampleBatches, expiredFood] }));
    expect(r.food.stock).toBe(32480);
  });
  it('a batch is countable on its expiry date itself, not the day after', () => {
    const b = { deletedAt: null, quantity: 1, expiryDate: '2026-11-24' };
    expect(isCountable(b, '2026-11-24')).toBe(true);
    expect(isCountable(b, '2026-11-25')).toBe(false);
    expect(isCountable({ ...b, quantity: 0 }, '2026-11-24')).toBe(false);
    expect(isCountable({ ...b, deletedAt: 'x' }, '2026-11-24')).toBe(false);
    expect(isCountable({ ...b, expiryDate: null }, '2026-11-24')).toBe(true);
  });
  it('self-filled water counts even past its refill-by date', () => {
    const late = sampleBatches.map((b) => (b.id === 'b_jerrican' ? { ...b, filledOn: '2025-01-01' } : b));
    expect(computeReadiness(input({ batches: late })).water.stock).toBe(52500);
  });
  it('tombstoned batches and products are ignored, placeholders are not listed', () => {
    const tomb = sampleBatches.map((b) => (b.id === 'b_atum' ? { ...b, deletedAt: 'x' } : b));
    expect(computeReadiness(input({ batches: tomb })).food.stock).toBe(32480 - 2300);
    const deadProduct = sampleProducts.map((p) => (p.id === 'p_atum' ? { ...p, deletedAt: 'x' } : p));
    expect(computeReadiness(input({ products: deadProduct })).food.stock).toBe(32480 - 2300);
    const placeholder = makeProduct('p_ph', { name: 'Placeholder', categoryId: 'cat_food' });
    const r = computeReadiness(input({ products: [...sampleProducts, placeholder] }));
    expect(r.notCounted.map((n) => n.productId)).not.toContain('p_ph');
  });
  it('kcal from kcalPer100 and basis (g and ml) is rounded', () => {
    const jam = makeProduct('p_jam', { name: 'Jam', categoryId: 'cat_food', massG: 300, kcalPer100: 250, kcalBasis: 'g' });
    const juice = makeProduct('p_juice', { name: 'Juice', categoryId: 'cat_food', volumeMl: 330, kcalPer100: 45, kcalBasis: 'ml' });
    const bs: Batch[] = [
      makeBatch('b_jam', { productId: 'p_jam', locationId: 'loc_pantry', quantity: 2 }),
      makeBatch('b_juice', { productId: 'p_juice', locationId: 'loc_pantry', quantity: 1 }),
    ];
    const r = computeReadiness(input({ products: [jam, juice], batches: bs }));
    expect(r.food.stock).toBe(2 * 750 + 149); // 45 × 330 / 100 = 148.5 → 149
  });
});

describe('§8.3 overall cover, limiting, not counted', () => {
  it('coverDays = min(5.2, 6.0, 12.0) = 5.2, limiting [water]', () => {
    expect(sample.coverDays).toBe(5.2);
    expect(sample.limiting).toEqual(['water']);
  });
  it('headline is 5 whole days, filled cells 5 of 7, and food would last 6', () => {
    expect(headlineDays(sample.coverDays)).toBe(5);
    expect(filledDayCells(sample.coverDays, 7)).toBe(5);
    expect(headlineDays(sample.food.days)).toBe(6);
    expect(filledDayCells(12.4, 7)).toBe(7);
    expect(filledDayCells(null, 7)).toBe(0);
    expect(headlineDays(null)).toBeNull();
  });
  it('Q2: when dog food is lowest it limits the headline', () => {
    const lowFood = sampleProducts.map((p) => (p.id === 'p_racao' ? { ...p, massG: 1000 } : p));
    const r = computeReadiness(input({ products: lowFood }));
    expect(r.petFood[0]?.cover.days).toBe(4.0);
    expect(r.coverDays).toBe(4.0);
    expect(r.limiting).toEqual([{ petFood: 'dog' }]);
  });
  it('Q2: a tie lists water, food, pet food in that order', () => {
    const household = { adults: 1, children: 0 };
    const settings = { ...sampleSettings, targetDays: 7 };
    const products = [
      makeProduct('w', { name: 'W', categoryId: 'cat_water', volumeMl: 1000 }),
      makeProduct('f', { name: 'F', categoryId: 'cat_food', kcalPerUnit: 1000 }),
      makeProduct('d', { name: 'D', categoryId: 'cat_pets', massG: 500, petType: 'dog' }),
    ];
    const batches = [
      makeBatch('bw', { productId: 'w', locationId: 'loc_pantry', quantity: 8 }), // 8000 ml / 4000 = 2.0
      makeBatch('bf', { productId: 'f', locationId: 'loc_pantry', quantity: 4 }), // 4000 / 2000 = 2.0
      makeBatch('bd', { productId: 'd', locationId: 'loc_pantry', quantity: 1 }), // 500 / 250 = 2.0
    ];
    const r = computeReadiness(input({ household, settings, products, batches }));
    expect(r.water.days).toBe(2.0);
    expect(r.coverDays).toBe(2.0);
    expect(r.limiting).toEqual(['water', 'food', { petFood: 'dog' }]);
  });
  it('a pet type with no daily food is not a candidate (days null)', () => {
    const fish: Pet = { ...(samplePets[0] as Pet), id: 'pet_fish', type: 'other', foodGPerDay: 0, waterMlPerDay: 0, sortOrder: 1 };
    const r = computeReadiness(input({ pets: [...samplePets, fish] }));
    expect(r.petFood.map((p) => p.petType)).toEqual(['dog', 'other']);
    expect(r.petFood[1]?.cover.days).toBeNull();
    expect(r.petFood[1]?.cover.met).toBe(true);
    expect(r.coverDays).toBe(5.2);
  });
  it('coverDays and limiting are empty when water or food has no daily need', () => {
    const r = computeReadiness(input({ household: { adults: 0, children: 1 }, settings: { ...sampleSettings, waterMlPerPersonPerDay: 500 }, pets: [] }));
    expect(r.water.days).not.toBeNull();
    const none = computeReadiness(input({ household: { adults: 0, children: 0 }, pets: [] }));
    expect(none.water.days).toBeNull();
    expect(none.coverDays).toBeNull();
    expect(none.limiting).toEqual([]);
  });
  it('petType null counts for the single pet type, but not with two pet types', () => {
    const anyPet = sampleProducts.map((p) => (p.id === 'p_racao' ? { ...p, petType: null } : p));
    expect(computeReadiness(input({ products: anyPet })).petFood[0]?.cover.stock).toBe(3000);
    const cat: Pet = { ...(samplePets[0] as Pet), id: 'pet_cat', type: 'cat', sortOrder: 1 };
    const two = computeReadiness(input({ products: anyPet, pets: [...samplePets, cat] }));
    expect(two.petFood.map((p) => p.cover.stock)).toEqual([0, 0]);
  });
  it('pet food for a type the household does not have is ignored', () => {
    const catFood = sampleProducts.map((p) => (p.id === 'p_racao' ? { ...p, petType: 'cat' as const } : p));
    expect(computeReadiness(input({ products: catFood })).petFood[0]?.cover.stock).toBe(0);
  });
  it('pets are ordered by sortOrder, ties by id', () => {
    const a: Pet = { ...(samplePets[0] as Pet), id: 'pet_a', type: 'cat', sortOrder: 0 };
    const b: Pet = { ...(samplePets[0] as Pet), id: 'pet_b', type: 'dog', sortOrder: 0 };
    expect(computeReadiness(input({ pets: [b, a] })).petFood.map((p) => p.petType)).toEqual(['cat', 'dog']);
  });
  it('notCounted: Mel 500 g and Barras de cereais have no kcal', () => {
    expect(sample.notCounted).toEqual([
      { productId: 'p_barras', role: 'food', reason: 'noKcal' },
      { productId: 'p_mel', role: 'food', reason: 'noKcal' },
    ]);
  });
  it('notCounted: water without volume, pet food without mass, all-expired', () => {
    const products: Product[] = [
      makeProduct('w', { name: 'W', categoryId: 'cat_water' }),
      makeProduct('p', { name: 'P', categoryId: 'cat_pets', petType: 'dog' }),
      makeProduct('e', { name: 'E', categoryId: 'cat_food', kcalPerUnit: 100 }),
      makeProduct('o', { name: 'O', categoryId: 'cat_tools_other' }),
    ];
    const batches = [
      makeBatch('b1', { productId: 'w', locationId: 'loc_pantry', quantity: 1 }),
      makeBatch('b2', { productId: 'p', locationId: 'loc_pantry', quantity: 1 }),
      makeBatch('b3', { productId: 'e', locationId: 'loc_pantry', quantity: 1, expiryDate: '2026-01-01', expiryPrecision: 'day' }),
      makeBatch('b4', { productId: 'o', locationId: 'loc_pantry', quantity: 1 }),
    ];
    const r = computeReadiness(input({ products, batches }));
    expect(r.notCounted).toEqual([
      { productId: 'w', role: 'water', reason: 'noVolume' },
      { productId: 'p', role: 'petFood', reason: 'noMass' },
      { productId: 'e', role: 'food', reason: 'expired' },
    ]);
  });
  it('unknown category is treated as role other', () => {
    const orphan = makeProduct('x', { name: 'X', categoryId: 'cat_missing' });
    const r = computeReadiness(input({ products: [orphan], batches: [makeBatch('bx', { productId: 'x', locationId: 'loc_pantry', quantity: 1 })] }));
    expect(r.notCounted).toEqual([]);
  });
});

describe('§8.11 essentials checklist (test preset)', () => {
  const statuses = essentialsStatus(testPreset.essentials, sampleHousehold, sampleProductsForTestPreset, sampleBatches, sample);
  it('radio and whistle are 0 of 1, six of eight met', () => {
    const missing = statuses.filter((s) => !s.met);
    expect(missing.map((s) => [s.item.id, s.have, s.needed])).toEqual([
      ['radio', 0, 1],
      ['whistle', 0, 1],
    ]);
    expect(essentialsCounts(statuses)).toEqual({ met: 6, total: 8 });
  });
  it('batteries needed 4, have 8; needed scales with people', () => {
    expect(statuses.find((s) => s.item.id === 'batteries')).toMatchObject({ needed: 4, have: 8, met: true });
    const scaled = essentialsStatus([{ ...testPreset.essentials[0]!, base: 1, perPerson: 2 }], sampleHousehold, sampleProductsForTestPreset, sampleBatches, sample);
    expect(scaled[0]?.needed).toBe(7);
    expect(scaled[0]?.met).toBe(false);
  });
  it('expired batches still count for linked products (Paracetamol expired)', () => {
    expect(statuses.find((s) => s.item.id === 'painkiller')).toMatchObject({ have: 20, met: true });
  });
  it('tombstoned products and batches do not count', () => {
    const prods = sampleProductsForTestPreset.map((p) => (p.id === 'p_kit' ? { ...p, deletedAt: 'x' } : p));
    const bs = sampleBatches.map((b) => (b.id === 'b_gas' ? { ...b, deletedAt: 'x' } : b));
    const s = essentialsStatus(testPreset.essentials, sampleHousehold, prods, bs, sample);
    expect(s.find((x) => x.item.id === 'firstAid')?.have).toBe(0);
    expect(s.find((x) => x.item.id === 'stoveGas')?.have).toBe(0);
  });
  it('waterTarget and foodTarget rules follow cover', () => {
    const items = [
      { ...testPreset.essentials[0]!, id: 'w', rule: { kind: 'waterTarget' as const } },
      { ...testPreset.essentials[0]!, id: 'f', rule: { kind: 'foodTarget' as const } },
    ];
    const unmet = essentialsStatus(items, sampleHousehold, [], [], sample);
    expect(unmet.map((s) => [s.needed, s.have, s.met])).toEqual([[1, 0, false], [1, 0, false]]);
    const met = essentialsStatus(items, sampleHousehold, [], [], { water: { ...sample.water, met: true }, food: { ...sample.food, met: true } });
    expect(met.map((s) => s.met)).toEqual([true, true]);
  });
});

describe('§8.12 gap list', () => {
  const gaps = gapList({ readiness: sample, essentials: essentialsStatus(testPreset.essentials, sampleHousehold, sampleProductsForTestPreset, sampleBatches, sample), categories: sampleCategories, products: sampleProductsForTestPreset, batches: sampleBatches, today: SAMPLE_TODAY });
  it('has 4 gaps in order: water, food, essentials, not counted', () => {
    expect(gaps.map((g) => g.kind)).toEqual(['water', 'food', 'essentials', 'notCounted']);
  });
  it('water: add 17.5 L, for example 12 bottles of 1.5 L', () => {
    expect(gaps[0]).toEqual({ kind: 'water', short: 17500, example: { productId: 'p_agua15', volumeMl: 1500, count: 12 } });
  });
  it('food: add 5,320 kcal, about 1 more day', () => {
    expect(gaps[1]).toEqual({ kind: 'food', short: 5320, extraDays: 1 });
  });
  it('essentials: 2 missing, 6 of 8', () => {
    const row = gaps[2];
    expect(row).toMatchObject({ kind: 'essentials', met: 6, total: 8 });
    expect(row?.kind === 'essentials' && row.missing.map((m) => m.item.id)).toEqual(['radio', 'whistle']);
  });
  it('not counted: 2 food items', () => {
    expect(gaps[3]).toMatchObject({ kind: 'notCounted' });
    expect(gaps[3]?.kind === 'notCounted' && gaps[3].items).toHaveLength(2);
  });
  it('essentials never lists the water or food target lines: they have their own rows', () => {
    const withTargets = [
      { ...testPreset.essentials[0]!, id: 'water', rule: { kind: 'waterTarget' as const } },
      { ...testPreset.essentials[0]!, id: 'food', rule: { kind: 'foodTarget' as const } },
      ...testPreset.essentials,
    ];
    const statuses = essentialsStatus(withTargets, sampleHousehold, sampleProductsForTestPreset, sampleBatches, sample);
    const rows = gapList({ readiness: sample, essentials: statuses, categories: sampleCategories, products: sampleProductsForTestPreset, batches: sampleBatches, today: SAMPLE_TODAY });
    expect(rows.map((g) => g.kind)).toEqual(['water', 'food', 'essentials', 'notCounted']);
    const row = rows.find((g) => g.kind === 'essentials');
    expect(row?.kind === 'essentials' && row.missing.map((m) => m.item.id)).toEqual(['radio', 'whistle']);
    // The progress still counts the whole checklist: water and food are unmet lines of it.
    expect(row).toMatchObject({ met: 6, total: 10 });
  });
  it('no essentials row when only the water or food target lines are unmet', () => {
    const items = [
      { ...testPreset.essentials[0]!, id: 'water', rule: { kind: 'waterTarget' as const } },
      { ...testPreset.essentials[0]!, id: 'food', rule: { kind: 'foodTarget' as const } },
    ];
    const statuses = essentialsStatus(items, sampleHousehold, [], [], sample);
    expect(statuses.every((s) => !s.met)).toBe(true);
    const rows = gapList({ readiness: sample, essentials: statuses, categories: sampleCategories, products: sampleProductsForTestPreset, batches: sampleBatches, today: SAMPLE_TODAY });
    expect(rows.some((g) => g.kind === 'essentials')).toBe(false);
  });
  it('pet food row appears when dog food is short; no gaps when everything is met', () => {
    const low = sampleProductsForTestPreset.map((p) => (p.id === 'p_racao' ? { ...p, massG: 750 } : p));
    const r = computeReadiness(input({ products: low }));
    const rows = gapList({ readiness: r, essentials: [], categories: sampleCategories, products: low, batches: sampleBatches, today: SAMPLE_TODAY });
    expect(rows.find((g) => g.kind === 'petFood')).toEqual({ kind: 'petFood', petType: 'dog', short: 1000 });
    const full = { ...sample, water: { ...sample.water, met: true }, food: { ...sample.food, met: true }, petFood: [], notCounted: [] };
    expect(gapList({ readiness: full, essentials: [], categories: sampleCategories, products: [], batches: [], today: SAMPLE_TODAY })).toEqual([]);
  });
  it('water example is omitted when there is no standard water product', () => {
    const rows = gapList({ readiness: sample, essentials: [], categories: sampleCategories, products: [sampleProductsForTestPreset[0]!], batches: sampleBatches, today: SAMPLE_TODAY });
    expect(rows[0]).toEqual({ kind: 'water', short: 17500, example: null });
  });
  it('food extra days is at least 1 and rounds', () => {
    const big = { ...sample, food: { ...sample.food, short: 20000, perDay: 5400 } };
    const rows = gapList({ readiness: big, essentials: [], categories: sampleCategories, products: [], batches: [], today: SAMPLE_TODAY });
    expect(rows.find((g) => g.kind === 'food')).toMatchObject({ extraDays: 4 });
    const small = { ...sample, food: { ...sample.food, short: 10, perDay: 5400 } };
    expect(gapList({ readiness: small, essentials: [], categories: sampleCategories, products: [], batches: [], today: SAMPLE_TODAY }).find((g) => g.kind === 'food')).toMatchObject({ extraDays: 1 });
  });
  it('water example skips tombstoned products, non-water categories and empty stock', () => {
    const products = [
      { ...sampleProductsForTestPreset[1]!, deletedAt: 'x' },
      { ...sampleProductsForTestPreset[2]!, categoryId: 'cat_food' },
      sampleProductsForTestPreset[3]!,
    ];
    const batches = sampleBatches.filter((b) => b.productId !== 'p_agua5');
    const rows = gapList({ readiness: sample, essentials: [], categories: sampleCategories, products, batches, today: SAMPLE_TODAY });
    expect(rows[0]).toMatchObject({ example: null });
  });
});
