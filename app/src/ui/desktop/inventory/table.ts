// SPDX-License-Identifier: GPL-3.0-only
// The view model of the desktop Inventory table (docs/design/desktop-web.md §4.2; owner decision 9):
// grouped by category like the phone by default, rows inside a group by earliest expiry; one click
// on a column header sorts the whole table by expiry, name, quantity or location instead. Pure: no
// React, no i18n (the location label is passed in).
import type { Category, LocalDate } from '../../../domain/types';
import { groupRows, sortRows, type Group, type InventoryRow } from '../../pages/inventory/model';
import type { SortColumn, TableSort } from '../prefs';

export type TableItem =
  | { kind: 'group'; key: string; group: Group }
  | { kind: 'row'; key: string; row: InventoryRow };

export interface TableInput {
  rows: readonly InventoryRow[];
  categories: readonly Category[];
  today: LocalDate;
  sort: TableSort;
  collator: Intl.Collator;
  /** The location cell's text of a row (one name, or "2 places"). */
  locationLabel: (row: InventoryRow) => string;
}

function compareBy(
  column: Exclude<SortColumn, 'category'>,
  collator: Intl.Collator,
  locationLabel: (row: InventoryRow) => string,
): (a: InventoryRow, b: InventoryRow) => number {
  switch (column) {
    case 'name':
      return (a, b) => collator.compare(a.product.name, b.product.name);
    case 'quantity':
      return (a, b) => a.quantity - b.quantity;
    case 'location':
      return (a, b) => {
        // A row in several places sorts after the single places.
        const many = Number(a.locationIds.length > 1) - Number(b.locationIds.length > 1);
        return many || collator.compare(locationLabel(a), locationLabel(b));
      };
    case 'expiry':
      return (a, b) => {
        const da = a.due?.dueDate ?? null;
        const db = b.due?.dueDate ?? null;
        if (da === db) return 0;
        return da === null ? 1 : db === null ? -1 : da < db ? -1 : 1;
      };
  }
}

/** Rows sorted by one column; ties by name, then id, so the order is stable. */
export function sortTable(
  rows: readonly InventoryRow[],
  sort: { column: Exclude<SortColumn, 'category'>; dir: 'asc' | 'desc' },
  collator: Intl.Collator,
  locationLabel: (row: InventoryRow) => string,
): InventoryRow[] {
  const primary = compareBy(sort.column, collator, locationLabel);
  const byName = (a: InventoryRow, b: InventoryRow) =>
    collator.compare(a.product.name, b.product.name) || (a.product.id < b.product.id ? -1 : a.product.id > b.product.id ? 1 : 0);
  const sign = sort.dir === 'asc' ? 1 : -1;
  return [...rows].sort((a, b) => {
    // Undated rows stay at the end in both directions.
    if (sort.column === 'expiry') {
      const na = a.due?.dueDate == null;
      const nb = b.due?.dueDate == null;
      if (na !== nb) return na ? 1 : -1;
    }
    return sign * primary(a, b) || byName(a, b);
  });
}

/** The rows of the table: group header rows when grouped by category, else one flat sorted list. */
export function tableItems(input: TableInput): TableItem[] {
  const { rows, categories, today, sort, collator, locationLabel } = input;
  if (sort.column === 'category') {
    const groups = groupRows(sortRows(rows, 'expiry', collator), categories, today);
    if (sort.dir === 'desc') groups.reverse();
    return groups.flatMap((group): TableItem[] => [
      { kind: 'group', key: `g:${group.category.id}`, group },
      ...group.rows.map((row): TableItem => ({ kind: 'row', key: row.product.id, row })),
    ]);
  }
  return sortTable(rows, { column: sort.column, dir: sort.dir }, collator, locationLabel).map((row) => ({
    kind: 'row',
    key: row.product.id,
    row,
  }));
}

/** Clicking a header: the same column flips the direction, another column starts ascending. */
export function nextSort(current: TableSort, column: SortColumn): TableSort {
  if (current.column === column) return { column, dir: current.dir === 'asc' ? 'desc' : 'asc' };
  return { column, dir: 'asc' };
}

/** `aria-sort` of a column header. */
export function ariaSort(current: TableSort, column: SortColumn): 'ascending' | 'descending' | 'none' {
  if (current.column !== column) return 'none';
  return current.dir === 'asc' ? 'ascending' : 'descending';
}

/** The product ids in table order (for the keyboard selection). */
export function rowIds(items: readonly TableItem[]): string[] {
  return items.flatMap((i) => (i.kind === 'row' ? [i.row.product.id] : []));
}
