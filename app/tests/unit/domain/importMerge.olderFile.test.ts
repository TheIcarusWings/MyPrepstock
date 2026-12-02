// SPDX-License-Identifier: GPL-3.0-only
// A file written by an older schema version (owner decision, 27 Nov 2026; docs/architecture.md I5):
// the fields it predates keep this phone's value, every other field follows the conflict rule. Bag
// fields came in version 2, the label-check fields in version 3; a version 3 file is unchanged.
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.
import { describe, expect, it } from 'vitest';
import { liftLocationV1toV2, liftProductV2toV3 } from '../../../src/data/migrations/rows';
import {
  FIELDS_SINCE,
  buildImportPlan,
  classifyImport,
  fieldsNewerThan,
  type ImportData,
  type MergePlan,
} from '../../../src/domain/importMerge';
import type { ConflictRule, Location, Product } from '../../../src/domain/types';
import { makeBatch, makeProduct, sampleCategories, sampleLocations, sampleSettings } from '../../fixtures/sample-household';

const T0 = '2026-09-01T00:00:00.000Z';
const T1 = '2026-10-01T00:00:00.000Z'; // the local rows
const T2 = '2026-11-01T00:00:00.000Z'; // the file, later

const onboarded = [{ ...sampleSettings, onboardingCompletedAt: T0 }];
const locs = (patch: (l: Location) => Location = (l) => l): Location[] =>
  structuredClone(sampleLocations).map((l) => patch({ ...l, updatedAt: T1 }));

const data = (over: Partial<ImportData> = {}): ImportData => ({
  household: [],
  pets: [],
  settings: [],
  categories: structuredClone(sampleCategories),
  locations: locs(),
  products: [],
  batches: [],
  stockEvents: [],
  kitReviews: [],
  labelCorrections: [],
  shoppingItems: [],
  ...over,
});

let n = 0;
const newId = () => `new-${(n += 1)}`;
const ctx = { fileName: 'old.json', createdAt: T2 };

function plan(rule: ConflictRule, local: ImportData, file: ImportData, schemaVersion?: number) {
  const p = buildImportPlan({ kind: 'json', data: file, schemaVersion }, local, rule, newId);
  if (p.mode !== 'merge') throw new Error('expected merge');
  return p;
}
const writes = (p: Extract<MergePlan, { mode: 'merge' }>, table: 'locations' | 'products') =>
  p.writes.filter((w) => w.table === table);

/** The local Go bag: configured as a bag with its own settings. */
const localBag = (l: Location): Location =>
  l.id === 'loc_go_bag'
    ? { ...l, isBag: true, keptIn: 'Hall', targetHours: 48, people: { adults: 1, children: 0 }, countsTowardHome: false, checklist: 'none' }
    : l;

/** The same location as a version 1 file has it, renamed later on another phone, then lifted. */
function v1GoBag(): Location[] {
  return locs().map((l) => {
    if (l.id !== 'loc_go_bag') return l;
    const { id, createdAt } = l;
    // A renamed seeded bag is no longer lifted to a bag (G 2.3): the lift says `isBag: false`.
    return liftLocationV1toV2({ id, nameKey: null, name: 'Mochila', sortOrder: 7, createdAt, updatedAt: T2, deletedAt: null });
  });
}

/** A product here whose label was checked: the net mass, the check date, a kept flag. */
const checked = makeProduct('p1', {
  name: 'Atum', categoryId: 'cat_food', unit: 'can', massG: 120, kcalPerUnit: 200,
  sizeSource: 'label', energySource: 'label', massKind: 'drained', checkedAt: T1, dismissedFlags: ['sizeOutlier'],
  createdAt: T0, updatedAt: T1,
});

/** The same product in a version 2 file, edited later on another phone (name and size), then lifted. */
function v2Product(over: Partial<Product> = {}): Product {
  const { sizeSource: _s, energySource: _e, massKind: _m, checkedAt: _c, dismissedFlags: _d, ...v2 } = checked;
  void [_s, _e, _m, _c, _d];
  return liftProductV2toV3({ ...v2, name: 'Atum em azeite', massG: 160, updatedAt: T2, ...over }, 'unknown');
}

describe('FIELDS_SINCE', () => {
  it('lists the bag fields under version 2 and the label-check fields under version 3', () => {
    expect(FIELDS_SINCE[2]?.locations).toContain('isBag');
    expect(FIELDS_SINCE[3]?.products).toEqual(['sizeSource', 'energySource', 'massKind', 'checkedAt', 'dismissedFlags']);
    expect([...fieldsNewerThan('locations', 1)]).toContain('targetHours');
    expect(fieldsNewerThan('locations', 2).size).toBe(0);
    expect(fieldsNewerThan('products', 2).has('checkedAt')).toBe(true);
    expect(fieldsNewerThan('products', 3).size).toBe(0);
    expect(fieldsNewerThan('products', undefined).size).toBe(0);
  });
});

describe('a version 1 file newer than a bag here', () => {
  const local = data({ settings: onboarded, locations: locs(localBag) });
  const file = data({ locations: v1GoBag() });

  it('Keep newest: the bag stays a bag with its settings; name and order come from the file', () => {
    const w = writes(plan('keepNewest', local, file, 1), 'locations');
    expect(w).toHaveLength(1);
    expect(w[0]?.record).toEqual({
      ...(locs(localBag).find((l) => l.id === 'loc_go_bag') as Location),
      nameKey: null,
      name: 'Mochila',
      sortOrder: 7,
      updatedAt: T2,
    });
  });

  it('the preview does not say the bag settings come from the file, and says they are kept', () => {
    const p = classifyImport({ kind: 'json', data: file, schemaVersion: 1 }, local, ctx);
    expect(p.bagSettings).toBeUndefined();
    expect(p.keepsNewerFields).toBe(true);
  });

  it('only the bag fields differ: nothing to write and no line', () => {
    const plain = (l: Location): Location => {
      const { isBag: _1, bagType: _2, keptIn: _3, targetHours: _4, people: _5, includePets: _6, countsTowardHome: _7, checklist: _8, ...v1 } = l;
      void [_1, _2, _3, _4, _5, _6, _7, _8];
      return liftLocationV1toV2({ ...v1, updatedAt: T2 });
    };
    const v1Same = data({ locations: locs(localBag).map(plain) });
    expect(writes(plan('keepNewest', local, v1Same, 1), 'locations')).toEqual([]);
    expect(classifyImport({ kind: 'json', data: v1Same, schemaVersion: 1 }, local, ctx).keepsNewerFields).toBeUndefined();
  });

  it('Keep both: the local row is kept, as before', () => {
    expect(writes(plan('keepBoth', local, file, 1), 'locations')).toEqual([]);
  });

  it('a version 2 file newer than the bag applies its bag fields as usual', () => {
    const v2 = data({ locations: locs((l) => (l.id === 'loc_go_bag' ? { ...localBag(l), targetHours: 168, updatedAt: T2 } : l)) });
    expect(writes(plan('keepNewest', local, v2, 2), 'locations')[0]?.record).toMatchObject({ id: 'loc_go_bag', targetHours: 168, keptIn: 'Hall' });
    const p = classifyImport({ kind: 'json', data: v2, schemaVersion: 2 }, local, ctx);
    expect(p.bagSettings).toEqual([{ locationId: 'loc_go_bag', name: null, nameKey: 'goBag' }]);
    expect(p.keepsNewerFields).toBeUndefined();
  });
});

describe('a version 2 file newer than a checked product here', () => {
  const local = data({ settings: onboarded, products: [checked] });
  const file = data({ products: [v2Product()] });

  it('Keep newest: the label-check fields stay; the version 2 fields come from the file', () => {
    const w = writes(plan('keepNewest', local, file, 2), 'products');
    expect(w).toHaveLength(1);
    expect(w[0]?.record).toEqual({ ...checked, name: 'Atum em azeite', massG: 160 });
  });

  it('a kept value that no longer fits the file’s numbers falls back to the file’s (§5.1 invariants)', () => {
    const noSize = data({ products: [v2Product({ massG: null, kcalPerUnit: null })] });
    const record = writes(plan('keepNewest', local, noSize, 2), 'products')[0]?.record as Product;
    expect(record).toMatchObject({ massG: null, sizeSource: null, massKind: null, energySource: null, checkedAt: T1, dismissedFlags: ['sizeOutlier'] });
  });

  it('the preview counts a details conflict and says the label checks are kept', () => {
    const p = classifyImport({ kind: 'json', data: file, schemaVersion: 2 }, local, ctx);
    expect(p.conflicts).toEqual([{ productId: 'p1', name: 'Atum', reason: 'details' }]);
    expect(p.keepsNewerFields).toBe(true);
  });

  it('the same row in a version 2 file is unchanged: fields the file predates are no difference', () => {
    const same = data({ products: [v2Product({ name: checked.name, massG: checked.massG, updatedAt: checked.updatedAt })] });
    const p = classifyImport({ kind: 'json', data: same, schemaVersion: 2 }, local, ctx);
    expect(p.unchanged).toHaveLength(1);
    expect(p.conflicts).toEqual([]);
    expect(p.keepsNewerFields).toBeUndefined();
  });

  it('Keep both: the local product is kept', () => {
    expect(writes(plan('keepBoth', local, file, 2), 'products')).toEqual([]);
  });

  it('a product deleted here comes back with its own label-check fields, in both rules', () => {
    const gone = { ...checked, deletedAt: '2026-10-15T00:00:00.000Z', updatedAt: '2026-10-15T00:00:00.000Z' };
    const deletedHere = data({ settings: onboarded, products: [gone] });
    for (const rule of ['keepNewest', 'keepBoth'] as const) {
      const record = writes(plan(rule, deletedHere, file, 2), 'products')[0]?.record;
      expect(record).toMatchObject({ id: 'p1', deletedAt: null, name: 'Atum em azeite', massKind: 'drained', checkedAt: T1, sizeSource: 'label' });
    }
  });
});

describe('a version 3 file', () => {
  it('behaves as before: the later row wins whole, label-check and bag fields included', () => {
    const local = data({ settings: onboarded, locations: locs(localBag), products: [checked] });
    const newer = { ...checked, name: 'Atum em azeite', massKind: null, checkedAt: null, dismissedFlags: [], updatedAt: T2 };
    const plainBag = locs((l) => (l.id === 'loc_go_bag' ? { ...l, name: 'Mochila', nameKey: null, updatedAt: T2 } : l));
    const file = data({ locations: plainBag, products: [newer] });
    for (const version of [3, undefined]) {
      const p = plan('keepNewest', local, file, version);
      expect(writes(p, 'products')[0]?.record).toEqual({ ...newer, updatedAt: checked.updatedAt });
      expect(writes(p, 'locations')[0]?.record).toMatchObject({ id: 'loc_go_bag', isBag: false, keptIn: null, targetHours: 72 });
      const preview = classifyImport({ kind: 'json', data: file, schemaVersion: version }, local, ctx);
      expect(preview.bagSettings).toHaveLength(1);
      expect(preview.keepsNewerFields).toBeUndefined();
    }
  });
});

describe('a row that exists only in the file', () => {
  it('is inserted with the lifted defaults, as before', () => {
    const fresh = v2Product({ id: 'p9', name: 'Feijão', barcode: null });
    const car = liftLocationV1toV2({ id: 'loc_car', nameKey: null, name: 'Carro', sortOrder: 9, createdAt: T0, updatedAt: T2, deletedAt: null });
    const file = data({
      locations: [...locs(), car],
      products: [fresh],
      batches: [makeBatch('b9', { productId: 'p9', locationId: 'loc_car', quantity: 2 })],
    });
    for (const rule of ['keepNewest', 'keepBoth'] as const) {
      const p = plan(rule, data({ settings: onboarded, locations: locs(localBag), products: [checked] }), file, 1);
      expect(writes(p, 'products').map((w) => w.record)).toEqual([fresh]);
      expect(writes(p, 'locations').map((w) => w.record)).toEqual([car]);
    }
  });
});
