// SPDX-License-Identifier: GPL-3.0-only
// Import classification and merge planning (docs/architecture.md 10.5.3, I1–I5). Pure: the file's rows,
// this device's rows, the conflict rule and an id generator go in; a preview (what the screen counts)
// and a plan (what `data/operations/applyImport` writes) come out. Nothing here reads a clock or the
// database, and nothing is written before the caller applies the plan.
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.

import { unitKcal } from './product';
import { mergeKeysEqual } from './stock';
import type {
  Batch,
  Category,
  ConflictRule,
  ExportFileV1,
  Id,
  ImportPreview,
  IsoInstant,
  KitReview,
  LabelCorrection,
  Location,
  Product,
  ShoppingItem,
  StockEvent,
} from './types';

export type ImportData = ExportFileV1['data'];

/** What a file contributes. CSV files carry no household, pets, settings, events or reviews. */
export interface ImportSource {
  kind: 'json' | 'csv';
  /** The rows, already lifted to the current schema version (data/migrations/rows). */
  data: ImportData;
  /**
   * The schema version the JSON file was written at, before the lift. Absent means the current
   * version. Fields added after it are kept from this phone (FIELDS_SINCE).
   */
  schemaVersion?: number;
}

export interface ImportCounts {
  /** New products inserted (with their batches). */
  added: number;
  /** Conflicting products where something was written. */
  updated: number;
  /** Unchanged products, and conflicts where nothing had to change. */
  skipped: number;
}

/** One row the plan writes; `delete` applies an imported tombstone. Dependency order is the array order. */
export type MergeWrite =
  | { table: 'categories'; record: Category; op: 'put' }
  | { table: 'locations'; record: Location; op: 'put' | 'delete' }
  | { table: 'products'; record: Product; op: 'put' | 'delete' }
  | { table: 'batches'; record: Batch; op: 'put' | 'delete' }
  | { table: 'stockEvents'; record: StockEvent; op: 'put' }
  | { table: 'kitReviews'; record: KitReview; op: 'put' }
  | { table: 'labelCorrections'; record: LabelCorrection; op: 'put' | 'delete' }
  | { table: 'shoppingItems'; record: ShoppingItem; op: 'put' | 'delete' };

export type MergePlan =
  /** I2: the phone is empty, so the file replaces everything. */
  | { mode: 'replaceAll'; data: ImportData; counts: ImportCounts }
  /** I5: rows to insert or update. */
  | { mode: 'merge'; writes: MergeWrite[]; counts: ImportCounts };

/** Product fields compared and copied for a JSON file (everything but ids, stamps and derived flags). */
const PRODUCT_FIELDS = [
  'barcode',
  'name',
  'brand',
  'categoryId',
  'kind',
  'unit',
  'unitLabel',
  'volumeMl',
  'massG',
  'kcalPerUnit',
  'kcalPer100',
  'kcalBasis',
  'usualLocationId',
  'source',
  'petType',
  'essentialId',
  'notes',
  // Schema version 3 (docs/design/label-check.md §5.1).
  'sizeSource',
  'energySource',
  'massKind',
  'checkedAt',
  'dismissedFlags',
] as const satisfies readonly (keyof Product)[];

/** Field equality; the kept-flags list compares by content. */
const sameField = (a: unknown, b: unknown): boolean =>
  Array.isArray(a) && Array.isArray(b) ? a.length === b.length && a.every((x, i) => x === b[i]) : a === b;

/** What a CSV row carries about a product (energy is compared as the effective `unitKcal`). */
const CSV_PRODUCT_FIELDS = [
  'barcode',
  'name',
  'brand',
  'categoryId',
  'kind',
  'unit',
  'unitLabel',
  'volumeMl',
  'massG',
  'kcalPerUnit',
  'notes',
] as const satisfies readonly (keyof Product)[];

const sameValue = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

const fold = (s: string): string => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** I2: no live product and onboarding not completed. */
export function isEmptyDevice(local: ImportData): boolean {
  const live = local.products.some((p) => p.deletedAt === null);
  const onboarded = local.settings.some((s) => s.deletedAt === null && s.onboardingCompletedAt !== null);
  return !live && !onboarded;
}

/* ------------------------------------------------------------------ locations and bags (G 6) */

/** Location fields compared and copied as a whole row (name and every bag field together). */
const LOCATION_FIELDS = [
  'nameKey',
  'name',
  'sortOrder',
  'isBag',
  'bagType',
  'keptIn',
  'targetHours',
  'people',
  'includePets',
  'countsTowardHome',
  'checklist',
] as const satisfies readonly (keyof Location)[];

const BAG_FIELDS = ['isBag', 'bagType', 'keptIn', 'targetHours', 'people', 'includePets', 'countsTowardHome', 'checklist'] as const;

/* ------------------------------------------------------------------ fields an older file never had */

/** The label-check fields of a product (docs/design/label-check.md §5.1). */
const LABEL_FIELDS = ['sizeSource', 'energySource', 'massKind', 'checkedAt', 'dismissedFlags'] as const;

/**
 * Owner decision, 27 Nov 2026 (I5): the fields each schema version added to rows a file can write
 * over. A file written before version n carries only the lifted defaults for them, not a choice the
 * user made, so a row from that file keeps this phone's value of those fields; every other field
 * follows the conflict rule as usual. A later version that adds fields adds one entry here.
 * (Stock events and kit reviews are only ever inserted, and labelCorrections is new in 3.)
 *
 * Version 4 (the shopping list, 2 Dec 2026) adds a whole store: every field of a shopping row is newer
 * than an older file, so such a file never writes over a list line on this phone (it has none of its
 * own: the lift gives it an empty list, docs/design/shopping-list.md SL 9.3).
 */
export const SHOPPING_FIELDS = [
  'kind',
  'name',
  'categoryId',
  'productId',
  'anyProduct',
  'quantity',
  'replacesBatchId',
  'checkedAt',
  'leftOut',
] as const satisfies readonly (keyof ShoppingItem)[];

export const FIELDS_SINCE: Readonly<
  Record<
    number,
    {
      locations?: readonly (keyof Location)[];
      products?: readonly (keyof Product)[];
      shoppingItems?: readonly (keyof ShoppingItem)[];
    }
  >
> = {
  2: { locations: BAG_FIELDS },
  3: { products: LABEL_FIELDS },
  4: { shoppingItems: SHOPPING_FIELDS },
};

/** The fields of `table` that a file written at `fileVersion` does not know (empty for a current file). */
export function fieldsNewerThan(
  table: 'locations' | 'products' | 'shoppingItems',
  fileVersion: number | undefined,
): ReadonlySet<string> {
  const out = new Set<string>();
  if (fileVersion === undefined) return out;
  for (const [version, tables] of Object.entries(FIELDS_SINCE)) {
    if (Number(version) > fileVersion) for (const f of tables[table] ?? []) out.add(f);
  }
  return out;
}

/** `row` from the file with this phone's value of every field the file does not know. */
function keepLocal<T extends object>(row: T, here: T, unknown: ReadonlySet<string>): T {
  if (unknown.size === 0) return row;
  const out = { ...row } as Record<string, unknown>;
  for (const f of unknown) out[f] = (here as Record<string, unknown>)[f];
  return out as T;
}

/**
 * A product from an older file with the label-check fields of this phone. A kept value that no
 * longer fits the file's numbers (§5.1 invariants: a source only with a number, net/drained only
 * with a mass) falls back to the file's lifted value, so the row stays valid.
 */
function keepLocalProduct(row: Product, here: Product, unknown: ReadonlySet<string>): Product {
  const out = keepLocal(row, here, unknown);
  if (out === row) return row;
  const hasSize = out.massG !== null || out.volumeMl !== null;
  const hasEnergy = out.kcalPer100 !== null || out.kcalPerUnit !== null;
  if ((out.sizeSource === null) === hasSize) out.sizeSource = row.sizeSource;
  if ((out.energySource === null) === hasEnergy) out.energySource = row.energySource;
  if (out.massKind !== null && out.massG === null) out.massKind = null;
  return out;
}

/** True when `here` holds a value the file's row would have reset to a lifted default. */
const keepsSomething = (row: object, here: object, unknown: ReadonlySet<string>): boolean =>
  [...unknown].some((f) => !sameValue((row as Record<string, unknown>)[f], (here as Record<string, unknown>)[f]));

export interface LocationMerge {
  /**
   * Keep newest: imported rows matched by id that are later than the local row, applied whole except
   * the fields the file predates (FIELDS_SINCE), which keep this phone's value.
   */
  updates: Location[];
  /** Of those, the bags whose bag settings change ("Bag settings for Go-bag come from the file."). */
  bagSettings: Location[];
  /** Imported tombstones of live local locations that are later than the local row (G 6 rule 4). */
  tombstones: Location[];
  /** Of `updates`, the bags here whose bag settings stay because the file predates them (FIELDS_SINCE). */
  keptBags: Location[];
}

/**
 * G 6 rule 4, rows matched by id (a name-only match keeps the local row; a row with no match is
 * inserted by `mapNamed`). Only for JSON files: a CSV carries no location rows of its own.
 */
export function locationMerge(source: ImportSource, local: ImportData): LocationMerge {
  const out: LocationMerge = { updates: [], bagSettings: [], tombstones: [], keptBags: [] };
  if (source.kind !== 'json') return out;
  const unknown = fieldsNewerThan('locations', source.schemaVersion);
  const known = LOCATION_FIELDS.filter((f) => !unknown.has(f));
  const localById = new Map(local.locations.filter((l) => l.deletedAt === null).map((l) => [l.id, l]));
  for (const row of source.data.locations) {
    const here = localById.get(row.id);
    if (!here) continue;
    if (row.deletedAt !== null) {
      if (row.deletedAt > here.updatedAt) out.tombstones.push(here);
      continue;
    }
    if (known.every((f) => sameValue(row[f], here[f]))) continue;
    if (row.updatedAt <= here.updatedAt) continue;
    // The write path keeps live names unique: a name another location here already uses stays local.
    const clash = row.name !== null && local.locations.some(
      (l) => l.deletedAt === null && l.id !== row.id && l.name !== null && fold(l.name) === fold(row.name as string),
    );
    if (clash) continue;
    const merged = keepLocal({ ...row, deletedAt: null }, here, unknown);
    out.updates.push(merged);
    if ((merged.isBag || here.isBag) && BAG_FIELDS.some((f) => !sameValue(merged[f], here[f]))) out.bagSettings.push(here);
    if (keepsSomething(row, here, unknown)) out.keptBags.push(here);
  }
  return out;
}

/* ------------------------------------------------------------------ matching */

interface IdMaps {
  categories: Map<Id, Id>;
  locations: Map<Id, Id>;
  newCategories: Category[];
  newLocations: Location[];
}

/** I3: categories and locations match by id, else by name ignoring case, else they are created. */
function mapNamed<T extends Category | Location>(
  file: readonly T[],
  local: readonly T[],
  needed: ReadonlySet<Id>,
): { map: Map<Id, Id>; created: T[] } {
  // Indexed once (a large file must not be quadratic, m6); the first local row of a label wins.
  const byId = new Map<Id, T>();
  const byName = new Map<string, T>();
  const byKey = new Map<string, T>();
  for (const l of local) {
    if (l.deletedAt !== null) continue;
    byId.set(l.id, l);
    if (l.name !== null && !byName.has(fold(l.name))) byName.set(fold(l.name), l);
    if (l.nameKey !== null && !byKey.has(l.nameKey)) byKey.set(l.nameKey, l);
  }
  const byLabel = (row: T): T | undefined =>
    (row.name !== null ? byName.get(fold(row.name)) : undefined) ??
    (row.nameKey !== null ? byKey.get(row.nameKey) : undefined);
  const map = new Map<Id, Id>();
  const created: T[] = [];
  for (const row of file) {
    if (row.deletedAt !== null && !needed.has(row.id)) continue;
    const match = byId.get(row.id) ?? byLabel(row);
    if (match) {
      map.set(row.id, match.id);
      continue;
    }
    map.set(row.id, row.id);
    created.push({ ...row, deletedAt: null });
  }
  return { map, created };
}

function mapNamedRows(source: ImportData, local: ImportData): IdMaps {
  const liveProducts = source.products.filter((p) => p.deletedAt === null);
  const liveBatches = source.batches.filter((b) => b.deletedAt === null);
  const neededCategories = new Set(liveProducts.map((p) => p.categoryId));
  const neededLocations = new Set<Id>([
    ...liveBatches.map((b) => b.locationId),
    ...liveProducts.flatMap((p) => (p.usualLocationId === null ? [] : [p.usualLocationId])),
  ]);
  const cats = mapNamed(source.categories, local.categories, neededCategories);
  const locs = mapNamed(source.locations, local.locations, neededLocations);
  return { categories: cats.map, locations: locs.map, newCategories: cats.created, newLocations: locs.created };
}

/* ------------------------------------------------------------------ classification */

interface BatchPair {
  imported: Batch;
  local: Batch | null;
  /**
   * The same batch (by id) is a tombstone here: it was used up, donated or discarded on this phone.
   * Under Keep newest it comes back only if the imported row is later than the local deletion (M2).
   */
  localTombstone: Batch | null;
}

interface ProductEntry {
  imported: Product;
  /** The imported product with its references already pointing at this phone's rows. */
  mapped: Product;
  local: Product | null;
  /**
   * The same product (by id) was deleted on this phone and nothing live matches it. Under Keep newest
   * it comes back only if the imported row is later than the local deletion (M2, m7).
   */
  deletedLocal: Product | null;
  /** The file deletes this live local product, later than every local edit of it (m7). */
  deletes: boolean;
  pairs: BatchPair[];
  /** Imported tombstoned batches of this product, matched by id to a live local batch. */
  tombstones: Array<{ imported: Batch; local: Batch }>;
  /** Local live batches no imported live batch matched. */
  localOnly: Batch[];
  detailsDiffer: boolean;
  quantitiesDiffer: boolean;
  klass: 'new' | 'unchanged' | 'conflict';
}

interface Classified {
  maps: IdMaps;
  entries: ProductEntry[];
}

function mapProduct(p: Product, maps: IdMaps): Product {
  return {
    ...p,
    categoryId: maps.categories.get(p.categoryId) ?? p.categoryId,
    usualLocationId:
      p.usualLocationId === null ? null : (maps.locations.get(p.usualLocationId) ?? null),
  };
}

/**
 * The fields a version 2 → 3 lift guesses (label-check.md §5.1). A database compares with its scan
 * cache, a file has none, so the same row can be lifted to `off` in one and `user` in the other.
 */
const LIFT_GUESSED: readonly (keyof Product)[] = ['sizeSource', 'energySource'];

function productFieldsEqual(
  kind: 'json' | 'csv',
  a: Product,
  b: Product,
  unknown: ReadonlySet<string> = new Set(),
): boolean {
  if (kind === 'csv') {
    if (unitKcal(a) !== unitKcal(b)) return false;
    return CSV_PRODUCT_FIELDS.every((f) => f === 'kcalPerUnit' || a[f] === b[f]);
  }
  // The same row at the same `updatedAt` was written once (every write moves `updatedAt` on):
  // only a lift can make its guessed fields differ, and that is not a difference to report.
  const sameWrite = a.id === b.id && a.updatedAt === b.updatedAt;
  // Fields the file predates are kept from this phone, so they are not a difference either.
  return PRODUCT_FIELDS.every(
    (f) => unknown.has(f) || (sameWrite && LIFT_GUESSED.includes(f)) || sameField(a[f], b[f]),
  );
}

function batchDiffers(imported: Batch, local: Batch, locationId: Id): boolean {
  return (
    imported.quantity !== local.quantity ||
    imported.expiryDate !== local.expiryDate ||
    imported.filledOn !== local.filledOn ||
    locationId !== local.locationId
  );
}

const later = (a: IsoInstant, b: IsoInstant) => Date.parse(a) > Date.parse(b);

function groupBy<T>(rows: readonly T[], key: (row: T) => Id): Map<Id, T[]> {
  const out = new Map<Id, T[]>();
  for (const row of rows) {
    const k = key(row);
    const list = out.get(k);
    if (list) list.push(row);
    else out.set(k, [row]);
  }
  return out;
}

function classify(source: ImportSource, local: ImportData): Classified {
  const maps = mapNamedRows(source.data, local);
  const unknown = fieldsNewerThan('products', source.schemaVersion);
  const liveLocalProducts = local.products.filter((p) => p.deletedAt === null);
  const byId = new Map(liveLocalProducts.map((p) => [p.id, p]));
  const byBarcode = new Map(liveLocalProducts.flatMap((p) => (p.barcode === null ? [] : [[p.barcode, p] as const])));
  const byName = new Map(liveLocalProducts.map((p) => [`${fold(p.name)}|${p.categoryId}`, p]));
  const deletedLocalProducts = new Map(
    local.products.filter((p) => p.deletedAt !== null).map((p) => [p.id, p]),
  );
  const localLiveBatches = groupBy(
    local.batches.filter((b) => b.deletedAt === null),
    (b) => b.productId,
  );
  const localTombstonedBatches = new Map(
    local.batches.filter((b) => b.deletedAt !== null).map((b) => [b.id, b]),
  );
  const fileBatchesByProduct = groupBy(source.data.batches, (b) => b.productId);

  const entries: ProductEntry[] = [];
  for (const imported of source.data.products) {
    if (imported.deletedAt !== null) {
      // m7: an imported product tombstone deletes the live local product with its id, under Keep
      // newest, only when the deletion is later than every local edit of the product and its stock.
      const lp = byId.get(imported.id);
      if (!lp) continue;
      const deletedAt = imported.deletedAt;
      const stock = localLiveBatches.get(lp.id) ?? [];
      if (!later(deletedAt, lp.updatedAt) || stock.some((b) => !later(deletedAt, b.updatedAt))) continue;
      entries.push({
        imported,
        mapped: mapProduct(imported, maps),
        local: lp,
        deletedLocal: null,
        deletes: true,
        pairs: [],
        tombstones: [],
        localOnly: stock,
        detailsDiffer: false,
        quantitiesDiffer: true,
        klass: 'conflict',
      });
      continue;
    }
    const mapped = mapProduct(imported, maps);
    const lp =
      byId.get(imported.id) ??
      (imported.barcode === null ? undefined : byBarcode.get(imported.barcode)) ??
      byName.get(`${fold(imported.name)}|${mapped.categoryId}`) ??
      null;
    const fileBatches = fileBatchesByProduct.get(imported.id) ?? [];
    const liveFile = fileBatches.filter((b) => b.deletedAt === null);
    if (!lp) {
      const deletedLocal = deletedLocalProducts.get(imported.id) ?? null;
      entries.push({
        imported,
        mapped,
        local: null,
        deletedLocal,
        deletes: false,
        pairs: liveFile.map((b) => ({
          imported: b,
          local: null,
          localTombstone: localTombstonedBatches.get(b.id) ?? null,
        })),
        tombstones: [],
        localOnly: [],
        detailsDiffer: deletedLocal !== null && !productFieldsEqual(source.kind, deletedLocal, mapped, unknown),
        quantitiesDiffer: deletedLocal !== null,
        // Deleted on this phone: a conflict the rule decides, not "New" (m7).
        klass: deletedLocal === null ? 'new' : 'conflict',
      });
      continue;
    }

    const candidates = localLiveBatches.get(lp.id) ?? [];
    const claimed = new Set<Id>();
    const pairs: BatchPair[] = [];
    // Ids first (a live batch, else a local tombstone of the same batch), then the merge key (§8.6)
    // after mapping ids.
    for (const b of liveFile) {
      const found = candidates.find((c) => !claimed.has(c.id) && c.id === b.id);
      if (found) claimed.add(found.id);
      pairs.push({
        imported: b,
        local: found ?? null,
        localTombstone: found ? null : (localTombstonedBatches.get(b.id) ?? null),
      });
    }
    for (const pair of pairs) {
      if (pair.local || pair.localTombstone) continue;
      const key = {
        productId: lp.id,
        expiryDate: pair.imported.expiryDate,
        locationId: maps.locations.get(pair.imported.locationId) ?? pair.imported.locationId,
        filledOn: pair.imported.filledOn,
      };
      const found = candidates.find((c) => !claimed.has(c.id) && mergeKeysEqual(c, key));
      if (found) {
        claimed.add(found.id);
        pair.local = found;
      }
    }
    const tombstones: ProductEntry['tombstones'] = [];
    for (const b of fileBatches) {
      if (b.deletedAt === null) continue;
      const found = candidates.find((c) => !claimed.has(c.id) && c.id === b.id);
      if (found) tombstones.push({ imported: b, local: found });
    }
    const localOnly = candidates.filter((c) => !claimed.has(c.id));
    const quantitiesDiffer =
      localOnly.length > 0 ||
      pairs.some(
        (p) =>
          p.local === null ||
          batchDiffers(p.imported, p.local, maps.locations.get(p.imported.locationId) ?? p.imported.locationId),
      );
    const detailsDiffer = !productFieldsEqual(source.kind, lp, mapped, unknown);
    entries.push({
      imported,
      mapped,
      local: lp,
      deletedLocal: null,
      deletes: false,
      pairs,
      tombstones,
      localOnly,
      detailsDiffer,
      quantitiesDiffer,
      klass: detailsDiffer || quantitiesDiffer ? 'conflict' : 'unchanged',
    });
  }
  return { maps, entries };
}

/** What the preview screen counts (I4). `restoresSettings` follows I2 and applies to JSON files only. */
export function classifyImport(
  source: ImportSource,
  local: ImportData,
  file: { fileName: string; createdAt: IsoInstant | null },
): ImportPreview {
  const { entries } = classify(source, local);
  const preview: ImportPreview = {
    fileName: file.fileName,
    fileKind: source.kind,
    createdAt: file.createdAt,
    productCount: entries.length,
    unchanged: [],
    added: [],
    conflicts: [],
    restoresSettings: source.kind === 'json' && isEmptyDevice(local),
  };
  const unknown = fieldsNewerThan('products', source.schemaVersion);
  if (!preview.restoresSettings) {
    const locMerge = locationMerge(source, local);
    const bags = locMerge.bagSettings;
    if (bags.length > 0) preview.bagSettings = bags.map((l) => ({ locationId: l.id, name: l.name, nameKey: l.nameKey }));
    // Owner decision, 27 Nov 2026: say so when an older file would have reset bag or label-check settings.
    const keptProduct = entries.some((e) => {
      if (e.deletedLocal !== null) return keepsSomething(e.mapped, e.deletedLocal, unknown);
      return (
        e.local !== null && !e.deletes && e.detailsDiffer && later(e.imported.updatedAt, e.local.updatedAt) &&
        keepsSomething(e.mapped, e.local, unknown)
      );
    });
    if (locMerge.keptBags.length > 0 || keptProduct) preview.keepsNewerFields = true;
    // shopping-list.md SL 9.3: "Also adds 3 shopping list items."
    const shopping = newShoppingRows(source, local).length;
    if (shopping > 0) preview.shoppingAdded = shopping;
  }
  for (const e of entries) {
    const here = e.local ?? e.deletedLocal;
    if (e.klass === 'new') preview.added.push({ name: e.imported.name });
    else if (here === null) continue;
    else if (e.klass === 'unchanged') preview.unchanged.push({ productId: here.id, name: here.name });
    else
      preview.conflicts.push({
        productId: here.id,
        name: here.name,
        reason: e.detailsDiffer && e.quantitiesDiffer ? 'both' : e.detailsDiffer ? 'details' : 'quantity',
      });
  }
  return preview;
}

/* ------------------------------------------------------------------ plan */

/**
 * I5. Builds the writes for `rule`. `local` must be read in the same moment the plan is applied.
 * In restore mode (I2) the plan replaces everything instead.
 */
export function buildImportPlan(
  source: ImportSource,
  local: ImportData,
  rule: ConflictRule,
  newId: () => Id,
): MergePlan {
  const { maps, entries } = classify(source, local);

  if (source.kind === 'json' && isEmptyDevice(local)) {
    return { mode: 'replaceAll', data: source.data, counts: { added: entries.length, updated: 0, skipped: 0 } };
  }

  const writes: MergeWrite[] = [];
  const productWrites: MergeWrite[] = [];
  const batchWrites: MergeWrite[] = [];
  const counts: ImportCounts = { added: 0, updated: 0, skipped: 0 };
  const fields = source.kind === 'csv' ? CSV_PRODUCT_FIELDS : PRODUCT_FIELDS;
  // Fields an older file predates keep this phone's value (FIELDS_SINCE, keepLocalProduct).
  const unknownProductFields = fieldsNewerThan('products', source.schemaVersion);

  for (const c of maps.newCategories) writes.push({ table: 'categories', record: c, op: 'put' });
  for (const l of maps.newLocations) writes.push({ table: 'locations', record: l, op: 'put' });
  const locMerge = locationMerge(source, local);
  if (rule === 'keepNewest') for (const l of locMerge.updates) writes.push({ table: 'locations', record: l, op: 'put' });

  // Local batch ids, so an inserted batch never takes the id of a live batch of another product.
  const liveLocalBatchIds = new Set(local.batches.filter((b) => b.deletedAt === null).map((b) => b.id));
  const usedIds = new Set<Id>();
  const freshBatchId = (preferred: Id): Id => {
    if (!liveLocalBatchIds.has(preferred) && !usedIds.has(preferred)) {
      usedIds.add(preferred);
      return preferred;
    }
    const id = newId();
    usedIds.add(id);
    return id;
  };
  const insertBatch = (b: Batch, productId: Id, keepId: boolean): Batch => ({
    ...b,
    id: keepId ? freshBatchId(b.id) : newId(),
    productId,
    locationId: maps.locations.get(b.locationId) ?? b.locationId,
    deletedAt: null,
  });

  const productIdOf = new Map<Id, Id>(); // file product id -> id on this phone
  const batchIdOf = new Map<Id, Id>(); // file batch id -> id on this phone
  const liveLocalBarcodes = new Map(
    local.products.filter((p) => p.deletedAt === null && p.barcode !== null).map((p) => [p.barcode as string, p.id]),
  );

  const tombstoneWrites: MergeWrite[] = [];
  /** M2: under Keep newest a batch deleted here later than the imported row stays deleted. */
  const localDeletionWins = (pair: BatchPair): boolean =>
    rule === 'keepNewest' &&
    pair.localTombstone !== null &&
    !later(pair.imported.updatedAt, pair.localTombstone.deletedAt as IsoInstant);

  for (const e of entries) {
    if (e.deletes) {
      // m7: Keep newest applies the imported product tombstone (classify checked it is the latest
      // change of the product and its stock); Keep both ignores it, like a batch tombstone.
      const lp = e.local as Product;
      if (rule !== 'keepNewest') {
        counts.skipped += 1;
        continue;
      }
      for (const b of e.localOnly) {
        tombstoneWrites.push({ table: 'batches', record: { ...b, quantity: 0 }, op: 'delete' });
      }
      tombstoneWrites.push({ table: 'products', record: lp, op: 'delete' });
      counts.updated += 1;
      continue;
    }
    if (e.deletedLocal !== null) {
      // Deleted on this phone. Keep newest: it comes back only if the file's row is later than the
      // local deletion, and then only with the batches that are later than theirs. Keep both: inserted.
      const gone = e.deletedLocal;
      if (rule === 'keepNewest' && !later(e.imported.updatedAt, gone.deletedAt as IsoInstant)) {
        counts.skipped += 1;
        continue;
      }
      productIdOf.set(e.imported.id, gone.id);
      // Both rules: the deleted row's label-check fields stay when the file predates them.
      productWrites.push({
        table: 'products',
        record: keepLocalProduct({ ...e.mapped, id: gone.id, deletedAt: null }, gone, unknownProductFields),
        op: 'put',
      });
      for (const pair of e.pairs) {
        if (localDeletionWins(pair)) continue;
        const row = insertBatch(pair.imported, gone.id, true);
        batchIdOf.set(pair.imported.id, row.id);
        batchWrites.push({ table: 'batches', record: row, op: 'put' });
      }
      counts.updated += 1;
      continue;
    }
    if (e.klass === 'new') {
      productIdOf.set(e.imported.id, e.imported.id);
      productWrites.push({ table: 'products', record: { ...e.mapped, deletedAt: null }, op: 'put' });
      for (const pair of e.pairs) {
        const row = insertBatch(pair.imported, e.imported.id, true);
        batchIdOf.set(pair.imported.id, row.id);
        batchWrites.push({ table: 'batches', record: row, op: 'put' });
      }
      counts.added += 1;
      continue;
    }
    const lp = e.local as Product;
    productIdOf.set(e.imported.id, lp.id);
    if (e.klass === 'unchanged') {
      for (const pair of e.pairs) if (pair.local) batchIdOf.set(pair.imported.id, pair.local.id);
      counts.skipped += 1;
      continue;
    }

    let wrote = false;
    // Product fields: the side with the later updatedAt wins as a whole row (Keep newest), except the
    // fields an older file predates, which stay as they are here; local kept (Keep both).
    if (rule === 'keepNewest' && e.detailsDiffer && e.imported.updatedAt > lp.updatedAt) {
      const picked: Record<string, unknown> = {};
      for (const f of fields) picked[f] = e.mapped[f];
      // A barcode held by another live product here is not taken over (barcodes are unique).
      const holder = e.mapped.barcode === null ? undefined : liveLocalBarcodes.get(e.mapped.barcode);
      if (holder !== undefined && holder !== lp.id) picked.barcode = lp.barcode;
      productWrites.push({
        table: 'products',
        record: keepLocalProduct({ ...lp, ...picked } as Product, lp, unknownProductFields),
        op: 'put',
      });
      wrote = true;
    }

    for (const pair of e.pairs) {
      const target = pair.local;
      if (!target && localDeletionWins(pair)) continue;
      if (!target) {
        // Imported live batch with no local match: inserted under both rules (a batch deleted here
        // comes back only when the imported row is later than the deletion, or under Keep both).
        const row = insertBatch(pair.imported, lp.id, true);
        batchIdOf.set(pair.imported.id, row.id);
        batchWrites.push({ table: 'batches', record: row, op: 'put' });
        wrote = true;
        continue;
      }
      batchIdOf.set(pair.imported.id, target.id);
      const locationId = maps.locations.get(pair.imported.locationId) ?? pair.imported.locationId;
      if (!batchDiffers(pair.imported, target, locationId)) continue;
      if (rule === 'keepNewest') {
        if (pair.imported.updatedAt > target.updatedAt) {
          batchWrites.push({
            table: 'batches',
            record: { ...pair.imported, id: target.id, productId: lp.id, locationId, deletedAt: null },
            op: 'put',
          });
          wrote = true;
        }
      } else {
        // Keep both: local kept and the imported batch inserted separately, even with an equal merge key.
        const row = insertBatch(pair.imported, lp.id, false);
        batchIdOf.set(pair.imported.id, row.id);
        batchWrites.push({ table: 'batches', record: row, op: 'put' });
        wrote = true;
      }
    }

    // Imported tombstones of batches that are live here: applied only if later than the local edit (Keep newest).
    if (rule === 'keepNewest') {
      for (const t of e.tombstones) {
        if ((t.imported.deletedAt as IsoInstant) > t.local.updatedAt) {
          batchWrites.push({ table: 'batches', record: { ...t.local, quantity: 0 }, op: 'delete' });
          wrote = true;
        }
      }
    }

    if (wrote) counts.updated += 1;
    else counts.skipped += 1;
  }

  // History is a union: imported events whose id is not here yet, for products that were added or in conflict.
  const eventIds = new Set(local.stockEvents.map((x) => x.id));
  const touched = new Set(entries.filter((e) => e.klass !== 'unchanged').map((e) => e.imported.id));
  const eventWrites: MergeWrite[] = [];
  for (const ev of source.data.stockEvents) {
    if (eventIds.has(ev.id) || !touched.has(ev.productId)) continue;
    const productId = productIdOf.get(ev.productId);
    if (productId === undefined) continue;
    eventWrites.push({
      table: 'stockEvents',
      op: 'put',
      record: {
        ...ev,
        productId,
        batchId: batchIdOf.get(ev.batchId) ?? ev.batchId,
        locationId: maps.locations.get(ev.locationId) ?? ev.locationId,
        previousLocationId:
          ev.previousLocationId === null ? null : (maps.locations.get(ev.previousLocationId) ?? ev.previousLocationId),
        deletedAt: null,
      },
    });
  }

  // Kit reviews: inserted when their id is not here yet; at most one may be in progress.
  const reviewIds = new Set(local.kitReviews.map((r) => r.id));
  let openReview = local.kitReviews.some((r) => r.deletedAt === null && r.completedOn === null);
  const reviewWrites: MergeWrite[] = [];
  for (const r of source.data.kitReviews) {
    if (r.deletedAt !== null || reviewIds.has(r.id)) continue;
    if (r.completedOn === null) {
      if (openReview) continue;
      openReview = true;
    }
    reviewWrites.push({ table: 'kitReviews', record: r, op: 'put' });
  }

  // label-check.md §5.2: label corrections merge by barcode (their id); the later updatedAt wins,
  // a tombstone included. They are never listed in the preview.
  const correctionWrites: MergeWrite[] = [];
  const localCorrections = new Map((local.labelCorrections ?? []).map((c) => [c.id, c]));
  for (const c of source.data.labelCorrections ?? []) {
    const here = localCorrections.get(c.id);
    if (here && !later(c.updatedAt, here.updatedAt)) continue;
    if (!here && c.deletedAt !== null) continue;
    correctionWrites.push({ table: 'labelCorrections', record: c, op: c.deletedAt === null ? 'put' : 'delete' });
  }

  // G 6 rule 4: an imported location tombstone is applied (Keep newest) only when no live batch is
  // left in that location once the rest of the plan has run. Products that kept it as their usual
  // place are cleared, as deleting a location does (§4.5).
  const locationWrites: MergeWrite[] = [];
  if (rule === 'keepNewest' && locMerge.tombstones.length > 0) {
    const finalBatches = new Map(local.batches.filter((b) => b.deletedAt === null).map((b) => [b.id, b]));
    for (const w of [...batchWrites, ...tombstoneWrites]) {
      if (w.table !== 'batches') continue;
      if (w.op === 'delete' || w.record.deletedAt !== null) finalBatches.delete(w.record.id);
      else finalBatches.set(w.record.id, w.record);
    }
    const plannedProducts = new Map<Id, Product>();
    for (const w of [...productWrites, ...tombstoneWrites]) if (w.table === 'products') plannedProducts.set(w.record.id, w.record);
    for (const loc of locMerge.tombstones) {
      if ([...finalBatches.values()].some((b) => b.locationId === loc.id)) continue;
      for (const p of local.products) {
        if (p.deletedAt !== null || plannedProducts.has(p.id) || p.usualLocationId !== loc.id) continue;
        locationWrites.push({ table: 'products', record: { ...p, usualLocationId: null }, op: 'put' });
      }
      for (const w of productWrites) {
        if (w.table === 'products' && w.record.usualLocationId === loc.id) w.record = { ...w.record, usualLocationId: null };
      }
      locationWrites.push({ table: 'locations', record: loc, op: 'delete' });
    }
  }

  // shopping-list.md SL 9.3, I5: the list is history-like, a union by id. Keep newest: a row on both
  // sides is replaced whole by the later one (a tombstone is a version); Keep both: local kept. Ids
  // are remapped as I3 matched them; a product line whose product is not live afterwards is dropped.
  const liveAfter = new Set(local.products.filter((p) => p.deletedAt === null).map((p) => p.id));
  for (const w of [...productWrites, ...tombstoneWrites, ...locationWrites]) {
    if (w.table !== 'products') continue;
    if (w.op === 'delete' || w.record.deletedAt !== null) liveAfter.delete(w.record.id);
    else liveAfter.add(w.record.id);
  }
  const liveCategories = new Set([
    ...local.categories.filter((c) => c.deletedAt === null).map((c) => c.id),
    ...maps.newCategories.map((c) => c.id),
  ]);
  const shoppingWrites = shoppingPlan(source, local, rule, {
    product: (id) => productIdOf.get(id) ?? id,
    category: (id) => maps.categories.get(id) ?? id,
    batch: (id) => batchIdOf.get(id) ?? id,
    liveProducts: liveAfter,
    liveCategories,
    batches: new Set([...local.batches.map((b) => b.id), ...batchWrites.map((w) => w.record.id)]),
  });

  return {
    mode: 'merge',
    writes: [
      ...writes,
      ...productWrites,
      ...batchWrites,
      ...tombstoneWrites,
      ...eventWrites,
      ...reviewWrites,
      ...locationWrites,
      ...correctionWrites,
      ...shoppingWrites,
    ],
    counts,
  };
}

/* ------------------------------------------------------------------ shopping list (SL 9.3) */

/** Live rows of the file whose id is not on this phone: what the preview counts. */
function newShoppingRows(source: ImportSource, local: ImportData): ShoppingItem[] {
  if (source.kind !== 'json' || fieldsNewerThan('shoppingItems', source.schemaVersion).size > 0) return [];
  const here = new Set((local.shoppingItems ?? []).map((r) => r.id));
  return (source.data.shoppingItems ?? []).filter((r) => r.deletedAt === null && !here.has(r.id));
}

interface ShoppingMaps {
  product(id: Id): Id;
  category(id: Id): Id;
  batch(id: Id): Id;
  liveProducts: ReadonlySet<Id>;
  liveCategories: ReadonlySet<Id>;
  batches: ReadonlySet<Id>;
}

/** I5 for `shoppingItems`: the writes, in the file's order. */
export function shoppingPlan(
  source: ImportSource,
  local: ImportData,
  rule: ConflictRule,
  maps: ShoppingMaps,
): MergeWrite[] {
  // FIELDS_SINCE: a file older than the list never writes over it.
  if (source.kind !== 'json' || fieldsNewerThan('shoppingItems', source.schemaVersion).size > 0) return [];
  const here = new Map((local.shoppingItems ?? []).map((r) => [r.id, r]));
  const out: MergeWrite[] = [];
  for (const row of source.data.shoppingItems ?? []) {
    const mine = here.get(row.id);
    if (!mine && row.deletedAt !== null) continue;
    if (mine && (rule === 'keepBoth' || !later(row.updatedAt, mine.updatedAt))) continue;
    const remapped: ShoppingItem = {
      ...row,
      productId: row.productId === null ? null : maps.product(row.productId),
      categoryId: row.categoryId === null ? null : maps.category(row.categoryId),
      replacesBatchId: row.replacesBatchId === null ? null : maps.batch(row.replacesBatchId),
    };
    if (remapped.categoryId !== null && !maps.liveCategories.has(remapped.categoryId)) remapped.categoryId = null;
    if (remapped.replacesBatchId !== null && !maps.batches.has(remapped.replacesBatchId)) remapped.replacesBatchId = null;
    if (row.deletedAt === null && remapped.productId !== null && !maps.liveProducts.has(remapped.productId)) {
      // A product line whose product is not live after the import is dropped; a pack choice is forgotten.
      if (remapped.kind === 'product') continue;
      remapped.productId = null;
    }
    out.push({ table: 'shoppingItems', record: remapped, op: row.deletedAt === null ? 'put' : 'delete' });
  }
  return out;
}
