// SPDX-License-Identifier: GPL-3.0-only
// ExportImportService against a real (fake-indexeddb) database, docs/architecture.md 10.5 and 19 T18:
// export → delete all → import restores identical data, the schema validates the export, the fixture
// preview and button counts, Keep newest and Keep both end to end, nothing written before Import,
// newer and corrupt files rejected whole, CSV import, the picker and the last-backup record.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { getDb } from '../../data/context';
import { readAll } from '../../data/dump';
import { deleteAllData, deleteProduct } from '../../data/operations';
import { initI18n } from '../../i18n';
import { type Harness, loadSample, setupData } from '../../test/dataHarness';
import { fixtureBackup } from '../../../tests/fixtures/import/build';
import { parseCsv, writeCsv } from './csv';
import { CSV_HEADER } from './csvInventory';
import { PICKER_ACCEPT, pickFile } from './picker';
import { validateSchema } from './jsonSchema';
import { EXPORT_SCHEMA } from './schema';
import { createExportImportService } from './service';
import { parseJsonBackup } from './validate';
import type { ExportImportService } from './types';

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

/** Every row of every store, the change log and meta included: "nothing was written". */
async function everything() {
  const db = getDb();
  const out: Record<string, unknown[]> = {};
  for (const table of db.tables) out[table.name] = await table.toArray();
  return out;
}

const ok = async (name: string, text: string) => {
  const result = await service.preview({ name, text });
  if (!result.ok) throw new Error(`rejected: ${result.error} ${JSON.stringify(result.detail)}`);
  return result;
};

describe('export', () => {
  it('writes the backup file and the schema validates it', async () => {
    const { fileName, text } = await service.exportJson();
    expect(fileName).toBe('MyPrepstock-backup-2026-11-24.json');
    const file = JSON.parse(text) as { format: string; kind: string; counts: Record<string, number> };
    expect(file.format).toBe('myprepstock-backup');
    expect(file.kind).toBe('export');
    expect(file.counts).toMatchObject({ products: 20, batches: 25, locations: 4 });
    expect(validateSchema(EXPORT_SCHEMA, file)).toBeNull();
    expect(text).toContain('\n  "format"'); // pretty-printed with 2 spaces
    expect(parseJsonBackup(text).ok).toBe(true);
  });

  it('the schema rejects what is not a backup row', () => {
    const file = fixtureBackup() as unknown as { data: { batches: Array<Record<string, unknown>> } } & Record<string, unknown>;
    const bad = (mutate: (f: typeof file) => void) => {
      const copy = structuredClone(file);
      mutate(copy);
      return validateSchema(EXPORT_SCHEMA, copy);
    };
    expect(bad(() => undefined)).toBeNull();
    expect(bad((f) => (f.data.batches[0] as Record<string, unknown>).quantity = 1.5)).toMatchObject({ keyword: 'type' });
    expect(bad((f) => (f.data.batches[0] as Record<string, unknown>).expiryPrecision = 'week')).toMatchObject({ keyword: 'enum' });
    expect(bad((f) => delete (f.data.batches[0] as Record<string, unknown>).locationId)).toMatchObject({ keyword: 'required' });
    expect(bad((f) => (f.data.batches[0] as Record<string, unknown>).extra = 1)).toMatchObject({ keyword: 'additionalProperties' });
    expect(bad((f) => (f.data.batches[0] as Record<string, unknown>).expiryDate = 'tomorrow')).toMatchObject({ keyword: 'pattern', def: 'LocalDateOrNull' });
    expect(bad((f) => (f.formatVersion = 2))).toMatchObject({ keyword: 'const' });
  });

  it('exports the spreadsheet and does not touch the last-backup record', async () => {
    const { fileName, text } = await service.exportCsv();
    expect(fileName).toBe('MyPrepstock-inventory-2026-11-24.csv');
    expect(text.startsWith('﻿product_name,brand,barcode')).toBe(true);
    expect(await service.lastExportAt()).toBeNull();
  });

  it('records the last backup only when asked', async () => {
    expect(await service.lastExportAt()).toBeNull();
    h.clock.set('2026-11-24T21:00:00.000Z');
    await service.markExported();
    expect(await service.lastExportAt()).toBe('2026-11-24T21:00:00.000Z');
  });
});

describe('restore (export → delete all → import)', () => {
  it('restores identical data on an empty phone, household and settings included', async () => {
    const before = await readAll();
    const { text } = await service.exportJson();
    await deleteAllData({ language: 'en', countryPresetId: 'custom' });
    expect((await readAll()).products).toEqual([]);

    const { preview, token } = await ok('MyPrepstock-backup-2026-11-24.json', text);
    expect(preview.restoresSettings).toBe(true);
    expect(preview.productCount).toBe(20);
    const done = await service.apply(token, 'keepNewest');
    expect(done.added).toBe(20);
    expect(await readAll()).toEqual(before);
  });

  it('keeps tombstones and history in a restore', async () => {
    const db = getDb();
    await db.stockEvents.add({
      id: 'e1', createdAt: '2026-11-01T00:00:00.000Z', updatedAt: '2026-11-01T00:00:00.000Z', deletedAt: null,
      groupId: 'g1', productId: 'p_leite', batchId: 'b_leite_a', type: 'use', quantityDelta: -1, quantityBefore: 3,
      locationId: 'loc_pantry', expiryDate: '2026-11-28', filledOn: null, previousFilledOn: null, previousLocationId: null,
      previousExpiryDate: null, previousExpiryPrecision: null,
      occurredAt: '2026-11-01T00:00:00.000Z',
    });
    await db.batches.update('b_mel', { quantity: 0, deletedAt: '2026-11-02T00:00:00.000Z' });
    const before = await readAll();
    const { text } = await service.exportJson();
    await deleteAllData();
    const { token } = await ok('b.json', text);
    await service.apply(token, 'keepBoth');
    expect(await readAll()).toEqual(before);
  });
});

describe('a deleted item (deleteProduct)', () => {
  it('the tombstones and discard events are exported and a restore brings back the same rows', async () => {
    await deleteProduct('p_leite');
    const before = await readAll();
    const { text } = await service.exportJson();
    const file = JSON.parse(text) as { data: { products: Array<{ id: string; deletedAt: string | null }>; batches: Array<{ productId: string; deletedAt: string | null; quantity: number }> } };
    expect(file.data.products.find((p) => p.id === 'p_leite')?.deletedAt).not.toBeNull();
    const batches = file.data.batches.filter((b) => b.productId === 'p_leite');
    expect(batches).toHaveLength(2);
    expect(batches.every((b) => b.deletedAt !== null && b.quantity === 0)).toBe(true);
    expect(validateSchema(EXPORT_SCHEMA, file)).toBeNull();
    await deleteAllData({ language: 'en', countryPresetId: 'custom' });
    const { token } = await ok('b.json', text);
    await service.apply(token, 'keepNewest');
    expect(await readAll()).toEqual(before);
  });

  it('on a phone that still has the item, the later tombstone is carried by Keep newest', async () => {
    const { text: live } = await service.exportJson();
    h.clock.advance(60_000);
    await deleteProduct('p_leite');
    const { text: gone } = await service.exportJson();
    // A second phone: restore the file from before the delete, then import the one after it.
    await deleteAllData({ language: 'en', countryPresetId: 'custom' });
    await service.apply((await ok('a.json', live)).token, 'keepNewest');
    expect((await getDb().products.get('p_leite'))?.deletedAt).toBeNull();

    const { preview, token } = await ok('b.json', gone);
    expect(preview.conflicts.map((c) => c.name)).toContain('Leite UHT meio-gordo 1 L');
    await service.apply(token, 'keepNewest');
    expect((await getDb().products.get('p_leite'))?.deletedAt).not.toBeNull();
    const batches = (await getDb().batches.where('productId').equals('p_leite').toArray());
    expect(batches.every((b) => b.deletedAt !== null)).toBe(true);
  });
});

describe('the fixture file against the fixture device', () => {
  it('previews Unchanged 17, New 3, Conflicts 2', async () => {
    const { preview } = await ok('fixture-backup.json', fixture('fixture-backup.json'));
    expect(preview.fileName).toBe('fixture-backup.json');
    expect(preview.fileKind).toBe('json');
    expect(preview.createdAt).toBe('2026-10-18T09:30:00.000Z');
    expect(preview.productCount).toBe(22);
    expect(preview.unchanged).toHaveLength(17);
    expect(preview.added.map((p) => p.name)).toEqual(['Velas', 'Manta térmica', 'Sal 1 kg']);
    expect(preview.conflicts.map((c) => c.name)).toEqual(['Leite UHT meio-gordo 1 L', 'Pilhas AA']);
    expect(preview.restoresSettings).toBe(false);
  });

  it('Keep newest: the later side wins, new products come in, local-only rows stay', async () => {
    const before = await readAll();
    const { token } = await ok('fixture-backup.json', fixture('fixture-backup.json'));
    const done = await service.apply(token, 'keepNewest');
    expect(done).toEqual({ added: 3, updated: 2, skipped: 17 });
    const after = await readAll();
    const live = <R extends { deletedAt: string | null }>(rows: R[]) => rows.filter((r) => r.deletedAt === null);
    expect(live(after.products)).toHaveLength(23);
    expect(live(after.products).map((p) => p.name)).toEqual(expect.arrayContaining(['Velas', 'Manta térmica', 'Sal 1 kg', 'Fósforos']));
    const batch = (id: string) => after.batches.find((b) => b.id === id);
    expect(batch('b_leite_a')?.quantity).toBe(3);
    expect(batch('b_pilhas')?.quantity).toBe(12);
    expect(batch('b_fosforos')?.quantity).toBe(3);
    // Household and settings on this phone are kept.
    expect(after.household).toEqual(before.household);
    expect(after.settings).toEqual(before.settings);
    // History is a union, and each changed batch got an import event.
    expect(after.stockEvents.some((e) => e.id === 'ev_sal_add')).toBe(true);
    const importEvents = after.stockEvents.filter((e) => e.type === 'import');
    expect(importEvents.map((e) => e.batchId).sort()).toEqual(['b_leite_a', 'b_manta', 'b_pilhas', 'b_sal', 'b_velas']);
    expect(after.kitReviews).toHaveLength(1);
    // Unchanged products were not touched.
    const arroz = (rows: typeof before.products) => rows.find((p) => p.id === 'p_arroz');
    expect(arroz(after.products)).toEqual(arroz(before.products));
  });

  it('Keep both: the local batch stays and the imported one is added next to it', async () => {
    const { token } = await ok('fixture-backup.json', fixture('fixture-backup.json'));
    const done = await service.apply(token, 'keepBoth');
    expect(done).toEqual({ added: 3, updated: 2, skipped: 17 });
    const after = await readAll();
    const leite = after.batches.filter((b) => b.productId === 'p_leite' && b.deletedAt === null);
    expect(leite.map((b) => b.quantity).sort()).toEqual([2, 3, 4]);
    expect(after.batches.find((b) => b.id === 'b_leite_a')?.quantity).toBe(2);
    expect(after.batches.find((b) => b.id === 'b_pilhas')?.quantity).toBe(8);
    expect(after.batches.filter((b) => b.productId === 'p_pilhas' && b.deletedAt === null)).toHaveLength(2);
  });

  it('importing the same file twice changes nothing the second time', async () => {
    const first = await ok('fixture-backup.json', fixture('fixture-backup.json'));
    await service.apply(first.token, 'keepNewest');
    const second = await ok('fixture-backup.json', fixture('fixture-backup.json'));
    expect(second.preview.unchanged).toHaveLength(22);
    expect(second.preview.added).toHaveLength(0);
    expect(second.preview.conflicts).toHaveLength(0);
  });
});

describe('nothing is written before Import is tapped', () => {
  it('a preview, a second preview and a rejected file leave every store as it was', async () => {
    const before = await everything();
    await ok('fixture-backup.json', fixture('fixture-backup.json'));
    await ok('fixture-inventory.csv', fixture('fixture-inventory.csv'));
    await service.preview({ name: 'corrupt.json', text: fixture('corrupt.json') });
    await service.preview({ name: 'newer-version.json', text: fixture('newer-version.json') });
    expect(await everything()).toEqual(before);
  });

  it('a failed apply rolls everything back (E9)', async () => {
    const { token } = await ok('fixture-backup.json', fixture('fixture-backup.json'));
    const before = await everything();
    // The history write is the last of the plan: everything before it must be undone with it.
    const proto = Object.getPrototypeOf(getDb().stockEvents) as { put: (...args: unknown[]) => Promise<unknown> };
    const original = proto.put;
    const spy = vi.spyOn(proto, 'put').mockImplementation(function (this: { name: string }, ...args: unknown[]) {
      return this.name === 'stockEvents' ? Promise.reject(new Error('storage full')) : original.apply(this, args);
    });
    await expect(service.apply(token, 'keepNewest')).rejects.toThrow('storage full');
    spy.mockRestore();
    expect(await everything()).toEqual(before);
  });

  it('a token can be used once', async () => {
    const { token } = await ok('fixture-backup.json', fixture('fixture-backup.json'));
    await service.apply(token, 'keepNewest');
    await expect(service.apply(token, 'keepNewest')).rejects.toThrow();
  });
});

describe('rejected files (I1)', () => {
  const rejected = async (name: string, text: string, size?: number) => {
    const result = await service.preview({ name, text, size });
    if (result.ok) throw new Error('accepted');
    return result;
  };

  it('a file from a newer version is refused whole', async () => {
    expect(await rejected('newer-version.json', fixture('newer-version.json'))).toEqual({ ok: false, error: 'newerVersion' });
    const formatNewer = JSON.stringify({ ...fixtureBackup(), formatVersion: 2 });
    expect(await rejected('b.json', formatNewer)).toEqual({ ok: false, error: 'newerVersion' });
  });

  it('a corrupt (truncated) file is refused whole', async () => {
    expect(await rejected('corrupt.json', fixture('corrupt.json'))).toEqual({ ok: false, error: 'invalid' });
  });

  it('a file that is not a MyPrepstock backup', async () => {
    expect(await rejected('not-myprepstock.json', fixture('not-myprepstock.json'))).toEqual({ ok: false, error: 'notMyPrepstock' });
    expect(await rejected('list.json', '[1,2,3]')).toEqual({ ok: false, error: 'notMyPrepstock' });
  });

  it('names the first invalid row', async () => {
    expect(await rejected('invalid-row.json', fixture('invalid-row.json'))).toEqual({
      ok: false,
      error: 'invalid',
      detail: { table: 'batches', row: 14, field: 'expiryDate', problem: 'date' },
    });
  });

  it('references inside the file must resolve', async () => {
    const file = fixtureBackup();
    const batch = file.data.batches[0];
    if (!batch) throw new Error('no batch');
    batch.productId = 'nobody';
    const result = await rejected('dangling.json', JSON.stringify(file));
    expect(result).toMatchObject({ error: 'invalid', detail: { table: 'batches', row: 1, problem: 'reference' } });
  });

  it('wrong type, empty and too large files', async () => {
    expect(await rejected('photo.png', 'PNG…')).toEqual({ ok: false, error: 'notJsonOrCsv' });
    expect(await rejected('empty.json', '  \n')).toEqual({ ok: false, error: 'empty' });
    expect(await rejected('big.json', '{}', 21 * 1024 * 1024)).toEqual({ ok: false, error: 'tooLarge' });
  });

  it('a file without an extension is sniffed', async () => {
    expect((await service.preview({ name: 'download', text: fixture('fixture-backup.json') })).ok).toBe(true);
    expect((await service.preview({ name: 'download', text: fixture('fixture-inventory.csv') })).ok).toBe(true);
  });

  it('strips control characters from strings instead of storing them', async () => {
    const file = fixtureBackup();
    const first = file.data.products[0];
    if (!first) throw new Error('no product');
    first.name = `${first.name}\u0000\u0007`;
    const parsed = parseJsonBackup(JSON.stringify(file));
    expect(parsed.ok && parsed.file.data.products[0]?.name).toBe(first.name.slice(0, -2));
  });
});

describe('CSV import', () => {
  it('reads the fixture CSV back against the same phone: all 20 unchanged', async () => {
    const { text } = await service.exportCsv();
    const { preview } = await ok('MyPrepstock-inventory-2026-11-24.csv', text);
    expect(preview.fileKind).toBe('csv');
    expect(preview.createdAt).toBeNull();
    expect(preview.unchanged).toHaveLength(20);
    expect(preview.added).toEqual([]);
    expect(preview.conflicts).toEqual([]);
  });

  it('into an empty phone it merges (no restore): products and batches arrive, household stays', async () => {
    const { text } = await service.exportCsv();
    await deleteAllData({ language: 'en', countryPresetId: 'custom' });
    const before = await readAll();
    const { preview, token } = await ok('inventory.csv', text);
    expect(preview.restoresSettings).toBe(false);
    expect(preview.added).toHaveLength(20);
    const done = await service.apply(token, 'keepNewest');
    expect(done.added).toBe(20);
    const after = await readAll();
    expect(after.products.filter((p) => p.deletedAt === null)).toHaveLength(20);
    expect(after.batches.filter((b) => b.deletedAt === null)).toHaveLength(25);
    expect(after.household).toEqual(before.household);
    expect(after.settings).toEqual(before.settings);
    expect(after.batches.find((b) => b.id === 'b_agua15_pantry')).toMatchObject({ quantity: 6, expiryDate: '2027-03-31', expiryPrecision: 'month', locationId: 'loc_pantry' });
  });

  /** The exported spreadsheet with the Arroz row's quantity changed to 9 and its updated_at set to `stamp`. */
  async function editedArroz(stamp: string) {
    const { text } = await service.exportCsv();
    const rows = parseCsv(text);
    const row = rows.find((r) => r[15] === 'p_arroz');
    if (!row) throw new Error('no Arroz row');
    row[5] = '9';
    row[17] = stamp;
    return writeCsv(rows);
  }

  it('a row without updated_at counts as older: Keep newest only adds what is missing', async () => {
    const rows = parseCsv(await editedArroz(''));
    rows.push(CSV_HEADER.map((h) => ({ product_name: 'Velas', quantity: '3', location: 'Attic' })[h as string] ?? ''));
    const text = writeCsv(rows);
    const { preview, token } = await ok('mine.csv', text);
    expect(preview.added.map((p) => p.name)).toEqual(['Velas']);
    expect(preview.conflicts.map((c) => [c.name, c.reason])).toEqual([['Arroz agulha 1 kg', 'quantity']]);
    const done = await service.apply(token, 'keepNewest');
    expect(done).toMatchObject({ added: 1, updated: 0 });
    const after = await readAll();
    expect(after.batches.find((b) => b.id === 'b_arroz')?.quantity).toBe(3); // older than local: kept
    expect(after.locations.filter((l) => l.name === 'Attic')).toHaveLength(1);
    expect(after.products.find((p) => p.name === 'Velas')).toBeTruthy();
  });

  it('a row edited later than the phone wins under Keep newest', async () => {
    const { token } = await ok('mine.csv', await editedArroz('2026-11-24T12:00:00.000Z'));
    const done = await service.apply(token, 'keepNewest');
    expect(done).toMatchObject({ added: 0, updated: 1 });
    expect((await readAll()).batches.find((b) => b.id === 'b_arroz')?.quantity).toBe(9);
  });

  it('Keep both adds the edited row as a separate batch', async () => {
    const { token } = await ok('mine.csv', await editedArroz(''));
    await service.apply(token, 'keepBoth');
    const arroz = (await readAll()).batches.filter((b) => b.productId === 'p_arroz' && b.deletedAt === null);
    expect(arroz.map((b) => b.quantity).sort()).toEqual([3, 9]);
  });
});

describe('the file picker', () => {
  it('accepts .json and .csv', async () => {
    expect(PICKER_ACCEPT.split(',')).toEqual(expect.arrayContaining(['.json', '.csv']));
    const picking = pickFile();
    const input = document.querySelector<HTMLInputElement>('input[type="file"]');
    expect(input).not.toBeNull();
    expect(input?.accept).toContain('.json');
    expect(input?.accept).toContain('.csv');
    input?.dispatchEvent(new Event('cancel'));
    expect(await picking).toBeNull();
    expect(document.querySelector('input[type="file"]')).toBeNull();
  });

  it('reads the chosen file', async () => {
    const picking = pickFile();
    const input = document.querySelector<HTMLInputElement>('input[type="file"]') as HTMLInputElement;
    const file = new File(['a,b'], 'x.csv', { type: 'text/csv' });
    Object.defineProperty(input, 'files', { value: [file] });
    input.dispatchEvent(new Event('change'));
    expect(await picking).toMatchObject({ name: 'x.csv', text: 'a,b', size: 3 });
  });
});
