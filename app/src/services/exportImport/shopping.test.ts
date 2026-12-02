// SPDX-License-Identifier: GPL-3.0-only
// The shopping list in the JSON backup (docs/design/shopping-list.md SL 9.3, SL 16 items 23 and 24):
// schemaVersion 4 with `shoppingItems`, older files lifted to an empty list, the I5 rules (a union by
// id; Keep newest takes the later row whole, Keep both keeps this phone's), id remapping, a dangling
// product line dropped, the preview footer, and FIELDS_SINCE for files that predate the list.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { readAll } from '../../data/dump';
import { addManual, deleteAllData, setChecked } from '../../data/operations';
import { FIELDS_SINCE, fieldsNewerThan, SHOPPING_FIELDS, shoppingPlan } from '../../domain/importMerge';
import type { ExportFileV1, ShoppingItem } from '../../domain/types';
import { initI18n } from '../../i18n';
import { type Harness, loadSample, setupData } from '../../test/dataHarness';
import { createExportImportService } from './service';
import type { ExportImportService } from './types';
import { parseJsonBackup } from './validate';

const fixture = (name: string) =>
  readFileSync(join(import.meta.dirname, '..', '..', '..', 'tests', 'fixtures', 'import', name), 'utf-8');

let h: Harness;
let service: ExportImportService;
beforeAll(() => initI18n('en'));
beforeEach(async () => {
  h = await setupData();
  await loadSample();
  service = createExportImportService({ clock: h.clock, appVersion: '1.0.0', suspendBackup: (fn) => fn() });
});

async function preview(name: string, text: string) {
  const result = await service.preview({ name, text });
  if (!result.ok) throw new Error(`rejected: ${result.error} ${JSON.stringify(result.detail)}`);
  return result;
}

const row = (over: Partial<ShoppingItem> & Pick<ShoppingItem, 'id'>): ShoppingItem => ({
  createdAt: '2026-11-20T09:00:00.000Z',
  updatedAt: '2026-11-20T09:00:00.000Z',
  deletedAt: null,
  kind: 'manual',
  name: 'Velas',
  categoryId: null,
  productId: null,
  anyProduct: 0,
  quantity: null,
  replacesBatchId: null,
  checkedAt: null,
  leftOut: 0,
  ...over,
});

describe('export (SL 9.3)', () => {
  it('23. carries schemaVersion 4 and every list row, tombstones included; the schema validates it; it round-trips', async () => {
    const own = await addManual({ name: 'Sacos do lixo 50 L', categoryId: 'cat_tools_other' });
    await setChecked('water_home', true);
    await setChecked('rep_p_leite', true);
    await setChecked('rep_p_leite', false);
    const before = await readAll();
    const { text } = await service.exportJson();
    const file = JSON.parse(text) as ExportFileV1;
    expect(file.schemaVersion).toBe(4);
    expect(file.counts.shoppingItems).toBe(3);
    expect(file.data.shoppingItems.map((r) => [r.id, r.deletedAt === null]).sort()).toEqual(
      [[own.id, true], ['rep_p_leite', false], ['water_home', true]].sort(),
    );
    expect(parseJsonBackup(text)).toMatchObject({ ok: true });

    await deleteAllData({ language: 'en', countryPresetId: 'custom' });
    const restored = await preview('back.json', text);
    await service.apply(restored.token, 'keepNewest');
    expect((await readAll()).shoppingItems).toEqual(before.shoppingItems);
  });

  it('a version 3 file (before the list) imports with an empty list; nothing on this phone changes', async () => {
    const own = await addManual({ name: 'Velas' });
    const parsed = parseJsonBackup(fixture('v3-backup.json'));
    if (!parsed.ok) throw new Error('v3 rejected');
    expect(parsed.fromSchemaVersion).toBe(3);
    expect(parsed.file.data.shoppingItems).toEqual([]);
    const p = await preview('v3-backup.json', fixture('v3-backup.json'));
    expect(p.preview.shoppingAdded).toBeUndefined();
    await service.apply(p.token, 'keepNewest');
    expect((await h.db.shoppingItems.toArray()).map((r) => r.id)).toEqual([own.id]);
    for (const name of ['v2-backup.json', 'v1-backup.json']) expect(parseJsonBackup(fixture(name))).toMatchObject({ ok: true });
  });
});

describe('import into a phone with data (I5)', () => {
  it('24. a union by id: new rows inserted, the preview says so; Keep newest takes the later row, Keep both keeps this phone', async () => {
    const p = await preview('fixture-backup.json', fixture('fixture-backup.json'));
    expect(p.preview.shoppingAdded).toBe(2);
    await service.apply(p.token, 'keepNewest');
    expect((await h.db.shoppingItems.get('water_home'))?.checkedAt).toBe('2026-11-21T09:05:00.000Z');
    expect((await h.db.shoppingItems.get('0193a000-0000-7000-8000-00000000a001'))?.name).toBe('Sacos do lixo 50 L');

    // A later local untick of the same id beats the file under Keep newest.
    h.clock.set('2026-11-25T09:00:00.000Z');
    await setChecked('water_home', false);
    const again = await preview('fixture-backup.json', fixture('fixture-backup.json'));
    expect(again.preview.shoppingAdded).toBeUndefined();
    await service.apply(again.token, 'keepNewest');
    expect((await h.db.shoppingItems.get('water_home'))?.deletedAt).not.toBeNull();
  });

  it('Keep both keeps this phone; ids are remapped as I3 matched them; a dangling product line is dropped', () => {
    const local = structuredClone({ ...emptyData(), shoppingItems: [row({ id: 'water_home', kind: 'auto', name: null, updatedAt: '2026-11-20T09:00:00.000Z' })] });
    const file = {
      ...emptyData(),
      shoppingItems: [
        row({ id: 'water_home', kind: 'auto', name: null, updatedAt: '2026-11-22T09:00:00.000Z', checkedAt: '2026-11-22T09:00:00.000Z' }),
        row({ id: 'own_p', kind: 'product', name: null, productId: 'file_p', replacesBatchId: 'file_b' }),
        row({ id: 'own_gone', kind: 'product', name: null, productId: 'gone_p' }),
        row({ id: 'own_m', categoryId: 'cat_missing' }),
        row({ id: 'own_tomb', deletedAt: '2026-11-21T09:00:00.000Z' }),
      ],
    };
    const maps = {
      product: (id: string) => (id === 'file_p' ? 'p_here' : id),
      category: (id: string) => id,
      batch: (id: string) => (id === 'file_b' ? 'b_here' : id),
      liveProducts: new Set(['p_here']),
      liveCategories: new Set(['cat_food']),
      batches: new Set(['b_here']),
    };
    const newest = shoppingPlan({ kind: 'json', data: file }, local, 'keepNewest', maps);
    expect(newest.map((w) => [w.record.id, w.op])).toEqual([
      ['water_home', 'put'],
      ['own_p', 'put'],
      ['own_m', 'put'],
    ]);
    expect(newest[1]?.record).toMatchObject({ productId: 'p_here', replacesBatchId: 'b_here' });
    expect(newest[2]?.record).toMatchObject({ categoryId: null });
    const both = shoppingPlan({ kind: 'json', data: file }, local, 'keepBoth', maps);
    expect(both.map((w) => w.record.id)).toEqual(['own_p', 'own_m']);
  });

  it('FIELDS_SINCE: version 4 adds the list, so an older file never writes over a list line here', () => {
    expect(FIELDS_SINCE[4]).toEqual({ shoppingItems: SHOPPING_FIELDS });
    expect([...fieldsNewerThan('shoppingItems', 3)].sort()).toEqual([...SHOPPING_FIELDS].sort());
    expect(fieldsNewerThan('shoppingItems', 4).size).toBe(0);
    expect(fieldsNewerThan('shoppingItems', undefined).size).toBe(0);
    const local = { ...emptyData(), shoppingItems: [row({ id: 'own' })] };
    const file = { ...emptyData(), shoppingItems: [row({ id: 'own', name: 'Reset', updatedAt: '2027-01-01T00:00:00.000Z' })] };
    const maps = { product: (i: string) => i, category: (i: string) => i, batch: (i: string) => i, liveProducts: new Set<string>(), liveCategories: new Set<string>(), batches: new Set<string>() };
    expect(shoppingPlan({ kind: 'json', data: file, schemaVersion: 3 }, local, 'keepNewest', maps)).toEqual([]);
    expect(shoppingPlan({ kind: 'json', data: file, schemaVersion: 4 }, local, 'keepNewest', maps)).toHaveLength(1);
    expect(shoppingPlan({ kind: 'csv', data: file }, local, 'keepNewest', maps)).toEqual([]);
  });
});

function emptyData(): ExportFileV1['data'] {
  return {
    household: [],
    pets: [],
    settings: [],
    categories: [],
    locations: [],
    products: [],
    batches: [],
    stockEvents: [],
    kitReviews: [],
    labelCorrections: [],
    shoppingItems: [],
  };
}
