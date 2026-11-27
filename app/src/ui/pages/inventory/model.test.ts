// SPDX-License-Identifier: GPL-3.0-only
// The Inventory view model over the canvas sample household (architecture.md Appendix A).
import { describe, expect, it } from 'vitest';
import {
  makeBatch,
  makeProduct,
  sampleBatches,
  sampleCategories,
  sampleProducts,
  sampleSettings,
  SAMPLE_TODAY,
} from '../../../../tests/fixtures/sample-household';
import {
  activeFilterCount,
  buildRows,
  DEFAULT_FILTERS,
  filterRows,
  filtersFromQuery,
  flatten,
  groupRows,
  normalize,
  showGroupTiles,
  sortRows,
  type Filters,
} from './model';

const input = {
  products: sampleProducts,
  batches: sampleBatches,
  categories: sampleCategories,
  settings: sampleSettings,
  today: SAMPLE_TODAY,
};
const collator = new Intl.Collator('en', { sensitivity: 'base', numeric: true });
const f = (patch: Partial<Filters>): Filters => ({ ...DEFAULT_FILTERS, ...patch });
const names = (rows: { product: { name: string } }[]) => rows.map((r) => r.product.name);

describe('groups and sums (§4.6, §8.3)', () => {
  const groups = groupRows(sortRows(buildRows(input), 'expiry', collator), sampleCategories, SAMPLE_TODAY);
  const byId = (id: string) => groups.find((g) => g.category.id === id)!;

  it('groups by category in category order, leaving out empty groups', () => {
    expect(groups.map((g) => g.category.id)).toEqual([
      'cat_water',
      'cat_food',
      'cat_medicine',
      'cat_light_power',
      'cat_fuel_cooking',
      'cat_pets',
    ]);
  });

  it('Water: 4 products, 52.5 L; Food: 9 products, 32,480 kcal; Medicine: 2 products', () => {
    expect([byId('cat_water').products, byId('cat_water').waterMl]).toEqual([4, 52_500]);
    expect([byId('cat_food').products, byId('cat_food').kcal]).toEqual([9, 32_480]);
    expect([byId('cat_medicine').products, byId('cat_medicine').waterMl, byId('cat_medicine').kcal]).toEqual([2, null, null]);
  });

  it('the default order is earliest due date, like the artboard', () => {
    expect(names(byId('cat_water').rows)).toEqual([
      'Jerrican 10 L',
      'Água mineral 1.5 L',
      'Água 0.5 L',
      'Água 5 L (garrafão)',
    ]);
    expect(names(byId('cat_food').rows)).toEqual([
      'Leite UHT meio-gordo 1 L',
      'Bolachas Maria 200 g',
      'Barras de cereais',
      'Esparguete 500 g',
      'Pêssego em calda 820 g',
      'Arroz agulha 1 kg',
      'Grão-de-bico cozido 540 g',
      'Atum em azeite 120 g',
      'Mel 500 g',
    ]);
  });

  it('flattens to a header then its rows, marking first and last', () => {
    const items = flatten(groups);
    expect(items).toHaveLength(6 + 20);
    expect(items[0]).toMatchObject({ kind: 'header' });
    expect(items[1]).toMatchObject({ kind: 'row', first: true, last: false });
    expect(items[4]).toMatchObject({ kind: 'row', first: false, last: true });
  });
});

describe('rows (§8.4, §8.10)', () => {
  const rows = buildRows(input);
  const row = (id: string) => rows.find((r) => r.product.id === id)!;

  it('earliest due date per product: refill for self-filled water, expiry otherwise', () => {
    expect(row('p_jerrican').due).toMatchObject({ kind: 'refill', daysLeft: 18, bucket: 'd30' });
    expect(row('p_leite').due).toMatchObject({ daysLeft: 4, bucket: 'd7' });
    expect(row('p_paracetamol').due).toMatchObject({ bucket: 'expired' });
    expect(row('p_mel').due).toMatchObject({ bucket: 'none' });
    expect(row('p_agua15').due).toMatchObject({ dueDate: '2027-03-31', bucket: 'later' });
  });

  it('sums quantity and lists the distinct locations', () => {
    expect(row('p_agua15')).toMatchObject({ quantity: 18, locationIds: ['loc_pantry', 'loc_garage'] });
    expect(row('p_atum')).toMatchObject({ quantity: 10, locationIds: ['loc_pantry'] });
  });

  it('"To complete" is needsDetails or an available suggestion', () => {
    expect(rows.filter((r) => r.toComplete).map((r) => r.product.id).sort()).toEqual(['p_barras', 'p_mel']);
    const suggested = buildRows({
      ...input,
      products: [makeProduct('p_s', { name: 'Sugerido', categoryId: 'cat_food', suggestionState: 'available' })],
    });
    expect(suggested[0]!.toComplete).toBe(true);
  });

  it('a placeholder stays in the list with quantity 0 and is not counted as a product', () => {
    const withPlaceholder = {
      ...input,
      products: [...sampleProducts, makeProduct('p_radio', { name: 'Rádio', categoryId: 'cat_light_power' })],
    };
    const placeholder = buildRows(withPlaceholder).find((r) => r.product.id === 'p_radio')!;
    expect(placeholder).toMatchObject({ quantity: 0, stocked: false, due: null });
    const group = groupRows(buildRows(withPlaceholder), sampleCategories, SAMPLE_TODAY).find(
      (g) => g.category.id === 'cat_light_power',
    )!;
    expect([group.rows.length, group.products]).toEqual([3, 2]);
  });

  it('a location filter keeps only that location batches, and drops placeholders', () => {
    const goBag = buildRows(input, 'loc_go_bag');
    expect(names(goBag).sort()).toEqual(
      ['Água 0.5 L', 'Fósforos', 'Kit de primeiros socorros', 'Lanterna', 'Pilhas AA'].sort(),
    );
    const agua = buildRows(input, 'loc_garage').find((r) => r.product.id === 'p_agua15')!;
    expect([agua.quantity, agua.batches.length]).toEqual([12, 1]);
  });
});

describe('search, filters and sort', () => {
  const rows = buildRows(input);

  it('normalises accents and case', () => {
    expect(normalize('Água Pêssego')).toBe('agua pessego');
  });

  it('is accent-insensitive in both directions', () => {
    expect(names(filterRows(rows, f({ query: 'agua' })))).toEqual([
      'Água mineral 1.5 L',
      'Água 0.5 L',
      'Água 5 L (garrafão)',
    ]);
    expect(names(filterRows(rows, f({ query: 'ÁGUA' })))).toHaveLength(3);
    expect(names(filterRows(rows, f({ query: 'pessego' })))).toEqual(['Pêssego em calda 820 g']);
    expect(names(filterRows(rows, f({ query: 'graodebico' })))).toEqual([]);
    expect(names(filterRows(rows, f({ query: 'grao de bico' })))).toEqual(['Grão-de-bico cozido 540 g']);
    expect(names(filterRows(rows, f({ query: 'grao bico' })))).toEqual(['Grão-de-bico cozido 540 g']);
  });

  it('matches the barcode and the brand', () => {
    expect(names(filterRows(rows, f({ query: '5601045300150' })))).toEqual(['Água mineral 1.5 L']);
    expect(names(filterRows(rows, f({ query: '56010453' })))).toEqual(['Água mineral 1.5 L']);
    const branded = buildRows({
      ...input,
      products: [makeProduct('p_b', { name: 'Bolacha', brand: 'Côte d’Or', categoryId: 'cat_food' })],
      batches: [makeBatch('b_b', { productId: 'p_b', locationId: 'loc_pantry', quantity: 1 })],
    });
    expect(filterRows(branded, f({ query: 'cote' }))).toHaveLength(1);
    expect(filterRows(branded, f({ query: 'nothing' }))).toHaveLength(0);
  });

  it('category chip and "To complete only"', () => {
    expect(filterRows(rows, f({ categoryId: 'cat_water' }))).toHaveLength(4);
    expect(names(filterRows(rows, f({ toComplete: true }))).sort()).toEqual(['Barras de cereais', 'Mel 500 g']);
    expect(filterRows(rows, f({ categoryId: 'cat_water', toComplete: true }))).toHaveLength(0);
  });

  it('sorts by name, earliest expiry (undated last) and recently added', () => {
    const food = filterRows(rows, f({ categoryId: 'cat_food' }));
    expect(names(sortRows(food, 'name', collator))).toEqual([
      'Arroz agulha 1 kg',
      'Atum em azeite 120 g',
      'Barras de cereais',
      'Bolachas Maria 200 g',
      'Esparguete 500 g',
      'Grão-de-bico cozido 540 g',
      'Leite UHT meio-gordo 1 L',
      'Mel 500 g',
      'Pêssego em calda 820 g',
    ]);
    expect(names(sortRows(food, 'expiry', collator)).slice(0, 2)).toEqual([
      'Leite UHT meio-gordo 1 L',
      'Bolachas Maria 200 g',
    ]);
    expect(names(sortRows(food, 'expiry', collator)).at(-1)).toBe('Mel 500 g');

    const water = filterRows(rows, f({ categoryId: 'cat_water' }));
    // Água mineral has a batch created on 12 Sep 2026 (the others 12 Sep as well, later ids tie by name).
    const added = sortRows(water, 'added', collator);
    expect(added[0]!.addedAt >= added[1]!.addedAt).toBe(true);
    const newer = buildRows({
      ...input,
      batches: [
        ...sampleBatches,
        makeBatch('b_new', {
          productId: 'p_agua5',
          locationId: 'loc_pantry',
          quantity: 1,
          expiryDate: '2030-01-31',
          expiryPrecision: 'month',
          createdAt: '2026-11-20T10:00:00.000Z',
        }),
      ],
    });
    expect(names(sortRows(filterRows(newer, f({ categoryId: 'cat_water' })), 'added', collator))[0]).toBe(
      'Água 5 L (garrafão)',
    );
  });

  it('"Checklist items only" keeps the products linked to an essentials line', () => {
    expect(names(filterRows(rows, f({ checklist: true }))).sort()).toEqual([
      'Kit de primeiros socorros',
      'Lanterna',
      'Paracetamol 500 mg',
    ]);
    expect(activeFilterCount(f({ checklist: true, toComplete: true }))).toBe(2);
  });

  it('reads the Dashboard links: ?filter=notCounted and ?view=checklist; keeps the sort', () => {
    const current = f({ sort: 'name', query: 'agua', locationId: 'loc_pantry' });
    expect(filtersFromQuery('?filter=notCounted', current)).toEqual({ ...DEFAULT_FILTERS, sort: 'name', toComplete: true });
    expect(filtersFromQuery('?view=checklist', current)).toEqual({ ...DEFAULT_FILTERS, sort: 'name', checklist: true });
    expect(filtersFromQuery('?location=loc_garage', current)).toEqual({ ...DEFAULT_FILTERS, sort: 'name', locationId: 'loc_garage' });
    expect(filtersFromQuery('?category=cat_water', current)).toEqual({ ...DEFAULT_FILTERS, sort: 'name', categoryId: 'cat_water' });
    expect(filtersFromQuery('', current)).toBeNull();
    expect(filtersFromQuery('?filter=other', current)).toBeNull();
  });

  it('counts the sheet filters (location, to complete), not the sort or the search', () => {
    expect(activeFilterCount(DEFAULT_FILTERS)).toBe(0);
    expect(activeFilterCount(f({ locationId: 'loc_pantry' }))).toBe(1);
    expect(activeFilterCount(f({ locationId: 'loc_pantry', toComplete: true }))).toBe(2);
    expect(activeFilterCount(f({ sort: 'name', query: 'x', categoryId: 'cat_food' }))).toBe(0);
  });
});

describe('group header photo tiles', () => {
  it('only in the plain grouped list', () => {
    expect(showGroupTiles(DEFAULT_FILTERS)).toBe(true);
    expect(showGroupTiles(f({ sort: 'name' }))).toBe(true);
    expect(showGroupTiles(f({ query: 'agua' }))).toBe(false);
    expect(showGroupTiles(f({ query: '   ' }))).toBe(true);
    expect(showGroupTiles(f({ sort: 'added' }))).toBe(false);
    expect(showGroupTiles(f({ categoryId: 'cat_water' }))).toBe(false);
  });

  it('flatten marks the headers', () => {
    const groups = groupRows(buildRows(input), sampleCategories, SAMPLE_TODAY);
    expect(flatten(groups).filter((i) => i.kind === 'header' && i.tile)).toHaveLength(0);
    expect(flatten(groups, true).filter((i) => i.kind === 'header' && i.tile)).toHaveLength(groups.length);
  });
});
