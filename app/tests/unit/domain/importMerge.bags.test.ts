// SPDX-License-Identifier: GPL-3.0-only
// Import of locations and their bag settings (docs/design/go-bag.md G 6 rule 4, the I5 rows added
// for schema version 2): each row in both conflict rules, and the preview footer line.
import { describe, expect, it } from 'vitest';
import { buildImportPlan, classifyImport, type ImportData, type MergePlan } from '../../../src/domain/importMerge';
import type { ConflictRule, Location } from '../../../src/domain/types';
import { makeBatch, makeProduct, sampleCategories, sampleLocations, sampleSettings } from '../../fixtures/sample-household';

const T1 = '2026-10-01T00:00:00.000Z'; // the local rows
const T2 = '2026-11-01T00:00:00.000Z'; // later
const T0 = '2026-09-01T00:00:00.000Z'; // earlier

const onboarded = [{ ...sampleSettings, onboardingCompletedAt: T0 }];

const locs = (patch: (l: Location) => Location = (l) => l): Location[] =>
  structuredClone(sampleLocations).map((l) => patch({ ...l, updatedAt: T1 }));

const bag = (over: Partial<Location> = {}) => (l: Location): Location =>
  l.id === 'loc_go_bag' ? { ...l, isBag: true, keptIn: 'Hall', ...over } : l;

const product = makeProduct('p1', { name: 'Arroz', categoryId: 'cat_food', unit: 'pack', massG: 1000, kcalPerUnit: 3500, createdAt: T0, updatedAt: T1 });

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

function plan(rule: ConflictRule, local: ImportData, file: ImportData): Extract<MergePlan, { mode: 'merge' }> {
  const p = buildImportPlan({ kind: 'json', data: file }, local, rule, newId);
  if (p.mode !== 'merge') throw new Error('expected merge');
  return p;
}
const locationWrites = (p: MergePlan) => (p.mode === 'merge' ? p.writes.filter((w) => w.table === 'locations') : []);
const ctx = { fileName: 'x.json', createdAt: T1 };

describe('G 6: locations matched by id', () => {
  const local = data({ settings: onboarded, locations: locs(bag()) });
  const file = data({ locations: locs(bag({ targetHours: 168, countsTowardHome: false, keptIn: 'Car', updatedAt: T2 })) });

  it('Keep newest: the later row wins as a whole (name and every bag field)', () => {
    const writes = locationWrites(plan('keepNewest', local, file));
    expect(writes).toHaveLength(1);
    expect(writes[0]).toMatchObject({ op: 'put', record: { id: 'loc_go_bag', targetHours: 168, countsTowardHome: false, keptIn: 'Car', isBag: true } });
  });

  it('Keep newest: an older imported row changes nothing', () => {
    const older = data({ locations: locs(bag({ targetHours: 168, updatedAt: T0 })) });
    expect(locationWrites(plan('keepNewest', local, older))).toEqual([]);
  });

  it('Keep both: the local row is kept', () => {
    expect(locationWrites(plan('keepBoth', local, file))).toEqual([]);
  });

  it('the preview footer names the bag whose settings come from the file', () => {
    const preview = classifyImport({ kind: 'json', data: file }, local, ctx);
    expect(preview.bagSettings).toEqual([{ locationId: 'loc_go_bag', name: null, nameKey: 'goBag' }]);
    const same = classifyImport({ kind: 'json', data: data({ locations: locs(bag({ updatedAt: T2 })) }) }, local, ctx);
    expect(same.bagSettings).toBeUndefined();
  });

  it('a bag flag turned on in the file under Keep newest makes the location a bag here', () => {
    const plain = data({ settings: onboarded });
    const flagged = data({ locations: locs(bag({ updatedAt: T2 })) });
    expect(locationWrites(plan('keepNewest', plain, flagged))[0]?.record).toMatchObject({ id: 'loc_go_bag', isBag: true });
    expect(classifyImport({ kind: 'json', data: flagged }, plain, ctx).bagSettings).toHaveLength(1);
  });
});

describe('G 6: other location rows', () => {
  it('matched by name only (different ids): the local row is kept and batches map to it', () => {
    const local = data({ settings: onboarded, locations: [...locs(), { ...locs()[0] as Location, id: 'loc_mine', nameKey: null, name: 'Mochila', sortOrder: 9, isBag: true }] });
    const theirs: Location = { ...(locs()[0] as Location), id: 'loc_theirs', nameKey: null, name: 'mochila', sortOrder: 9, isBag: true, targetHours: 24, updatedAt: T2 };
    const file = data({ locations: [...locs(), theirs], products: [product], batches: [makeBatch('b1', { productId: 'p1', locationId: 'loc_theirs', quantity: 2 })] });
    for (const rule of ['keepNewest', 'keepBoth'] as const) {
      const p = plan(rule, local, file);
      expect(locationWrites(p)).toEqual([]);
      const b = p.writes.find((w) => w.table === 'batches');
      expect(b?.record).toMatchObject({ locationId: 'loc_mine' });
    }
  });

  it('an imported location with no match is inserted with its bag fields, in both rules', () => {
    const car: Location = { ...(locs()[0] as Location), id: 'loc_car', nameKey: null, name: 'Car kit', sortOrder: 4, isBag: true, bagType: 'car', countsTowardHome: false, people: { adults: 2, children: 0 } };
    const file = data({ locations: [...locs(), car] });
    for (const rule of ['keepNewest', 'keepBoth'] as const) {
      const writes = locationWrites(plan(rule, data({ settings: onboarded }), file));
      expect(writes).toEqual([{ table: 'locations', op: 'put', record: car }]);
    }
  });

  it('an imported tombstone is applied only when later than the local row and the location is empty', () => {
    const local = data({ settings: onboarded, locations: locs(bag()), products: [{ ...product, usualLocationId: 'loc_go_bag' }] });
    const tomb = (deletedAt: string) => data({ locations: locs((l) => (l.id === 'loc_go_bag' ? { ...l, deletedAt, updatedAt: deletedAt } : l)) });
    const p = plan('keepNewest', local, tomb(T2));
    expect(locationWrites(p)).toEqual([{ table: 'locations', op: 'delete', record: expect.objectContaining({ id: 'loc_go_bag' }) }]);
    // The product that kept it as its usual place is cleared, and comes before the delete.
    const clear = p.writes.findIndex((w) => w.table === 'products' && w.record.usualLocationId === null);
    const del = p.writes.findIndex((w) => w.table === 'locations' && w.op === 'delete');
    expect(clear).toBeGreaterThanOrEqual(0);
    expect(clear).toBeLessThan(del);
    expect(locationWrites(plan('keepNewest', local, tomb(T0)))).toEqual([]);
    expect(locationWrites(plan('keepBoth', local, tomb(T2)))).toEqual([]);
  });

  it('an imported tombstone is ignored while a live batch is left in the location', () => {
    const local = data({
      settings: onboarded,
      locations: locs(bag()),
      products: [product],
      batches: [makeBatch('b1', { productId: 'p1', locationId: 'loc_go_bag', quantity: 3, createdAt: T0, updatedAt: T1 })],
    });
    const file = data({ locations: locs((l) => (l.id === 'loc_go_bag' ? { ...l, deletedAt: T2, updatedAt: T2 } : l)) });
    expect(locationWrites(plan('keepNewest', local, file))).toEqual([]);
  });

  it('restore mode replaces the bag fields with the file’s, like every row', () => {
    const file = data({ locations: locs(bag({ targetHours: 24 })) });
    const p = buildImportPlan({ kind: 'json', data: file }, data(), 'keepNewest', newId);
    expect(p.mode).toBe('replaceAll');
    if (p.mode === 'replaceAll') expect(p.data.locations.find((l) => l.id === 'loc_go_bag')).toMatchObject({ isBag: true, targetHours: 24 });
  });

  it('a CSV file never changes location rows', () => {
    const file = data({ locations: locs(bag({ targetHours: 168, updatedAt: T2 })) });
    const p = buildImportPlan({ kind: 'csv', data: file }, data({ settings: onboarded, locations: locs(bag()) }), 'keepNewest', newId);
    expect(p.mode === 'merge' ? p.writes.filter((w) => w.table === 'locations') : []).toEqual([]);
  });
});
