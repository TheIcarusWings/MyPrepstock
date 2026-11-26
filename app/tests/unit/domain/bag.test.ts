// SPDX-License-Identifier: GPL-3.0-only
// Go-bag domain (docs/design/go-bag.md G 3, G 4): every worked example B1–B20 and C1–C6 is a named
// test, plus the G 11 extras (unit boundaries, household changes, ties, expired stock, no checklist,
// two bags) and the property tests.
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  atHomeScope,
  bagDays,
  bagKitStatus,
  bagNeeds,
  bagPeople,
  bagUnit,
  batchesInBag,
  computeBagReadiness,
  computeHomeReadiness,
  countsTowardHomeDefault,
  homeContribution,
  homeCountedBatches,
  hoursCover,
  hoursOfCover,
  isBagLocation,
  liveBags,
  meterNote,
  parseScope,
  scopeBatches,
  scopeParam,
  splitSignature,
  validDashboardScope,
  validListScope,
  type BagInput,
} from '../../../src/domain/bag';
import { essentialsStatus } from '../../../src/domain/essentials';
import { computeReadiness, headlineDays } from '../../../src/domain/readiness';
import { LOCATION_BAG_DEFAULTS, type Batch, type Location, type Pet } from '../../../src/domain/types';
import { liftV1toV2 } from '../../../src/data/migrations/rows';
import { getPreset } from '../../../src/presets';
import { makeBatch, sampleHouseholdData } from '../../fixtures/sample-household';
import { bagBatches, bagLocations, sampleBagData } from '../../fixtures/sample-household-bag';

const PT = getPreset('pt');
const hall = bagLocations.find((l) => l.id === 'loc_go_bag') as Location;

function input(over: Partial<BagInput> = {}): BagInput {
  return { ...sampleBagData, kit: PT.kit, ...over };
}

function withBag(patch: Partial<Location>, locations: Location[] = bagLocations): Location[] {
  return locations.map((l) => (l.id === 'loc_go_bag' ? { ...l, ...patch } : l));
}

const carKit: Location = {
  ...hall,
  id: 'loc_car',
  nameKey: null,
  name: 'Car kit',
  sortOrder: 4,
  ...LOCATION_BAG_DEFAULTS,
  isBag: true,
  bagType: 'car',
  people: { adults: 2, children: 0 },
  countsTowardHome: countsTowardHomeDefault('car'),
};

describe('G 4 Hall bag (fixture B)', () => {
  const r = computeBagReadiness(hall, input());

  it('B1 water a day: 3 × 3,000 = 9,000 ml', () => {
    expect(r.water.perDay).toBe(9000);
  });
  it('B2 water target: ceil(9,000 × 72 / 24) = 27,000 ml', () => {
    expect(r.water.target).toBe(27000);
  });
  it('B3 food a day 5,400 kcal; target 16,200 kcal', () => {
    expect(r.food.perDay).toBe(5400);
    expect(r.food.target).toBe(16200);
  });
  it('B4 water stock: 6 × 500 = 3,000 ml', () => {
    expect(r.water.stock).toBe(3000);
  });
  it('B5 water hours: floor(3,000 × 24 / 9,000) = 8', () => {
    expect(r.water.hours).toBe(8);
  });
  it('B6 food stock: 12 × 225 = 2,700 kcal', () => {
    expect(r.food.stock).toBe(2700);
  });
  it('B7 food hours: floor(2,700 × 24 / 5,400) = 12', () => {
    expect(r.food.hours).toBe(12);
  });
  it('B8 bag readiness: 8 of 72 hours, water limits', () => {
    expect(r.coverHours).toBe(8);
    expect(r.targetHours).toBe(72);
    expect(r.limiting).toEqual(['water']);
    expect(r.unit).toBe('hours');
  });
  it('B9 shorts: 24 L and 13,500 kcal', () => {
    expect(r.water.short).toBe(24000);
    expect(r.food.short).toBe(13500);
  });
  it('B10 meter fills', () => {
    expect(r.water.stock / r.water.target).toBeCloseTo(0.1111, 4);
    expect(r.food.stock / r.food.target).toBeCloseTo(0.16667, 4);
    expect((r.coverHours ?? 0) / r.targetHours).toBeCloseTo(0.1111, 4);
  });
  it('B11 adding 6 × 0.5 L (merged into the bag batch): water 16 h, bag 8 → 12 h, food limits', () => {
    const batches = bagBatches.map((b) => (b.id === 'b_agua05_bag' ? { ...b, quantity: 12 } : b));
    const after = computeBagReadiness(hall, input({ batches }));
    expect(after.water.stock).toBe(6000);
    expect(after.water.hours).toBe(16);
    expect(after.coverHours).toBe(12);
    expect(after.limiting).toEqual(['food']);
  });
  it('B12 home water after B11: 55.5 L, 5.2 → 5.5 days', () => {
    const before = computeHomeReadiness({ ...sampleBagData });
    const batches = bagBatches.map((b) => (b.id === 'b_agua05_bag' ? { ...b, quantity: 12 } : b));
    const after = computeHomeReadiness({ ...sampleBagData, batches });
    expect(before.water.days).toBe(5.2);
    expect(after.water.stock).toBe(55500);
    expect(after.water.days).toBe(5.5);
  });
  it('B13 kit 3 of 11, missing in kit order', () => {
    expect(r.kit?.met).toBe(3);
    expect(r.kit?.total).toBe(11);
    const missing = (r.kit?.statuses ?? []).filter((s) => !s.met).map((s) => s.item.id);
    expect(missing).toEqual(['medication', 'hygiene', 'clothes', 'radio', 'whistle', 'powerBank', 'contacts', 'cash']);
    const clothes = r.kit?.statuses.find((s) => s.item.id === 'clothes');
    expect(clothes).toMatchObject({ needed: 3, have: 0 });
    const packed = (r.kit?.statuses ?? []).filter((s) => s.met).map((s) => s.item.id);
    expect(packed).toEqual(['firstAidKit', 'torch', 'documents']);
  });
  it('B14 weight packed: about 3.6 kg, 4 items have no weight', () => {
    expect(r.weight.packedG).toBe(3600);
    expect(r.weight.packedWaterG).toBe(3000);
    expect([...r.weight.unknownProducts].sort()).toEqual(['p_copias', 'p_kit', 'p_lanterna', 'p_pilhas']);
  });
  it('B15 weight full: 27,600 g; 13.8 kg per adult > 10 kg, so the split suggestion shows (owner decision)', () => {
    expect(r.weight.fullG).toBe(27600);
    expect(r.weight.perAdultG).toBe(13800);
    expect(r.weight.suggestSplit).toBe(true);
  });
  it('B16 same bag at 7 days: split shown, unit days, 0 days headline, rows 0.3 and 0.5 days', () => {
    const week = { ...hall, targetHours: 168 };
    const w = computeBagReadiness(week, input());
    expect(w.water.target).toBe(63000);
    expect(w.weight.fullG).toBe(63600);
    expect(w.weight.suggestSplit).toBe(true);
    expect(w.unit).toBe('days');
    expect(Math.floor((w.coverHours ?? 0) / 24)).toBe(0);
    expect(bagDays(w.water.stock, w.water.perDay)).toBe(0.3);
    expect(bagDays(w.food.stock, w.food.perDay)).toBe(0.5);
  });
  it('B17 include pets: water 10,000 a day → 30 L, 7 h; dog food 750 g target, 0 h; dog food limits', () => {
    const p = computeBagReadiness({ ...hall, includePets: true }, input());
    expect(p.water.perDay).toBe(10000);
    expect(p.water.target).toBe(30000);
    expect(p.water.hours).toBe(7);
    expect(p.petFood).toEqual([{ petType: 'dog', cover: expect.objectContaining({ target: 750, stock: 0, hours: 0 }) }]);
    expect(p.coverHours).toBe(0);
    expect(p.limiting).toEqual([{ petFood: 'dog' }]);
  });
  it('B18 home with the bag counting: 52.5 L / 5.2 days, 32,480 kcal / 6.0 days, headline 5; meter notes', () => {
    const home = computeHomeReadiness({ ...sampleBagData });
    expect(home.water.stock).toBe(52500);
    expect(home.water.days).toBe(5.2);
    expect(home.food.stock).toBe(32480);
    expect(home.food.days).toBe(6);
    expect(headlineDays(home.coverDays)).toBe(5);
    const contributions = homeContribution(bagLocations, sampleBagData);
    expect(meterNote(contributions, 'water')).toEqual({ amount: 3000, bags: 1, bagId: 'loc_go_bag' });
    expect(meterNote(contributions, 'food')).toEqual({ amount: 2700, bags: 1, bagId: 'loc_go_bag' });
    expect(meterNote(contributions, { petFood: 'dog' })).toBeNull();
  });
  it('B19 home with countsTowardHome off: 4.9 and 5.5 days, water limits, no note, checklist loses three lines', () => {
    const locations = withBag({ countsTowardHome: false });
    const home = computeHomeReadiness({ ...sampleBagData, locations });
    expect(home.water.days).toBe(4.9);
    expect(home.food.days).toBe(5.5);
    expect(home.coverDays).toBe(4.9);
    expect(home.limiting).toEqual(['water']);
    expect(homeContribution(locations, sampleBagData)).toEqual([]);
    const homeBatches = homeCountedBatches(bagBatches, locations);
    const statuses = essentialsStatus(PT.essentials, sampleBagData.household, sampleBagData.products, homeBatches, home);
    for (const id of ['firstAidKit', 'torch', 'documents']) {
      expect(statuses.find((s) => s.item.id === id)).toMatchObject({ have: 0, needed: 1, met: false });
    }
  });
  it('B20 upgrade of Appendix A: lifted Go-bag is a bag that counts; home readiness identical', () => {
    const v1Locations = sampleHouseholdData.locations.map(stripBagFields);
    const lifted = liftV1toV2({ locations: v1Locations } as never).locations;
    expect(lifted.find((l) => l.id === 'loc_go_bag')).toMatchObject({ isBag: true, countsTowardHome: true });
    const before = computeReadiness(sampleHouseholdData);
    const after = computeHomeReadiness({ ...sampleHouseholdData, locations: lifted });
    expect(after).toEqual(before);
    expect(before.water.days).toBe(5.2);
    expect(before.food.days).toBe(6);
    expect(before.petFood[0]?.cover.days).toBe(12);
    expect(headlineDays(after.coverDays)).toBe(5);
  });
});

describe('G 4 Car kit', () => {
  const locations = [...bagLocations, carKit];
  it('C1 type car: countsTowardHome defaults off', () => {
    expect(countsTowardHomeDefault('car')).toBe(false);
    expect(countsTowardHomeDefault('home')).toBe(true);
    expect(carKit.countsTowardHome).toBe(false);
  });
  it('C2 targets: 18 L water, 12,000 kcal, kit 0 of 11', () => {
    const r = computeBagReadiness(carKit, input());
    expect(r.water.target).toBe(18000);
    expect(r.food.target).toBe(12000);
    expect(r.kit).toMatchObject({ met: 0, total: 11 });
  });
  it('C3 empty: isEmpty, 0 hours covered', () => {
    const r = computeBagReadiness(carKit, input());
    expect(r.isEmpty).toBe(true);
    expect(r.coverHours).toBe(0);
  });
  it('C4 weight: packed 0, full 18,000 g ≤ 20,000, no suggestion', () => {
    const r = computeBagReadiness(carKit, input());
    expect(r.weight.packedG).toBe(0);
    expect(r.weight.fullG).toBe(18000);
    expect(r.weight.suggestSplit).toBe(false);
  });
  it('C5 switching the type to home sets countsTowardHome on (the user can switch it off again)', () => {
    const asHome = { ...carKit, bagType: 'home' as const, countsTowardHome: countsTowardHomeDefault('home') };
    expect(asHome.countsTowardHome).toBe(true);
    const off = { ...asHome, countsTowardHome: false };
    expect(off.countsTowardHome).toBe(false);
  });
  it('C6 a first-aid kit in the car kit: car kit line met, home checklist unchanged', () => {
    const batches: Batch[] = [...bagBatches, makeBatch('b_kit2', { productId: 'p_kit', locationId: 'loc_car', quantity: 1 })];
    const r = computeBagReadiness(carKit, input({ batches }));
    expect(r.kit?.statuses.find((s) => s.item.id === 'firstAidKit')).toMatchObject({ have: 1, needed: 1, met: true });
    const home = computeHomeReadiness({ ...sampleBagData, locations, batches });
    const statuses = essentialsStatus(PT.essentials, sampleBagData.household, sampleBagData.products, homeCountedBatches(batches, locations), home);
    expect(statuses.find((s) => s.item.id === 'firstAidKit')).toMatchObject({ have: 1 });
  });
});

describe('G 11 extras', () => {
  it('bagUnit boundaries: 167 hours, 168 days, 180 hours', () => {
    expect(bagUnit(167)).toBe('hours');
    expect(bagUnit(168)).toBe('days');
    expect(bagUnit(180)).toBe('hours');
    expect(bagUnit(72)).toBe('hours');
  });
  it('people = null follows a household change: 2 + 1 → 3 + 1 gives 36 L', () => {
    const r = computeBagReadiness(hall, input({ household: { adults: 3, children: 1 } }));
    expect(r.people).toEqual({ adults: 3, children: 1 });
    expect(r.water.target).toBe(36000);
  });
  it('limiting ties name water then food', () => {
    // 3,000 ml for 9,000 a day = 8 h; food 1,800 kcal for 5,400 a day = 8 h.
    const products = sampleBagData.products.map((p) => (p.id === 'p_barras_energ' ? { ...p, kcalPerUnit: 150 } : p));
    const r = computeBagReadiness(hall, input({ products }));
    expect(r.food.hours).toBe(8);
    expect(r.limiting).toEqual(['water', 'food']);
  });
  it('an expired bag batch is not counted and is listed, but still weighs', () => {
    const r = computeBagReadiness(hall, input({ today: '2026-12-21' }));
    expect(r.food.stock).toBe(0);
    expect(r.notCounted).toContainEqual({ productId: 'p_barras_energ', role: 'food', reason: 'expired' });
    expect(r.weight.packedG).toBe(3600);
  });
  it("checklist 'none' gives kit null", () => {
    expect(computeBagReadiness({ ...hall, checklist: 'none' }, input()).kit).toBeNull();
    expect(bagKitStatus({ ...hall, checklist: 'none' }, PT.kit, sampleBagData.household, [], [])).toBeNull();
  });
  it('homeContribution with two bags: "in 2 bags"', () => {
    const second: Location = { ...carKit, id: 'loc_bag2', name: 'Bag 2', bagType: 'home', countsTowardHome: true };
    const locations = [...bagLocations, second];
    const batches = [...bagBatches, makeBatch('b_w2', { productId: 'p_agua05', locationId: 'loc_bag2', quantity: 3, expiryDate: '2027-05-31', expiryPrecision: 'month' })];
    const note = meterNote(homeContribution(locations, { ...sampleBagData, batches }), 'water');
    expect(note).toEqual({ amount: 4500, bags: 2, bagId: null });
  });
  it('a car kit is never mentioned at home', () => {
    const locations = [...bagLocations, carKit];
    const batches = [...bagBatches, makeBatch('b_w3', { productId: 'p_agua05', locationId: 'loc_car', quantity: 2, expiryDate: '2027-05-31', expiryPrecision: 'month' })];
    expect(homeContribution(locations, { ...sampleBagData, batches }).map((c) => c.bagId)).toEqual(['loc_go_bag']);
  });
  it('the split suggestion never shows for a one-person bag, and follows adults', () => {
    const solo = { ...hall, people: { adults: 1, children: 0 }, targetHours: 168 };
    expect(computeBagReadiness(solo, input()).weight.suggestSplit).toBe(false);
    const oneAdultOneChild = { ...hall, people: { adults: 1, children: 1 } };
    const w = computeBagReadiness(oneAdultOneChild, input()).weight;
    expect(w.fullG).toBe(600 + 18000);
    expect(w.suggestSplit).toBe(true);
    const kidsOnly = { ...hall, people: { adults: 0, children: 2 } };
    expect(computeBagReadiness(kidsOnly, input()).weight.suggestSplit).toBe(false);
  });
  it('split signature changes with people and target, and with the household when the bag is for everyone', () => {
    const s0 = splitSignature(hall, sampleBagData.household);
    expect(splitSignature({ ...hall, targetHours: 168 }, sampleBagData.household)).not.toBe(s0);
    expect(splitSignature({ ...hall, people: { adults: 2, children: 0 } }, sampleBagData.household)).not.toBe(s0);
    expect(splitSignature(hall, { adults: 3, children: 1 })).not.toBe(s0);
    expect(splitSignature({ ...hall }, sampleBagData.household)).toBe(s0);
  });
  it('pets are only in the bag needs when included', () => {
    const pets: Pet[] = sampleBagData.pets;
    expect(bagNeeds(hall, sampleBagData.household, pets, sampleBagData.settings).pets).toEqual([]);
    expect(bagNeeds({ ...hall, includePets: true }, sampleBagData.household, pets, sampleBagData.settings).petFoodPerDayG).toEqual({ dog: 250 });
    expect(computeBagReadiness(hall, input()).petFood).toEqual([]);
  });
  it('scopes: all, at home (no bag items), one bag; validity fallbacks', () => {
    expect(scopeBatches({ kind: 'all' }, bagBatches, bagLocations)).toHaveLength(27);
    expect(scopeBatches({ kind: 'home' }, bagBatches, bagLocations)).toHaveLength(21);
    expect(scopeBatches({ kind: 'bag', bagId: 'loc_go_bag' }, bagBatches, bagLocations)).toHaveLength(6);
    expect(atHomeScope(bagBatches, withBag({ countsTowardHome: true }))).toHaveLength(21);
    expect(batchesInBag(bagBatches, 'loc_go_bag')).toHaveLength(6);
    expect(validListScope({ kind: 'bag', bagId: 'gone' }, bagLocations)).toEqual({ kind: 'all' });
    expect(validListScope({ kind: 'home' }, sampleHouseholdData.locations)).toEqual({ kind: 'all' });
    expect(validDashboardScope({ kind: 'bag', bagId: 'gone' }, bagLocations)).toEqual({ kind: 'home' });
    expect(parseScope('bag:loc_go_bag')).toEqual({ kind: 'bag', bagId: 'loc_go_bag' });
    expect(parseScope('nonsense')).toBeNull();
    expect(scopeParam({ kind: 'bag', bagId: 'x' })).toBe('bag:x');
  });
  it('liveBags and isBagLocation ignore tombstones and plain locations', () => {
    const deleted = { ...carKit, deletedAt: '2026-11-25T00:00:00.000Z' };
    expect(liveBags([...bagLocations, deleted]).map((b) => b.id)).toEqual(['loc_go_bag']);
    expect(isBagLocation(deleted)).toBe(false);
    expect(isBagLocation(undefined)).toBe(false);
  });
  it('bagPeople: own counts, else the household', () => {
    expect(bagPeople({ people: null }, { adults: 2, children: 1 })).toEqual({ adults: 2, children: 1 });
    expect(bagPeople({ people: { adults: 1, children: 0 } }, { adults: 2, children: 1 })).toEqual({ adults: 1, children: 0 });
  });
});

function stripBagFields(l: Location) {
  const { isBag, bagType, keptIn, targetHours, people, includePets, countsTowardHome, checklist, ...rest } = l;
  void [isBag, bagType, keptIn, targetHours, people, includePets, countsTowardHome, checklist];
  return rest;
}

describe('G 11 property tests', () => {
  it('hoursOfCover never rounds up', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 10_000_000 }), fc.integer({ min: 1, max: 1_000_000 }), (stock, perDay) => {
        const h = hoursOfCover(stock, perDay) as number;
        return h * perDay <= stock * 24 && stock * 24 < (h + 1) * perDay;
      }),
    );
  });

  it('bag readiness is monotone in each stock', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 40 }), fc.integer({ min: 0, max: 40 }), fc.integer({ min: 1, max: 40 }), fc.integer({ min: 0, max: 40 }), (w, dw, f, df) => {
        const make = (water: number, food: number) =>
          computeBagReadiness(hall, input({ batches: bagBatches.map((b) => (b.id === 'b_agua05_bag' ? { ...b, quantity: water } : b.id === 'b_barras_energ' ? { ...b, quantity: food } : b)) }));
        const a = make(w, f);
        const b = make(w + dw, f);
        const c = make(w, f + df);
        return (b.coverHours ?? 0) >= (a.coverHours ?? 0) && (c.coverHours ?? 0) >= (a.coverHours ?? 0) && (b.water.hours ?? 0) >= (a.water.hours ?? 0);
      }),
    );
  });

  const batchArb = fc.record({
    loc: fc.constantFrom('loc_pantry', 'loc_garage', 'loc_go_bag', 'loc_bathroom', 'loc_car'),
    product: fc.constantFrom('p_agua05', 'p_agua15', 'p_atum', 'p_barras_energ', 'p_racao', 'p_kit', 'p_jerrican'),
    quantity: fc.integer({ min: 1, max: 30 }),
    expiry: fc.constantFrom<string | null>(null, '2026-11-01', '2027-06-30'),
  });
  const batchesArb = fc.array(batchArb, { maxLength: 25 }).map((rows) =>
    rows.map((r, i) =>
      makeBatch(`b${i}`, {
        productId: r.product,
        locationId: r.loc,
        quantity: r.quantity,
        expiryDate: r.product === 'p_jerrican' ? null : r.expiry,
        expiryPrecision: r.product === 'p_jerrican' || r.expiry === null ? 'none' : 'month',
        filledOn: r.product === 'p_jerrican' ? '2026-10-01' : null,
      }),
    ),
  );

  it('with every bag counting, computeHomeReadiness equals the v1 computeReadiness on all batches', () => {
    const locations = [...bagLocations, { ...carKit, countsTowardHome: true }];
    fc.assert(
      fc.property(batchesArb, (batches) => {
        const base = { ...sampleBagData, locations, batches };
        expect(computeHomeReadiness(base)).toEqual(computeReadiness(base));
      }),
    );
  });

  it('with bags not counting, home stock plus each non-counting bag stock is the total stock', () => {
    const locations = [...withBag({ countsTowardHome: false }), carKit];
    fc.assert(
      fc.property(batchesArb, (batches) => {
        const base = { ...sampleBagData, locations, batches };
        const total = computeReadiness(base);
        const home = computeHomeReadiness(base);
        const bags = liveBags(locations).map((bag) => computeBagReadiness({ ...bag, includePets: true }, { ...base, kit: [] }));
        const water = home.water.stock + bags.reduce((s, b) => s + b.water.stock, 0);
        const food = home.food.stock + bags.reduce((s, b) => s + b.food.stock, 0);
        return water === total.water.stock && food === total.food.stock;
      }),
    );
  });

  it('fullG ≥ packedG, and known + unknown products are the products with a live batch in the bag', () => {
    fc.assert(
      fc.property(batchesArb, fc.integer({ min: 1, max: 720 }), (batches, targetHours) => {
        const r = computeBagReadiness({ ...hall, targetHours }, input({ batches }));
        const inBag = new Set(batches.filter((b) => b.locationId === hall.id).map((b) => b.productId));
        const listed = [...r.weight.knownProducts, ...r.weight.unknownProducts].sort();
        return r.weight.fullG >= r.weight.packedG && JSON.stringify(listed) === JSON.stringify([...inBag].sort());
      }),
    );
  });

  it('hoursCover target and short agree', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 100_000 }), fc.integer({ min: 0, max: 50_000 }), fc.integer({ min: 1, max: 720 }), (stock, perDay, hours) => {
        const c = hoursCover(stock, perDay, hours);
        return c.short === Math.max(0, c.target - stock) && c.met === stock >= c.target && c.target * 24 >= perDay * hours;
      }),
    );
  });

  it('liftV1toV2 is idempotent and never drops a row', () => {
    const locArb = fc.record({
      id: fc.constantFrom('loc_go_bag', 'loc_pantry', 'x1', 'x2'),
      nameKey: fc.constantFrom<string | null>('goBag', 'pantry', null),
      deleted: fc.boolean(),
    });
    fc.assert(
      fc.property(fc.array(locArb, { maxLength: 8 }), (rows) => {
        const locations = rows.map((r, i) => ({
          id: `${r.id}-${i}`.replace(/-\d+$/, i === 0 ? '' : `-${i}`),
          nameKey: r.nameKey,
          name: r.nameKey === null ? 'Named' : null,
          sortOrder: i,
          createdAt: '1970-01-01T00:00:00.000Z',
          updatedAt: '1970-01-01T00:00:00.000Z',
          deletedAt: r.deleted ? '2026-01-01T00:00:00.000Z' : null,
        }));
        const once = liftV1toV2({ locations } as never);
        const twice = liftV1toV2(once);
        return once.locations.length === locations.length && JSON.stringify(once) === JSON.stringify(twice);
      }),
    );
  });
});
