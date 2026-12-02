// SPDX-License-Identifier: GPL-3.0-only
// Import classification and the conflict tables of docs/architecture.md 10.5.3 (I2–I5): one test per
// cell of "Keep newest" and "Keep both", the matching rules of I3 and the fixture counts of T18.
import { describe, expect, it } from 'vitest';
import {
  FIXTURE_CONFLICT_IDS,
  FIXTURE_NEW_NAMES,
  fixtureBackup,
  fixtureDeviceData,
} from '../../fixtures/import/build';
import {
  makeBatch,
  makeProduct,
  sampleCategories,
  sampleLocations,
  sampleSettings,
} from '../../fixtures/sample-household';
import {
  buildImportPlan,
  classifyImport,
  isEmptyDevice,
  type ImportData,
  type MergePlan,
  type MergeWrite,
} from '../../../src/domain/importMerge';
import type { Batch, ConflictRule, Product } from '../../../src/domain/types';

const T0 = '2026-09-01T00:00:00.000Z';
const T1 = '2026-10-01T00:00:00.000Z'; // the local rows
const T2 = '2026-11-01T00:00:00.000Z'; // later than the local rows
const T_OLD = '2026-09-15T00:00:00.000Z'; // earlier than the local rows

const data = (over: Partial<ImportData> = {}): ImportData => ({
  household: [],
  pets: [],
  settings: [],
  categories: structuredClone(sampleCategories),
  locations: structuredClone(sampleLocations),
  products: [],
  batches: [],
  stockEvents: [],
  kitReviews: [],
  labelCorrections: [],
  shoppingItems: [],
  ...over,
});

const product = (over: Partial<Product> = {}): Product =>
  makeProduct('p1', {
    name: 'Arroz',
    categoryId: 'cat_food',
    unit: 'pack',
    massG: 1000,
    kcalPerUnit: 3500,
    createdAt: T0,
    updatedAt: T1,
    ...over,
  });

const batch = (id: string, over: Partial<Batch> = {}): Batch =>
  makeBatch(id, {
    productId: 'p1',
    locationId: 'loc_pantry',
    quantity: 5,
    expiryDate: '2028-04-30',
    expiryPrecision: 'month',
    createdAt: T0,
    updatedAt: T1,
    ...over,
  });

let counter = 0;
const newId = () => `new-${(counter += 1)}`;

function plan(rule: ConflictRule, local: ImportData, file: ImportData, kind: 'json' | 'csv' = 'json'): Extract<MergePlan, { mode: 'merge' }> {
  const result = buildImportPlan({ kind, data: file }, local, rule, newId);
  if (result.mode !== 'merge') throw new Error('expected a merge plan');
  return result;
}

const writesTo = (p: MergePlan, table: MergeWrite['table']) =>
  p.mode === 'merge' ? p.writes.filter((w) => w.table === table) : [];

const ctx = { fileName: 'x.json', createdAt: T1 };

describe('classification (I4)', () => {
  it('the fixture file against the fixture device: Unchanged 17, New 3, Conflicts 2', () => {
    const file = fixtureBackup();
    const preview = classifyImport({ kind: 'json', data: file.data }, fixtureDeviceData(), {
      fileName: 'fixture-backup.json',
      createdAt: file.exportedAt,
    });
    expect(preview.productCount).toBe(22);
    expect(preview.unchanged).toHaveLength(17);
    expect(preview.added.map((p) => p.name)).toEqual([...FIXTURE_NEW_NAMES]);
    expect(preview.conflicts.map((c) => c.productId)).toEqual([...FIXTURE_CONFLICT_IDS]);
    expect(preview.conflicts.every((c) => c.reason === 'quantity')).toBe(true);
    expect(preview.restoresSettings).toBe(false);
  });

  it('is unchanged when only timestamps, needsDetails and suggestionState differ', () => {
    const local = data({ products: [product()], batches: [batch('b1')] });
    const file = data({
      products: [product({ updatedAt: T2, suggestionState: 'dismissed', needsDetails: 1 })],
      batches: [batch('b1', { updatedAt: T2 })],
    });
    const preview = classifyImport({ kind: 'json', data: file }, local, ctx);
    expect(preview.unchanged).toHaveLength(1);
    expect(preview.conflicts).toHaveLength(0);
  });

  it('is a conflict with reason details when product fields differ, quantity when batches differ, both when both', () => {
    const local = data({ products: [product()], batches: [batch('b1')] });
    const details = data({ products: [product({ notes: 'ask' })], batches: [batch('b1')] });
    const quantity = data({ products: [product()], batches: [batch('b1', { quantity: 9 })] });
    const both = data({ products: [product({ notes: 'ask' })], batches: [batch('b1', { quantity: 9 })] });
    const reason = (file: ImportData) => classifyImport({ kind: 'json', data: file }, local, ctx).conflicts[0]?.reason;
    expect(reason(details)).toBe('details');
    expect(reason(quantity)).toBe('quantity');
    expect(reason(both)).toBe('both');
  });

  it('a local live batch that the file does not have, or an extra imported batch, is a conflict', () => {
    const local = data({ products: [product()], batches: [batch('b1'), batch('b2', { expiryDate: null, expiryPrecision: 'none' })] });
    const fewer = data({ products: [product()], batches: [batch('b1')] });
    expect(classifyImport({ kind: 'json', data: fewer }, local, ctx).conflicts).toHaveLength(1);
    const more = data({ products: [product()], batches: [batch('b1'), batch('b3', { expiryDate: null, expiryPrecision: 'none' })] });
    const small = data({ products: [product()], batches: [batch('b1')] });
    expect(classifyImport({ kind: 'json', data: more }, small, ctx).conflicts).toHaveLength(1);
  });

  it('counts only live products and reports restore mode for an empty phone (I2)', () => {
    const file = data({
      products: [product(), product({ id: 'p2', name: 'Gone', deletedAt: T2, updatedAt: T2 })],
      batches: [batch('b1')],
    });
    const empty = data({ settings: [{ ...sampleSettings, onboardingCompletedAt: null }] });
    expect(isEmptyDevice(empty)).toBe(true);
    const preview = classifyImport({ kind: 'json', data: file }, empty, ctx);
    expect(preview.productCount).toBe(1);
    expect(preview.restoresSettings).toBe(true);
    expect(preview.added).toHaveLength(1);
    expect(isEmptyDevice(data({ products: [product()] }))).toBe(false);
    expect(isEmptyDevice(data({ settings: [{ ...sampleSettings, onboardingCompletedAt: T0 }] }))).toBe(false);
  });
});

describe('matching (I3)', () => {
  it('matches a product by id, else by a non-null barcode, else by name ignoring case and accents with the same category', () => {
    const local = data({
      products: [
        product({ id: 'a', name: 'Água 1 L', barcode: null, categoryId: 'cat_water', unit: 'bottle', volumeMl: 1000, kcalPerUnit: null, massG: null }),
        product({ id: 'b', name: 'Leite', barcode: '5601045300150', kcalPerUnit: 470, massG: null }),
        product({ id: 'c', name: 'Mel', massG: 500, kcalPerUnit: 300 }),
      ],
    });
    const file = data({
      products: [
        product({ id: 'other-1', name: 'AGUA 1 l', barcode: null, categoryId: 'cat_water', unit: 'bottle', volumeMl: 1000, kcalPerUnit: null, massG: null }),
        product({ id: 'other-2', name: 'Leite meio-gordo', barcode: '5601045300150', kcalPerUnit: 470, massG: null }),
        product({ id: 'c', name: 'Mel', massG: 500, kcalPerUnit: 300 }),
        // same name, another category: a new product
        product({ id: 'other-4', name: 'Mel', categoryId: 'cat_pets', massG: 500, kcalPerUnit: null }),
      ],
    });
    const preview = classifyImport({ kind: 'json', data: file }, local, ctx);
    expect(preview.added.map((p) => p.name)).toEqual(['Mel']);
    expect(preview.unchanged.map((p) => p.productId)).toEqual(['c']);
    // Matched by name: the spelling differs, so the product fields do too.
    expect(preview.conflicts.map((c) => [c.productId, c.reason])).toEqual([
      ['a', 'details'],
      ['b', 'details'],
    ]);
  });

  it('matches batches by id, else by merge key after mapping ids', () => {
    const local = data({ products: [product()], batches: [batch('local-b')] });
    const file = data({ products: [product()], batches: [batch('file-b')] });
    const preview = classifyImport({ kind: 'json', data: file }, local, ctx);
    expect(preview.unchanged).toHaveLength(1);
  });

  it('matches categories and locations by id, else by name ignoring case, else creates them', () => {
    const local = data({
      products: [product({ id: 'keep', name: 'Keep' })],
      locations: [...structuredClone(sampleLocations), { ...structuredClone(sampleLocations[0]!), id: 'loc_mine', nameKey: null, name: 'Shed', sortOrder: 9 }],
    });
    const file = data({
      locations: [
        ...structuredClone(sampleLocations),
        { ...structuredClone(sampleLocations[0]!), id: 'loc_other', nameKey: null, name: 'shed', sortOrder: 9 },
        { ...structuredClone(sampleLocations[0]!), id: 'loc_new', nameKey: null, name: 'Attic', sortOrder: 10 },
      ],
      products: [product()],
      batches: [batch('b1', { locationId: 'loc_other' }), batch('b2', { locationId: 'loc_new', expiryDate: null, expiryPrecision: 'none' })],
    });
    const p = plan('keepNewest', local, file);
    const created = writesTo(p, 'locations').map((w) => (w.record as { id: string; name: string | null }).name);
    expect(created).toEqual(['Attic']);
    const inserted = writesTo(p, 'batches').map((w) => (w.record as Batch).locationId);
    expect(inserted).toEqual(['loc_mine', 'loc_new']);
  });
});

describe('Keep newest (I5, left column)', () => {
  const local = () => data({ products: [product()], batches: [batch('b1'), batch('b2', { expiryDate: null, expiryPrecision: 'none', quantity: 1 })] });

  it('new product: inserted with its live batches', () => {
    const file = data({
      products: [product({ id: 'p9', name: 'Velas', categoryId: 'cat_light_power', massG: null, kcalPerUnit: null })],
      batches: [batch('b9', { productId: 'p9' })],
    });
    const p = plan('keepNewest', local(), file);
    expect(writesTo(p, 'products').map((w) => (w.record as Product).id)).toEqual(['p9']);
    expect(writesTo(p, 'batches').map((w) => (w.record as Batch).id)).toEqual(['b9']);
    expect(p.counts).toEqual({ added: 1, updated: 0, skipped: 0 });
  });

  it('unchanged product: untouched', () => {
    const p = plan('keepNewest', local(), local());
    expect(p.writes).toEqual([]);
    expect(p.counts).toEqual({ added: 0, updated: 0, skipped: 1 });
  });

  it('product fields: the later updatedAt wins as a whole row (imported later)', () => {
    const file = data({ products: [product({ notes: 'theirs', updatedAt: T2 })], batches: local().batches });
    const w = writesTo(plan('keepNewest', local(), file), 'products');
    expect(w).toHaveLength(1);
    expect((w[0]?.record as Product).notes).toBe('theirs');
    expect((w[0]?.record as Product).id).toBe('p1');
  });

  it('product fields: the later updatedAt wins as a whole row (local later)', () => {
    const file = data({ products: [product({ notes: 'theirs', updatedAt: T_OLD })], batches: local().batches });
    expect(writesTo(plan('keepNewest', local(), file), 'products')).toEqual([]);
  });

  it('batch matched, quantity or dates differ: the later updatedAt wins (imported later)', () => {
    const file = data({
      products: [product()],
      batches: [batch('b1', { quantity: 9, updatedAt: T2 }), local().batches[1] as Batch],
    });
    const w = writesTo(plan('keepNewest', local(), file), 'batches');
    expect(w).toHaveLength(1);
    expect(w[0]?.record).toMatchObject({ id: 'b1', quantity: 9, productId: 'p1' });
    expect(w[0]?.op).toBe('put');
  });

  it('batch matched, quantity or dates differ: the later updatedAt wins (local later)', () => {
    const file = data({
      products: [product()],
      batches: [batch('b1', { quantity: 9, updatedAt: T_OLD }), local().batches[1] as Batch],
    });
    expect(writesTo(plan('keepNewest', local(), file), 'batches')).toEqual([]);
  });

  it('batch matched with another date: the later updatedAt wins too', () => {
    const file = data({
      products: [product()],
      batches: [batch('b1', { expiryDate: '2028-05-31', updatedAt: T2 }), local().batches[1] as Batch],
    });
    const w = writesTo(plan('keepNewest', local(), file), 'batches');
    expect(w[0]?.record).toMatchObject({ id: 'b1', expiryDate: '2028-05-31' });
  });

  it('imported live batch with no local match: inserted', () => {
    const file = data({
      products: [product()],
      batches: [...local().batches, batch('b3', { expiryDate: '2030-01-31', quantity: 4 })],
    });
    const w = writesTo(plan('keepNewest', local(), file), 'batches');
    expect(w.map((x) => (x.record as Batch).id)).toEqual(['b3']);
    expect(w[0]?.record).toMatchObject({ productId: 'p1', quantity: 4 });
  });

  it('local batch not in the file: kept (nothing is written for it, nothing is deleted)', () => {
    const file = data({ products: [product()], batches: [local().batches[0] as Batch] });
    const p = plan('keepNewest', local(), file);
    expect(p.writes.filter((w) => w.table === 'batches')).toEqual([]);
  });

  it('imported tombstone for a row that is live locally: applied when its deletedAt is later than the local updatedAt', () => {
    const file = data({
      products: [product()],
      batches: [local().batches[0] as Batch, { ...(local().batches[1] as Batch), quantity: 0, updatedAt: T2, deletedAt: T2 }],
    });
    const w = writesTo(plan('keepNewest', local(), file), 'batches');
    expect(w).toHaveLength(1);
    expect(w[0]?.op).toBe('delete');
    expect(w[0]?.record).toMatchObject({ id: 'b2', quantity: 0 });
  });

  it('imported tombstone for a row that is live locally: ignored when it is not later than the local updatedAt', () => {
    const file = data({
      products: [product()],
      batches: [local().batches[0] as Batch, { ...(local().batches[1] as Batch), quantity: 0, updatedAt: T_OLD, deletedAt: T_OLD }],
    });
    expect(writesTo(plan('keepNewest', local(), file), 'batches')).toEqual([]);
  });

  it('a CSV row without updated_at counts as older: it only adds what is missing', () => {
    const file = data({
      products: [product({ updatedAt: '1970-01-01T00:00:00.000Z', notes: 'x' })],
      batches: [
        batch('b1', { quantity: 9, updatedAt: '1970-01-01T00:00:00.000Z' }),
        batch('b4', { expiryDate: '2031-01-31', updatedAt: '1970-01-01T00:00:00.000Z' }),
      ],
    });
    const p = plan('keepNewest', local(), file, 'csv');
    expect(writesTo(p, 'products')).toEqual([]);
    expect(writesTo(p, 'batches').map((w) => (w.record as Batch).id)).toEqual(['b4']);
  });
});

describe('Keep both (I5, right column)', () => {
  const local = () => data({ products: [product()], batches: [batch('b1'), batch('b2', { expiryDate: null, expiryPrecision: 'none', quantity: 1 })] });

  it('new product: inserted with its live batches', () => {
    const file = data({
      products: [product({ id: 'p9', name: 'Velas', categoryId: 'cat_light_power', massG: null, kcalPerUnit: null })],
      batches: [batch('b9', { productId: 'p9' })],
    });
    const p = plan('keepBoth', local(), file);
    expect(writesTo(p, 'products').map((w) => (w.record as Product).id)).toEqual(['p9']);
    expect(writesTo(p, 'batches').map((w) => (w.record as Batch).id)).toEqual(['b9']);
  });

  it('unchanged product: untouched', () => {
    expect(plan('keepBoth', local(), local()).writes).toEqual([]);
  });

  it('product fields: local kept, even when the imported row is later', () => {
    const file = data({ products: [product({ notes: 'theirs', updatedAt: T2 })], batches: local().batches });
    expect(writesTo(plan('keepBoth', local(), file), 'products')).toEqual([]);
  });

  it('batch matched, quantities differ: local kept and the imported batch inserted separately with a new id', () => {
    const file = data({
      products: [product()],
      batches: [batch('b1', { quantity: 9, updatedAt: T2 }), local().batches[1] as Batch],
    });
    const w = writesTo(plan('keepBoth', local(), file), 'batches');
    expect(w).toHaveLength(1);
    const row = w[0]?.record as Batch;
    expect(row.id).not.toBe('b1');
    expect(row.id).toMatch(/^new-/);
    expect(row).toMatchObject({ quantity: 9, productId: 'p1', expiryDate: '2028-04-30', locationId: 'loc_pantry' });
    expect(w[0]?.op).toBe('put');
  });

  it('batch matched, quantities differ, equal merge key: still inserted, not merged (can duplicate stock)', () => {
    const file = data({ products: [product()], batches: [batch('b1', { quantity: 2 }), local().batches[1] as Batch] });
    const w = writesTo(plan('keepBoth', local(), file), 'batches');
    expect(w).toHaveLength(1);
    expect((w[0]?.record as Batch).quantity).toBe(2);
    expect((w[0]?.record as Batch).id).not.toBe('b1');
  });

  it('imported live batch with no local match: inserted', () => {
    const file = data({ products: [product()], batches: [...local().batches, batch('b3', { expiryDate: '2030-01-31' })] });
    const w = writesTo(plan('keepBoth', local(), file), 'batches');
    expect(w.map((x) => (x.record as Batch).expiryDate)).toEqual(['2030-01-31']);
  });

  it('local batch not in the file: kept', () => {
    const file = data({ products: [product()], batches: [local().batches[0] as Batch] });
    expect(plan('keepBoth', local(), file).writes.filter((w) => w.table === 'batches')).toEqual([]);
  });

  it('imported tombstone for a row that is live locally: ignored, even when later', () => {
    const file = data({
      products: [product()],
      batches: [local().batches[0] as Batch, { ...(local().batches[1] as Batch), quantity: 0, updatedAt: T2, deletedAt: T2 }],
    });
    const p = plan('keepBoth', local(), file);
    expect(p.writes.filter((w) => w.op === 'delete')).toEqual([]);
  });
});

describe('apply details', () => {
  it('restore mode replaces everything and keeps the file rows', () => {
    const file = fixtureBackup().data;
    const empty = data({ settings: [{ ...sampleSettings, onboardingCompletedAt: null }] });
    const result = buildImportPlan({ kind: 'json', data: file }, empty, 'keepNewest', newId);
    expect(result.mode).toBe('replaceAll');
    if (result.mode === 'replaceAll') {
      expect(result.data).toBe(file);
      expect(result.counts.added).toBe(22);
    }
  });

  it('a CSV never restores: an empty phone gets a merge', () => {
    const empty = data({ settings: [{ ...sampleSettings, onboardingCompletedAt: null }] });
    const file = data({ products: [product()], batches: [batch('b1')] });
    expect(buildImportPlan({ kind: 'csv', data: file }, empty, 'keepNewest', newId).mode).toBe('merge');
  });

  it('writes in dependency order: categories, locations, products, batches, events, reviews', () => {
    const file = fixtureBackup().data;
    const p = plan('keepNewest', fixtureDeviceData(), file);
    const order = ['categories', 'locations', 'products', 'batches', 'stockEvents', 'kitReviews', 'labelCorrections', 'shoppingItems'];
    const seen = p.writes.map((w) => order.indexOf(w.table));
    expect(seen).toEqual([...seen].sort((a, b) => a - b));
  });

  it('events and kit reviews are a union by id, for added and conflicting products only', () => {
    const p = plan('keepNewest', fixtureDeviceData(), fixtureBackup().data);
    expect(writesTo(p, 'stockEvents').map((w) => (w.record as { id: string }).id)).toEqual(['ev_sal_add', 'ev_leite_add']);
    expect(writesTo(p, 'kitReviews')).toHaveLength(1);
    // Again with those rows already here: nothing new.
    const local = fixtureDeviceData();
    local.stockEvents = fixtureBackup().data.stockEvents;
    local.kitReviews = fixtureBackup().data.kitReviews;
    const again = plan('keepNewest', local, fixtureBackup().data);
    expect(writesTo(again, 'stockEvents')).toEqual([]);
    expect(writesTo(again, 'kitReviews')).toEqual([]);
  });

  it('the fixture: both rules touch the 2 conflicts and add the 3 new', () => {
    expect(plan('keepNewest', fixtureDeviceData(), fixtureBackup().data).counts).toEqual({ added: 3, updated: 2, skipped: 17 });
    expect(plan('keepBoth', fixtureDeviceData(), fixtureBackup().data).counts).toEqual({ added: 3, updated: 2, skipped: 17 });
  });
});
