// SPDX-License-Identifier: GPL-3.0-only
// M2 and m7 of the final review (rc1): rows deleted on this phone after the file was made, and
// product tombstones in the file. One test per changed cell of the I5 table (docs/architecture.md
// 10.5.3): a local tombstone newer than the incoming row wins under Keep newest.
import { describe, expect, it } from 'vitest';
import { makeBatch, makeProduct, sampleCategories, sampleLocations } from '../../fixtures/sample-household';
import {
  buildImportPlan,
  classifyImport,
  type ImportData,
  type MergePlan,
  type MergeWrite,
} from '../../../src/domain/importMerge';
import type { Batch, ConflictRule, Product } from '../../../src/domain/types';

const T0 = '2026-09-01T00:00:00.000Z';
const T1 = '2026-10-01T00:00:00.000Z'; // the file's rows
const T2 = '2026-11-01T00:00:00.000Z';
const T3 = '2026-11-20T00:00:00.000Z'; // local deletions, after the file
const T4 = '2026-11-21T00:00:00.000Z'; // edits elsewhere, after the local deletions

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

function plan(rule: ConflictRule, local: ImportData, file: ImportData): Extract<MergePlan, { mode: 'merge' }> {
  const result = buildImportPlan({ kind: 'json', data: file }, local, rule, newId);
  if (result.mode !== 'merge') throw new Error('expected a merge plan');
  return result;
}
const writesTo = (p: MergePlan, table: MergeWrite['table']) =>
  p.mode === 'merge' ? p.writes.filter((w) => w.table === table) : [];
const preview = (local: ImportData, file: ImportData) =>
  classifyImport({ kind: 'json', data: file }, local, { fileName: 'f.json', createdAt: null });

/** Another live product, so the phone is never "empty" (I2). */
const other = () => product({ id: 'p_other', name: 'Feijão', barcode: null });

describe('a batch used up here after the file was made (M2)', () => {
  const local = () =>
    data({
      products: [product(), other()],
      batches: [batch('b1', { quantity: 0, updatedAt: T3, deletedAt: T3 }), batch('b2', { expiryDate: '2029-01-31' })],
    });
  const file = (over: Partial<Batch> = {}) =>
    data({ products: [product()], batches: [batch('b1', over), batch('b2', { expiryDate: '2029-01-31' })] });

  it('Keep newest: does not come back', () => {
    const p = plan('keepNewest', local(), file());
    expect(writesTo(p, 'batches')).toEqual([]);
    expect(p.counts).toEqual({ added: 0, updated: 0, skipped: 1 });
  });

  it('Keep newest: is not merged into a newer live batch with the same merge key either', () => {
    const l = local();
    l.batches.push(batch('b_new', { quantity: 2, updatedAt: T3 }));
    expect(writesTo(plan('keepNewest', l, file()), 'batches')).toEqual([]);
  });

  it('Keep newest: comes back when the imported row is later than the local deletion', () => {
    const w = writesTo(plan('keepNewest', local(), file({ quantity: 4, updatedAt: T4 })), 'batches');
    expect(w).toHaveLength(1);
    expect(w[0]?.record).toMatchObject({ id: 'b1', quantity: 4, deletedAt: null });
  });

  it('Keep both: is inserted again, as before', () => {
    expect(writesTo(plan('keepBoth', local(), file()), 'batches').map((x) => x.record.id)).toEqual(['b1']);
  });

  it('the preview lists the product as a quantity conflict', () => {
    expect(preview(local(), file()).conflicts).toEqual([{ productId: 'p1', name: 'Arroz', reason: 'quantity' }]);
  });
});

describe('a product deleted here after the file was made (M2, m7)', () => {
  const local = () =>
    data({
      products: [product({ updatedAt: T3, deletedAt: T3 }), other()],
      batches: [batch('b1', { quantity: 0, updatedAt: T3, deletedAt: T3 })],
    });
  const file = () => data({ products: [product()], batches: [batch('b1')] });

  it('Keep newest: does not come back', () => {
    const p = plan('keepNewest', local(), file());
    expect(p.writes).toEqual([]);
    expect(p.counts).toEqual({ added: 0, updated: 0, skipped: 1 });
  });

  it('the preview lists it as a conflict, not as New', () => {
    const pv = preview(local(), file());
    expect(pv.added).toEqual([]);
    expect(pv.conflicts).toEqual([{ productId: 'p1', name: 'Arroz', reason: 'quantity' }]);
  });

  it('Keep newest: edited elsewhere after the deletion, it comes back without the stock used up later', () => {
    const f = data({
      products: [product({ notes: 'theirs', updatedAt: T4 })],
      batches: [batch('b1'), batch('b5', { expiryDate: '2030-01-31', updatedAt: T4 })],
    });
    const p = plan('keepNewest', local(), f);
    expect(writesTo(p, 'products').map((w) => w.record)).toMatchObject([{ id: 'p1', notes: 'theirs', deletedAt: null }]);
    expect(writesTo(p, 'batches').map((w) => w.record.id)).toEqual(['b5']);
  });

  it('Keep both: inserted again with its batches', () => {
    const p = plan('keepBoth', local(), file());
    expect(writesTo(p, 'products').map((w) => w.record.id)).toEqual(['p1']);
    expect(writesTo(p, 'batches').map((w) => w.record.id)).toEqual(['b1']);
  });
});

describe('a product tombstone in the file (m7)', () => {
  const local = () =>
    data({ products: [product(), other()], batches: [batch('b1'), batch('b2', { expiryDate: '2029-01-31' })] });
  const file = (at: string) =>
    data({
      products: [product({ updatedAt: at, deletedAt: at })],
      batches: [batch('b1', { quantity: 0, updatedAt: at, deletedAt: at })],
    });

  it('Keep newest: later than every local edit, it deletes the product and its live stock', () => {
    const p = plan('keepNewest', local(), file(T2));
    expect(p.writes.filter((w) => w.op === 'delete').map((w) => [w.table, w.record.id])).toEqual([
      ['batches', 'b1'],
      ['batches', 'b2'],
      ['products', 'p1'],
    ]);
    expect(p.counts).toEqual({ added: 0, updated: 1, skipped: 0 });
    expect(preview(local(), file(T2)).conflicts).toEqual([{ productId: 'p1', name: 'Arroz', reason: 'quantity' }]);
  });

  it('Keep newest: older than a local edit of its stock, it is ignored and not listed', () => {
    const l = local();
    (l.batches[1] as Batch).updatedAt = T3;
    expect(plan('keepNewest', l, file(T2)).writes).toEqual([]);
    expect(preview(l, file(T2)).conflicts).toEqual([]);
  });

  it('Keep both: ignored', () => {
    expect(plan('keepBoth', local(), file(T2)).writes.filter((w) => w.op === 'delete')).toEqual([]);
  });
});
