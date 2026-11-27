// SPDX-License-Identifier: GPL-3.0-only
// Inventory view model (docs/architecture.md 4.6, 8.4, 8.10, 19 T9): pure functions from the
// inventory snapshot to rows, filters, sorting and category groups. No React, no i18n.
import { distinctDueDates, earliestDue, dueInfo } from '../../../domain/expiry';
import { needsCheck } from '../../../domain/labelCheck';
import { unitKcal } from '../../../domain/product';
import { isCountable } from '../../../domain/readiness';
import type {
  Batch,
  Category,
  DueInfo,
  Id,
  LocalDate,
  Product,
  Settings,
} from '../../../domain/types';

export type SortKey = 'expiry' | 'name' | 'added';

export interface Filters {
  query: string;
  categoryId: Id | null;
  locationId: Id | null;
  toComplete: boolean;
  /** Only products linked to an essentials checklist line (`?view=checklist`). */
  checklist: boolean;
  /**
   * Only products with no usable weight (`?filter=noWeight`, the bag's "4 items have no weight",
   * go-bag G 8.9 item 5): not water with a volume, and no `massG`.
   */
  noWeight: boolean;
  /**
   * Only products whose size and energy were never confirmed (docs/design/label-check.md §3.6,
   * owner decision 5; `?filter=notChecked`).
   */
  notChecked: boolean;
  sort: SortKey;
}

export const DEFAULT_FILTERS: Filters = {
  query: '',
  categoryId: null,
  locationId: null,
  toComplete: false,
  checklist: false,
  noWeight: false,
  notChecked: false,
  sort: 'expiry',
};

/**
 * Filters asked for by a link into the tab (the Dashboard gap rows, docs/architecture.md 19 T8):
 * `?filter=notCounted` shows "To complete only", the closest filter to "not counted in the cover";
 * `?view=checklist` shows the products on the essentials checklist (placeholders included);
 * `?location=<id>` and `?category=<id>` (the Kit review checks) show one place or one category. `null`
 * when the query asks for nothing, so the filters the user chose stay as they are.
 */
export function filtersFromQuery(search: string, current: Filters): Filters | null {
  const params = new URLSearchParams(search);
  const base = { ...DEFAULT_FILTERS, sort: current.sort };
  if (params.get('filter') === 'notCounted') return { ...base, toComplete: true };
  if (params.get('filter') === 'noWeight') return { ...base, noWeight: true };
  if (params.get('filter') === 'notChecked') return { ...base, notChecked: true };
  if (params.get('view') === 'checklist') return { ...base, checklist: true };
  // Kit review (T13): one location's batches, or one category.
  const locationId = params.get('location');
  const categoryId = params.get('category');
  if (locationId || categoryId) return { ...base, locationId: locationId || null, categoryId: categoryId || null };
  return null;
}

/** The number on the Filter button: the filters in the sheet (location, to complete), not the sort. */
export function activeFilterCount(f: Filters): number {
  return (
    (f.locationId !== null ? 1 : 0) + (f.toComplete ? 1 : 0) + (f.checklist ? 1 : 0) + (f.noWeight ? 1 : 0) + (f.notChecked ? 1 : 0)
  );
}

/** Anything that narrows the list: search, category chip or a sheet filter. */
export function isNarrowed(f: Filters): boolean {
  return normalize(f.query).trim() !== '' || f.categoryId !== null || activeFilterCount(f) > 0;
}

/** Lower case with accents removed, so "agua" finds "Água". */
export function normalize(text: string): string {
  return text.normalize('NFD').replace(/\p{M}+/gu, '').toLowerCase();
}

export interface InventoryRow {
  product: Product;
  category: Category | undefined;
  /** Live batches shown in this row (only those in the filtered location, when one is chosen). */
  batches: Batch[];
  quantity: number;
  /** Distinct location ids of the batches. */
  locationIds: Id[];
  /** Earliest due date of the batches (§8.4); `null` for a placeholder. */
  due: DueInfo | null;
  /** Newest batch creation, else the product's: "recently added". */
  addedAt: string;
  /** "To complete" badge: `needsDetails` or an available suggestion (§8.10). */
  toComplete: boolean;
  /** At least one live batch. A placeholder (checklist item, or last unit used) has none (§4.6). */
  stocked: boolean;
  /** label-check.md §3.6: the size and energy were never confirmed. No badge on the row. */
  notChecked: boolean;
  /** label-check.md §6.4: distinct due dates of the row's batches ("3 dates · first Mar 2028"). */
  dates: number;
  searchText: string;
}

export interface InventoryInput {
  products: readonly Product[];
  batches: readonly Batch[];
  categories: readonly Category[];
  settings: Pick<Settings, 'alertThresholds' | 'waterRotationMonths'>;
  today: LocalDate;
}

/** One row per live product. With a location chosen, rows hold only that location's batches. */
export function buildRows(input: InventoryInput, locationId: Id | null = null): InventoryRow[] {
  const categoryById = new Map(input.categories.map((c) => [c.id, c]));
  const batchesOf = new Map<Id, Batch[]>();
  for (const b of input.batches) {
    if (b.deletedAt !== null || b.quantity < 1) continue;
    if (locationId !== null && b.locationId !== locationId) continue;
    const list = batchesOf.get(b.productId);
    if (list) list.push(b);
    else batchesOf.set(b.productId, [b]);
  }

  const rows: InventoryRow[] = [];
  for (const product of input.products) {
    if (product.deletedAt !== null) continue;
    const batches = batchesOf.get(product.id) ?? [];
    // A placeholder has no batch in any location, so a location filter hides it.
    if (locationId !== null && batches.length === 0) continue;
    const infos = batches.map((b) => dueInfo(b, product, input.settings, input.today));
    rows.push({
      product,
      category: categoryById.get(product.categoryId),
      batches,
      quantity: batches.reduce((sum, b) => sum + b.quantity, 0),
      locationIds: [...new Set(batches.map((b) => b.locationId))],
      due: earliestDue(infos),
      addedAt: batches.reduce((latest, b) => (b.createdAt > latest ? b.createdAt : latest), product.createdAt),
      toComplete: product.needsDetails === 1 || product.suggestionState === 'available',
      stocked: batches.length > 0,
      notChecked: needsCheck(product, categoryById.get(product.categoryId)?.role),
      dates: distinctDueDates(infos),
      searchText: normalize([product.name, product.brand ?? '', product.barcode ?? ''].join(' ')),
    });
  }
  return rows;
}

/** Search (every word must match name, brand or barcode), category chip, "To complete only" and
 *  "Checklist items only". */
export function filterRows(rows: readonly InventoryRow[], f: Filters): InventoryRow[] {
  const words = normalize(f.query).split(/\s+/).filter(Boolean);
  return rows.filter(
    (r) =>
      (f.categoryId === null || r.product.categoryId === f.categoryId) &&
      (!f.toComplete || r.toComplete) &&
      (!f.checklist || r.product.essentialId !== null) &&
      (!f.noWeight || hasNoWeight(r)) &&
      (!f.notChecked || r.notChecked) &&
      words.every((w) => r.searchText.includes(w)),
  );
}

/** Go-bag G 3.6 rule 1: neither a water volume nor a mass, so the weight estimate leaves it out. */
export function hasNoWeight(row: Pick<InventoryRow, 'product' | 'category'>): boolean {
  const water = row.category?.role === 'water' && row.product.volumeMl !== null;
  return !water && row.product.massG === null;
}

export function sortRows(
  rows: readonly InventoryRow[],
  sort: SortKey,
  collator: Intl.Collator,
): InventoryRow[] {
  const byName = (a: InventoryRow, b: InventoryRow) =>
    collator.compare(a.product.name, b.product.name) || (a.product.id < b.product.id ? -1 : 1);
  const sorted = [...rows];
  switch (sort) {
    case 'name':
      return sorted.sort(byName);
    case 'added':
      return sorted.sort((a, b) =>
        a.addedAt === b.addedAt ? byName(a, b) : a.addedAt < b.addedAt ? 1 : -1,
      );
    case 'expiry':
      return sorted.sort((a, b) => {
        const da = a.due?.dueDate ?? null;
        const db = b.due?.dueDate ?? null;
        if (da === db) return byName(a, b);
        if (da === null) return 1;
        if (db === null) return -1;
        return da < db ? -1 : 1;
      });
  }
}

export interface Group {
  category: Category;
  rows: InventoryRow[];
  /** Products with stock: placeholders are not counted (§4.6). */
  products: number;
  /** Countable water, in ml (water categories). `null` when there is none to show. */
  waterMl: number | null;
  /** Countable energy, in kcal (food categories). `null` when there is none to show. */
  kcal: number | null;
}

/** Rows grouped by category in category order; empty groups are left out. */
export function groupRows(
  rows: readonly InventoryRow[],
  categories: readonly Category[],
  today: LocalDate,
): Group[] {
  const ordered = [...categories].sort(
    (a, b) => a.sortOrder - b.sortOrder || (a.id < b.id ? -1 : 1),
  );
  const groups: Group[] = [];
  for (const category of ordered) {
    const own = rows.filter((r) => r.product.categoryId === category.id);
    if (own.length === 0) continue;
    let water = 0;
    let kcal = 0;
    for (const r of own) {
      const perUnit =
        category.role === 'water'
          ? r.product.volumeMl
          : category.role === 'food'
            ? unitKcal(r.product)
            : null;
      if (perUnit === null) continue;
      const units = r.batches.filter((b) => isCountable(b, today)).reduce((s, b) => s + b.quantity, 0);
      if (category.role === 'water') water += units * perUnit;
      else kcal += units * perUnit;
    }
    groups.push({
      category,
      rows: own,
      products: own.filter((r) => r.stocked).length,
      waterMl: category.role === 'water' && water > 0 ? water : null,
      kcal: category.role === 'food' && kcal > 0 ? kcal : null,
    });
  }
  return groups;
}

/** The flat list the screen renders: a header per group, then its rows. */
export type ListItem =
  | { kind: 'header'; key: string; group: Group; tile: boolean }
  | { kind: 'row'; key: string; row: InventoryRow; first: boolean; last: boolean };

export function flatten(groups: readonly Group[], tile = false): ListItem[] {
  const items: ListItem[] = [];
  for (const group of groups) {
    items.push({ kind: 'header', key: `h:${group.category.id}`, group, tile });
    group.rows.forEach((row, i) => {
      items.push({
        kind: 'row',
        key: row.product.id,
        row,
        first: i === 0,
        last: i === group.rows.length - 1,
      });
    });
  }
  return items;
}

/**
 * Whether the group headers carry a category photo tile (docs/design/photo-tiles.md section 2): only
 * in the plain grouped list. Hidden while searching, when the list is sorted by date added (the
 * order then runs through time, not through the categories) and when one category is selected (the
 * chip already names it).
 */
export function showGroupTiles(f: Pick<Filters, 'query' | 'sort' | 'categoryId'>): boolean {
  return f.query.trim() === '' && f.sort !== 'added' && f.categoryId === null;
}

/** Rows above this count are windowed (§19 T9). */
export const VIRTUALISE_ABOVE = 100;
export const HEADER_HEIGHT = 44;
/** A header with its 56 px photo tile: 16 above, 56, 8 below (the list measures the real height). */
export const HEADER_HEIGHT_TILE = 80;
export const ROW_HEIGHT = { ios: 60, md: 64 } as const;
