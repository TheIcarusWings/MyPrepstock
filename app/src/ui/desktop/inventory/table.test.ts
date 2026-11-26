// SPDX-License-Identifier: GPL-3.0-only
// The desktop Inventory table over the sample household (docs/design/desktop-web.md §4.2; owner
// decision 9): grouped by category by default, rows by earliest expiry; one click sorts by a column.
import { describe, expect, it } from 'vitest';
import {
  sampleBatches,
  sampleCategories,
  sampleProducts,
  sampleSettings,
  SAMPLE_TODAY,
} from '../../../../tests/fixtures/sample-household';
import { buildRows, groupRows, sortRows, type InventoryRow } from '../../pages/inventory/model';
import { DEFAULT_SORT, parseSort, type TableSort } from '../prefs';
import { ariaSort, nextSort, rowIds, sortTable, tableItems } from './table';

const collator = new Intl.Collator('en', { sensitivity: 'base', numeric: true });
const rows = buildRows({
  products: sampleProducts,
  batches: sampleBatches,
  categories: sampleCategories,
  settings: sampleSettings,
  today: SAMPLE_TODAY,
});
const locationLabel = (row: InventoryRow) => (row.locationIds.length > 1 ? '2 places' : (row.locationIds[0] ?? ''));
const items = (sort: TableSort) =>
  tableItems({ rows, categories: sampleCategories, today: SAMPLE_TODAY, sort, collator, locationLabel });
const name = (id: string) => sampleProducts.find((p) => p.id === id)?.name;

describe('default: grouped by category, like the phone', () => {
  it('is the default sort', () => {
    expect(DEFAULT_SORT).toEqual({ column: 'category', dir: 'asc' });
  });

  it('has a header row per category in category order, with the phone list order inside', () => {
    const list = items(DEFAULT_SORT);
    const phone = groupRows(sortRows(rows, 'expiry', collator), sampleCategories, SAMPLE_TODAY);
    const headers = list.filter((i) => i.kind === 'group').map((i) => (i.kind === 'group' ? i.group.category.id : ''));
    expect(headers).toEqual(phone.map((g) => g.category.id));
    expect(rowIds(list)).toEqual(phone.flatMap((g) => g.rows.map((r) => r.product.id)));
    expect(list[0]?.kind).toBe('group');
  });

  it('reverses the group order when the category column is sorted descending', () => {
    const asc = items(DEFAULT_SORT).filter((i) => i.kind === 'group');
    const desc = items({ column: 'category', dir: 'desc' }).filter((i) => i.kind === 'group');
    expect(desc.map((i) => i.key)).toEqual([...asc].reverse().map((i) => i.key));
  });
});

describe('one click sorts the whole table by a column', () => {
  it('has no group rows once sorted by another column', () => {
    for (const column of ['name', 'quantity', 'location', 'expiry'] as const) {
      expect(items({ column, dir: 'asc' }).some((i) => i.kind === 'group'), column).toBe(false);
      expect(rowIds(items({ column, dir: 'asc' }))).toHaveLength(rows.length);
    }
  });

  it('sorts by name, both ways', () => {
    const asc = rowIds(items({ column: 'name', dir: 'asc' })).map(name);
    expect(asc).toEqual([...asc].sort((a, b) => collator.compare(a ?? '', b ?? '')));
    expect(rowIds(items({ column: 'name', dir: 'desc' })).map(name)).toEqual([...asc].reverse());
  });

  it('sorts by quantity', () => {
    const quantities = sortTable(rows, { column: 'quantity', dir: 'asc' }, collator, locationLabel).map((r) => r.quantity);
    expect(quantities).toEqual([...quantities].sort((a, b) => a - b));
    const down = sortTable(rows, { column: 'quantity', dir: 'desc' }, collator, locationLabel).map((r) => r.quantity);
    expect(down).toEqual([...quantities].sort((a, b) => b - a));
  });

  it('sorts by earliest expiry with undated rows last in both directions', () => {
    for (const dir of ['asc', 'desc'] as const) {
      const sorted = sortTable(rows, { column: 'expiry', dir }, collator, locationLabel);
      const dates = sorted.map((r) => r.due?.dueDate ?? null);
      const firstNull = dates.indexOf(null);
      if (firstNull !== -1) expect(dates.slice(firstNull).every((d) => d === null), dir).toBe(true);
      const dated = dates.filter((d): d is string => d !== null);
      const expected = [...dated].sort();
      expect(dated).toEqual(dir === 'asc' ? expected : expected.reverse());
    }
  });

  it('sorts by location, rows in several places after the single places', () => {
    const sorted = sortTable(rows, { column: 'location', dir: 'asc' }, collator, locationLabel);
    const many = sorted.map((r) => r.locationIds.length > 1);
    const first = many.indexOf(true);
    if (first !== -1) expect(many.slice(first).every(Boolean)).toBe(true);
  });
});

describe('column headers', () => {
  it('flips the direction on the same column and starts ascending on another', () => {
    expect(nextSort({ column: 'name', dir: 'asc' }, 'name')).toEqual({ column: 'name', dir: 'desc' });
    expect(nextSort({ column: 'name', dir: 'desc' }, 'name')).toEqual({ column: 'name', dir: 'asc' });
    expect(nextSort({ column: 'name', dir: 'desc' }, 'expiry')).toEqual({ column: 'expiry', dir: 'asc' });
  });

  it('carries aria-sort on the sorted column only', () => {
    expect(ariaSort({ column: 'expiry', dir: 'asc' }, 'expiry')).toBe('ascending');
    expect(ariaSort({ column: 'expiry', dir: 'desc' }, 'expiry')).toBe('descending');
    expect(ariaSort({ column: 'expiry', dir: 'asc' }, 'name')).toBe('none');
  });

  it('parses the remembered sort, falling back to the default', () => {
    expect(parseSort('quantity:desc')).toEqual({ column: 'quantity', dir: 'desc' });
    expect(parseSort(null)).toEqual(DEFAULT_SORT);
    expect(parseSort('nonsense')).toEqual(DEFAULT_SORT);
    expect(parseSort('name:sideways')).toEqual(DEFAULT_SORT);
  });
});
