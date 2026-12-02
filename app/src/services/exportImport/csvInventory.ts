// SPDX-License-Identifier: GPL-3.0-only
// The inventory as a spreadsheet (docs/architecture.md 10.5.2): one row per live batch with fixed
// English headers, and the reverse: CSV rows to products and batches ready for the import merge
// (domain/importMerge.ts). Rows without `updated_at` count as older than anything on this phone.
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.
import { isLocalDate } from '../../domain/dates';
import type { ImportData } from '../../domain/importMerge';
import { needsDetailsFlag, unitKcal } from '../../domain/product';
import type {
  Batch,
  Category,
  ExpiryPrecision,
  Id,
  IsoInstant,
  Location,
  Product,
  UnitId,
} from '../../domain/types';
import { LOCATION_BAG_DEFAULTS } from '../../domain/types';
import { ValidationError, validateBatch, validateProduct } from '../../domain/validation';
import { guardFormula, parseCsv, unguardFormula, writeCsv } from './csv';
import type { ImportError, ImportErrorDetail } from './types';

export const CSV_HEADER = [
  'product_name',
  'brand',
  'barcode',
  'category',
  'kind',
  'quantity',
  'unit',
  'volume_ml',
  'mass_g',
  'kcal_per_unit',
  'location',
  'expiry_date',
  'expiry_precision',
  'filled_on',
  'notes',
  'product_id',
  'batch_id',
  'updated_at',
] as const;


const fold = (s: string): string => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const EPOCH = '1970-01-01T00:00:00.000Z';
const INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/;
const SAFE_ID = /^[A-Za-z0-9_-]{1,64}$/;
const UNIT_IDS: ReadonlySet<string> = new Set<UnitId>([
  'unit', 'bottle', 'can', 'carton', 'pack', 'jar', 'bar', 'bag', 'box',
  'tablet', 'kit', 'cartridge', 'battery', 'roll', 'container',
]);

/* ------------------------------------------------------------------ writer */

/** The spreadsheet export: live batches of live products, by location, then product name, then expiry. */
export function buildInventoryCsv(data: ImportData, locationLabel: (l: Location) => string): string {
  const categories = new Map(data.categories.map((c) => [c.id, c]));
  const locations = new Map(data.locations.map((l) => [l.id, l]));
  const products = new Map(data.products.filter((p) => p.deletedAt === null).map((p) => [p.id, p]));
  const rows: Array<{ batch: Batch; product: Product; where: Location | undefined }> = [];
  for (const batch of data.batches) {
    const product = products.get(batch.productId);
    if (batch.deletedAt === null && product) rows.push({ batch, product, where: locations.get(batch.locationId) });
  }
  rows.sort(
    (a, b) =>
      (a.where?.sortOrder ?? 0) - (b.where?.sortOrder ?? 0) ||
      a.product.name.localeCompare(b.product.name, 'en') ||
      (a.batch.expiryDate ?? '9999-99-99').localeCompare(b.batch.expiryDate ?? '9999-99-99') ||
      a.batch.id.localeCompare(b.batch.id),
  );
  const cells = rows.map(({ batch, product, where }): string[] => {
    const category = categories.get(product.categoryId);
    const kcal = unitKcal(product);
    const values: Record<(typeof CSV_HEADER)[number], string> = {
      product_name: product.name,
      brand: product.brand ?? '',
      barcode: product.barcode ?? '',
      category: category ? (category.nameKey ?? category.name ?? '') : '',
      kind: product.kind,
      quantity: String(batch.quantity),
      unit: product.unit === 'custom' ? (product.unitLabel ?? '') : product.unit,
      volume_ml: product.volumeMl === null ? '' : String(product.volumeMl),
      mass_g: product.massG === null ? '' : String(product.massG),
      kcal_per_unit: kcal === null ? '' : String(kcal),
      location: where ? locationLabel(where) : '',
      expiry_date: batch.expiryDate ?? '',
      expiry_precision: batch.expiryPrecision,
      filled_on: batch.filledOn ?? '',
      notes: product.notes ?? '',
      product_id: product.id,
      batch_id: batch.id,
      updated_at: batch.updatedAt,
    };
    // Every cell gets the formula guard (m2): ids come from files too. Numbers and dates never start
    // with a trigger character, so the guard leaves them as they are.
    return CSV_HEADER.map((h) => guardFormula(values[h]));
  });
  return writeCsv([[...CSV_HEADER], ...cells]);
}

/* ------------------------------------------------------------------ reader */

export interface CsvImportContext {
  /** This phone's rows, to match location and category names and to find the defaults. */
  local: ImportData;
  now: IsoInstant;
  newId: () => Id;
  /** Every name a category or location answers to: user text, and its translations in both languages. */
  categoryLabels(c: Category): string[];
  locationLabels(l: Location): string[];
}

export type CsvImportResult =
  | { ok: true; data: ImportData }
  | { ok: false; error: ImportError; detail?: ImportErrorDetail };

class RowError extends Error {
  constructor(
    readonly field: string,
    readonly problem: ImportErrorDetail['problem'] = 'other',
  ) {
    super(field);
  }
}

function emptyData(): ImportData {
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

export function parseInventoryCsv(text: string, ctx: CsvImportContext): CsvImportResult {
  const table = parseCsv(text);
  const head = table[0];
  if (!head) return { ok: false, error: 'empty' };
  const columns = new Map<string, number>();
  head.forEach((name, i) => {
    const key = unguardFormula(name).trim().toLowerCase();
    if (!columns.has(key)) columns.set(key, i);
  });
  if (!columns.has('product_name') || !columns.has('quantity')) return { ok: false, error: 'notMyPrepstock' };
  const body = table.slice(1).filter((r) => r.some((c) => c.trim() !== ''));
  if (body.length === 0) return { ok: false, error: 'empty' };

  const out = emptyData();
  const liveCategories = ctx.local.categories.filter((c) => c.deletedAt === null);
  const liveLocations = ctx.local.locations.filter((l) => l.deletedAt === null).sort((a, b) => a.sortOrder - b.sortOrder);
  const createdCategories = new Map<string, Category>();
  const createdLocations = new Map<string, Location>();
  const allCategories = new Map<Id, Category>(liveCategories.map((c) => [c.id, c]));

  const resolveCategory = (value: string): Category => {
    if (value === '') {
      const fallback = liveCategories.find((c) => c.id === 'cat_tools_other') ?? liveCategories[0];
      if (fallback) return fallback;
    }
    const key = fold(value);
    const found =
      liveCategories.find((c) => (c.nameKey !== null && fold(c.nameKey) === key) || ctx.categoryLabels(c).some((l) => fold(l) === key)) ??
      createdCategories.get(key);
    if (found) return found;
    if (value.length > 40) throw new RowError('category');
    const created: Category = {
      id: ctx.newId(),
      createdAt: ctx.now,
      updatedAt: ctx.now,
      deletedAt: null,
      builtIn: false,
      nameKey: null,
      name: value,
      role: 'other',
      illustrationId: 'toolbox',
      sortOrder: liveCategories.length + createdCategories.size,
    };
    createdCategories.set(key, created);
    allCategories.set(created.id, created);
    out.categories.push(created);
    return created;
  };

  const resolveLocation = (value: string): Location => {
    if (value === '') {
      const first = liveLocations[0];
      if (first) return first;
    }
    const key = fold(value);
    const found =
      liveLocations.find((l) => ctx.locationLabels(l).some((label) => fold(label) === key)) ?? createdLocations.get(key);
    if (found) return found;
    if (value === '' || value.length > 40) throw new RowError('location');
    const created: Location = {
      id: ctx.newId(),
      createdAt: ctx.now,
      updatedAt: ctx.now,
      deletedAt: null,
      nameKey: null,
      name: value,
      sortOrder: liveLocations.length + createdLocations.size,
      // G 6 rule 3: CSV import creates unknown locations as plain locations.
      ...LOCATION_BAG_DEFAULTS,
    };
    createdLocations.set(key, created);
    out.locations.push(created);
    return created;
  };

  const productsByKey = new Map<string, Product>();
  const batchesByKey = new Map<string, Batch>();

  for (let i = 0; i < body.length; i += 1) {
    const cells = body[i] as string[];
    const rowNumber = i + 2; // the header is row 1
    const get = (name: string): string => unguardFormula((cells[columns.get(name) ?? -1] ?? '').trim());
    try {
      const name = get('product_name');
      if (name === '' || name.length > 120) throw new RowError('product_name', name === '' ? 'missing' : 'other');
      const quantityText = get('quantity');
      if (!/^\d{1,9}$/.test(quantityText) || Number(quantityText) < 1) throw new RowError('quantity', 'number');
      const quantity = Number(quantityText);

      const optInt = (field: string): number | null => {
        const v = get(field);
        if (v === '') return null;
        if (!/^\d{1,9}$/.test(v)) throw new RowError(field, 'number');
        return Number(v);
      };
      const optDate = (field: string): string | null => {
        const v = get(field);
        if (v === '') return null;
        if (!isLocalDate(v)) throw new RowError(field, 'date');
        return v;
      };

      const barcode = get('barcode') || null;
      if (barcode !== null && !/^\d{8,14}$/.test(barcode)) throw new RowError('barcode');
      const kindText = get('kind');
      if (kindText !== '' && kindText !== 'standard' && kindText !== 'waterContainer') throw new RowError('kind');
      const kind = kindText === 'waterContainer' ? 'waterContainer' : 'standard';
      const unitText = get('unit');
      const unitKnown = UNIT_IDS.has(unitText.toLowerCase());
      if (!unitKnown && unitText.length > 20) throw new RowError('unit');
      const category = resolveCategory(get('category'));
      const location = resolveLocation(get('location'));
      const expiryDate = optDate('expiry_date');
      const precisionText = get('expiry_precision');
      if (precisionText !== '' && !['day', 'month', 'none'].includes(precisionText)) throw new RowError('expiry_precision');
      const expiryPrecision = (precisionText === '' ? (expiryDate === null ? 'none' : 'day') : precisionText) as ExpiryPrecision;
      const updatedText = get('updated_at');
      if (updatedText !== '' && !INSTANT.test(updatedText)) throw new RowError('updated_at', 'date');
      const updatedAt = updatedText === '' ? EPOCH : updatedText;

      const productIdText = get('product_id');
      const draft: Product = {
        id: SAFE_ID.test(productIdText) ? productIdText : '',
        createdAt: ctx.now,
        updatedAt: EPOCH,
        deletedAt: null,
        barcode,
        name,
        brand: get('brand') || null,
        categoryId: category.id,
        kind,
        unit: unitKnown ? (unitText.toLowerCase() as UnitId) : unitText === '' ? (kind === 'waterContainer' ? 'container' : 'unit') : 'custom',
        unitLabel: unitKnown || unitText === '' ? null : unitText,
        volumeMl: optInt('volume_ml'),
        massG: optInt('mass_g'),
        kcalPerUnit: optInt('kcal_per_unit'),
        kcalPer100: null,
        kcalBasis: null,
        usualLocationId: null,
        source: 'manual',
        needsDetails: 0,
        suggestionState: 'none',
        petType: null,
        essentialId: null,
        notes: get('notes') || null,
        sizeSource: null,
        energySource: null,
        massKind: null,
        checkedAt: null,
        dismissedFlags: [],
      };
      draft.needsDetails = needsDetailsFlag(draft, category);
      if (draft.volumeMl !== null || draft.massG !== null) draft.sizeSource = 'user';
      if (draft.kcalPerUnit !== null) draft.energySource = 'user';

      // The same product on several rows: product_id, else barcode, else name and category.
      const key = draft.id !== '' ? `id:${draft.id}` : barcode !== null ? `bc:${barcode}` : `nm:${fold(name)}|${category.id}`;
      let product = productsByKey.get(key);
      if (!product) {
        product = { ...draft, id: draft.id !== '' ? draft.id : ctx.newId() };
        validateProduct(product, { category });
        productsByKey.set(key, product);
        out.products.push(product);
      }

      const batchIdText = get('batch_id');
      const batch: Batch = {
        id: SAFE_ID.test(batchIdText) ? batchIdText : ctx.newId(),
        createdAt: ctx.now,
        updatedAt,
        deletedAt: null,
        productId: product.id,
        quantity,
        expiryDate,
        expiryPrecision,
        locationId: location.id,
        filledOn: optDate('filled_on'),
        snoozedUntil: null,
      };
      validateBatch(batch, { product });
      // Two rows with the same batch key are one batch (§8.6).
      const batchKey = `${product.id}|${batch.expiryDate}|${batch.locationId}|${batch.filledOn}`;
      const same = batchesByKey.get(batchKey);
      if (same) {
        same.quantity += batch.quantity;
        if (batch.updatedAt > same.updatedAt) same.updatedAt = batch.updatedAt;
      } else {
        batchesByKey.set(batchKey, batch);
        out.batches.push(batch);
      }
    } catch (e) {
      if (e instanceof RowError) return { ok: false, error: 'invalid', detail: { table: 'csv', row: rowNumber, field: e.field, problem: e.problem } };
      if (e instanceof ValidationError) {
        return { ok: false, error: 'invalid', detail: { table: 'csv', row: rowNumber, field: e.field, problem: 'other' } };
      }
      throw e;
    }
  }
  return { ok: true, data: out };
}
