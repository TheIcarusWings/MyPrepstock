// SPDX-License-Identifier: GPL-3.0-only
// CSV (docs/architecture.md 10.5.2): BOM, CRLF, RFC 4180 quoting, the formula guard, and the
// round trip of the import fixture.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { fixtureDeviceData } from '../../../tests/fixtures/import/build';
import enLocations from '../../i18n/locales/en/locations.json';
import { classifyImport } from '../../domain/importMerge';
import type { Category, Location } from '../../domain/types';
import { BOM, guardFormula, parseCsv, unguardFormula, writeCsv } from './csv';
import { buildInventoryCsv, CSV_HEADER, parseInventoryCsv } from './csvInventory';

const label = (l: Location) => l.name ?? (enLocations as Record<string, string>)[l.nameKey ?? ''] ?? '';
const read = (name: string) => readFileSync(join(import.meta.dirname, '..', '..', '..', 'tests', 'fixtures', 'import', name), 'utf-8');

describe('CSV text', () => {
  it('starts with a BOM and ends every row with CRLF', () => {
    const text = writeCsv([['a', 'b'], ['1', '2']]);
    expect(text.startsWith(BOM)).toBe(true);
    expect(text).toBe(`${BOM}a,b\r\n1,2\r\n`);
    expect(text.replace(/\r\n/g, '')).not.toMatch(/[\r\n]/);
  });

  it('quotes cells with commas, quotes and line breaks (RFC 4180)', () => {
    expect(writeCsv([['a,b', 'say "hi"', 'two\nlines', 'plain']])).toBe(`${BOM}"a,b","say ""hi""","two\nlines",plain\r\n`);
  });

  it('parses what it writes, whatever the cells hold', () => {
    const rows = [
      ['product_name', 'notes'],
      ['Leite, UHT', 'say "hi"\r\nand again'],
      ['', 'ünïcode ✓'],
      ['last', ''],
    ];
    expect(parseCsv(writeCsv(rows))).toEqual(rows);
  });

  it('parses LF and CR line ends, a missing final line break and blank lines', () => {
    expect(parseCsv('a,b\n1,2\n\n3,4')).toEqual([['a', 'b'], ['1', '2'], ['3', '4']]);
    expect(parseCsv('a,b\r1,2\r')).toEqual([['a', 'b'], ['1', '2']]);
    expect(parseCsv('')).toEqual([]);
    expect(parseCsv(`${BOM}"a"\r\n`)).toEqual([['a']]);
  });

  it('guards cells that start with =, +, - or @ and removes the guard on the way back', () => {
    for (const cell of ['=SUM(A1)', '+1', '-2', '@x', '=HYPERLINK("http://x")']) {
      const guarded = guardFormula(cell);
      expect(guarded).toBe(`'${cell}`);
      expect(unguardFormula(guarded)).toBe(cell);
    }
    expect(guardFormula('Leite')).toBe('Leite');
    expect(guardFormula("'quoted")).toBe("'quoted");
    expect(unguardFormula("'quoted")).toBe("'quoted");
  });
});

describe('inventory CSV', () => {
  const device = fixtureDeviceData();
  const text = buildInventoryCsv(device, label);

  it('has the fixed English header and one row per live batch', () => {
    const rows = parseCsv(text);
    expect(rows[0]).toEqual([...CSV_HEADER]);
    expect(rows).toHaveLength(1 + 25);
    expect(text.startsWith(BOM)).toBe(true);
    expect(text.endsWith('\r\n')).toBe(true);
  });

  it('is sorted by location, then product name, then expiry date', () => {
    const rows = parseCsv(text).slice(1);
    const where = rows.map((r) => r[10]);
    expect(where.slice(0, 15)).toEqual(Array(15).fill('Pantry'));
    expect(where.slice(15, 19)).toEqual(Array(4).fill('Garage'));
    const garage = rows.slice(15, 19).map((r) => r[0] ?? '');
    expect(garage).toEqual([...garage].sort((a, b) => a.localeCompare(b, 'en')));
    const agua = rows.filter((r) => r[0] === 'Água mineral 1.5 L');
    expect(agua.map((r) => r[11])).toEqual(['2027-03-31', '2027-11-30']);
  });

  it('writes the barcode as text, the category key, the unit label, and the effective energy', () => {
    const byName = new Map(parseCsv(text).slice(1).map((r) => [r[0], r]));
    expect(byName.get('Água mineral 1.5 L')?.[2]).toBe('5601045300150');
    expect(byName.get('Água mineral 1.5 L')?.[3]).toBe('water');
    expect(byName.get('Lanterna')?.[6]).toBe('torch');
    expect(byName.get('Atum em azeite 120 g')?.[9]).toBe('230');
    expect(byName.get('Jerrican 10 L')).toMatchObject({ 4: 'waterContainer', 13: '2026-06-12' });
  });

  it('guards text cells that could run as formulas', () => {
    const data = structuredClone(device);
    const first = data.products[0];
    if (!first) throw new Error('no product');
    first.name = '=1+1';
    first.notes = '@home';
    first.brand = '-x';
    const rows = parseCsv(buildInventoryCsv(data, label));
    const row = rows.find((r) => r[15] === first.id);
    expect(row?.[0]).toBe("'=1+1");
    expect(row?.[1]).toBe("'-x");
    expect(row?.[14]).toBe("'@home");
  });

  it('round-trips the fixture: read back against the same phone, every product is unchanged', () => {
    const read1 = parseInventoryCsv(text, {
      local: device,
      now: '2026-11-24T09:00:00.000Z',
      newId: () => 'unused',
      categoryLabels: (c: Category) => (c.name ? [c.name] : []),
      locationLabels: (l: Location) => [label(l)],
    });
    if (!read1.ok) throw new Error(JSON.stringify(read1));
    expect(read1.data.products).toHaveLength(20);
    expect(read1.data.batches).toHaveLength(25);
    expect(read1.data.categories).toEqual([]);
    expect(read1.data.locations).toEqual([]);
    const preview = classifyImport({ kind: 'csv', data: read1.data }, device, { fileName: 'x.csv', createdAt: null });
    expect(preview.unchanged).toHaveLength(20);
    expect(preview.added).toEqual([]);
    expect(preview.conflicts).toEqual([]);
    // Every batch came back with its quantity, dates and place.
    for (const b of device.batches) {
      const back = read1.data.batches.find((x) => x.id === b.id);
      expect(back).toMatchObject({
        quantity: b.quantity,
        expiryDate: b.expiryDate,
        expiryPrecision: b.expiryPrecision,
        filledOn: b.filledOn,
        locationId: b.locationId,
        productId: b.productId,
        updatedAt: b.updatedAt,
      });
    }
  });

  it('the committed fixture file is the same export', () => {
    expect(read('fixture-inventory.csv')).toBe(text);
  });
});

describe('reading a CSV', () => {
  const ctx = (over: Partial<Parameters<typeof parseInventoryCsv>[1]> = {}) => {
    let n = 0;
    return {
      local: fixtureDeviceData(),
      now: '2026-11-24T09:00:00.000Z',
      newId: () => `gen-${(n += 1)}`,
      categoryLabels: (c: Category) => (c.name ? [c.name] : []),
      locationLabels: (l: Location) => [label(l)],
      ...over,
    };
  };

  it('needs product_name and quantity; unknown columns are ignored; missing ones take defaults', () => {
    const result = parseInventoryCsv('product_name,quantity,colour\r\nCandles,4,red\r\n', ctx());
    if (!result.ok) throw new Error('rejected');
    expect(result.data.products).toHaveLength(1);
    expect(result.data.products[0]).toMatchObject({ name: 'Candles', categoryId: 'cat_tools_other', unit: 'unit', source: 'manual' });
    expect(result.data.batches[0]).toMatchObject({ quantity: 4, locationId: 'loc_pantry', expiryDate: null, expiryPrecision: 'none' });
    expect(parseInventoryCsv('name,qty\r\nx,1\r\n', ctx())).toEqual({ ok: false, error: 'notMyPrepstock' });
  });

  it('creates a location or custom category whose name does not exist, once per name', () => {
    const text = 'product_name,quantity,category,location\r\nA,1,Garden,Shed\r\nB,2,garden,shed\r\nC,3,food,Garage\r\n';
    const result = parseInventoryCsv(text, ctx());
    if (!result.ok) throw new Error('rejected');
    expect(result.data.locations.map((l) => l.name)).toEqual(['Shed']);
    expect(result.data.categories.map((c) => c.name)).toEqual(['Garden']);
    expect(result.data.products.map((p) => p.categoryId)).toEqual([result.data.categories[0]?.id, result.data.categories[0]?.id, 'cat_food']);
    expect(result.data.batches[2]?.locationId).toBe('loc_garage');
  });

  it('one product on several rows, and rows with the same batch key add up', () => {
    const text = 'product_name,quantity,location,expiry_date\r\nRice,2,Pantry,2028-01-01\r\nRice,3,Pantry,2028-01-01\r\nRice,1,Garage,\r\n';
    const result = parseInventoryCsv(text, ctx());
    if (!result.ok) throw new Error('rejected');
    expect(result.data.products).toHaveLength(1);
    expect(result.data.batches.map((b) => b.quantity)).toEqual([5, 1]);
  });

  it('removes the formula guard from text cells', () => {
    const result = parseInventoryCsv("product_name,quantity\r\n'=1+1,1\r\n", ctx());
    if (!result.ok) throw new Error('rejected');
    expect(result.data.products[0]?.name).toBe('=1+1');
  });

  it('rejects the whole file at the first bad row, naming it', () => {
    const bad = (text: string) => parseInventoryCsv(text, ctx());
    expect(bad('product_name,quantity\r\nOk,1\r\nBad,zero\r\n')).toEqual({
      ok: false,
      error: 'invalid',
      detail: { table: 'csv', row: 3, field: 'quantity', problem: 'number' },
    });
    expect(bad('product_name,quantity,expiry_date\r\nOk,1,2026-02-31\r\n')).toMatchObject({ detail: { row: 2, field: 'expiry_date', problem: 'date' } });
    expect(bad('product_name,quantity,barcode\r\nOk,1,5.60105E+12\r\n')).toMatchObject({ detail: { row: 2, field: 'barcode' } });
    expect(bad('product_name,quantity\r\n,1\r\n')).toMatchObject({ detail: { row: 2, field: 'product_name', problem: 'missing' } });
  });

  it('empty files', () => {
    expect(parseInventoryCsv('', ctx())).toEqual({ ok: false, error: 'empty' });
    expect(parseInventoryCsv('product_name,quantity\r\n', ctx())).toEqual({ ok: false, error: 'empty' });
  });
});
