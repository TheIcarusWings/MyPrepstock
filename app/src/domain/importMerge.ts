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
  Location,
  Product,
  StockEvent,
} from './types';

export type ImportData = ExportFileV1['data'];

/** What a file contributes. CSV files carry no household, pets, settings, events or reviews. */
export interface ImportSource {
  kind: 'json' | 'csv';
  data: ImportData;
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
  | { table: 'locations'; record: Location; op: 'put' }
  | { table: 'products'; record: Product; op: 'put' }
  | { table: 'batches'; record: Batch; op: 'put' | 'delete' }
  | { table: 'stockEvents'; record: StockEvent; op: 'put' }
  | { table: 'kitReviews'; record: KitReview; op: 'put' };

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
] as const satisfies readonly (keyof Product)[];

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

const fold = (s: string): string => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** I2: no live product and onboarding not completed. */
export function isEmptyDevice(local: ImportData): boolean {
  const live = local.products.some((p) => p.deletedAt === null);
  const onboarded = local.settings.some((s) => s.deletedAt === null && s.onboardingCompletedAt !== null);
  return !live && !onboarded;
}

/* ------------------------------------------------------------------ matching */

interface IdMaps {
  categories: Map<Id, Id>;
  locations: Map<Id, Id>;
  newCategories: Category[];
  newLocations: Location[];
}

function sameLabel(a: { name: string | null; nameKey: string | null }, b: { name: string | null; nameKey: string | null }) {
  if (a.name !== null && b.name !== null) return fold(a.name) === fold(b.name);
  return a.nameKey !== null && b.nameKey !== null && a.nameKey === b.nameKey;
}

/** I3: categories and locations match by id, else by name ignoring case, else they are created. */
function mapNamed<T extends Category | Location>(
  file: readonly T[],
  local: readonly T[],
  needed: ReadonlySet<Id>,
): { map: Map<Id, Id>; created: T[] } {
  const liveLocal = local.filter((r) => r.deletedAt === null);
  const map = new Map<Id, Id>();
  const created: T[] = [];
  for (const row of file) {
    if (row.deletedAt !== null && !needed.has(row.id)) continue;
    const match = liveLocal.find((l) => l.id === row.id) ?? liveLocal.find((l) => sameLabel(l, row));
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
}

interface ProductEntry {
  imported: Product;
  /** The imported product with its references already pointing at this phone's rows. */
  mapped: Product;
  local: Product | null;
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

function productFieldsEqual(kind: 'json' | 'csv', a: Product, b: Product): boolean {
  if (kind === 'csv') {
    if (unitKcal(a) !== unitKcal(b)) return false;
    return CSV_PRODUCT_FIELDS.every((f) => f === 'kcalPerUnit' || a[f] === b[f]);
  }
  return PRODUCT_FIELDS.every((f) => a[f] === b[f]);
}

function batchDiffers(imported: Batch, local: Batch, locationId: Id): boolean {
  return (
    imported.quantity !== local.quantity ||
    imported.expiryDate !== local.expiryDate ||
    imported.filledOn !== local.filledOn ||
    locationId !== local.locationId
  );
}

function classify(source: ImportSource, local: ImportData): Classified {
  const maps = mapNamedRows(source.data, local);
  const liveLocalProducts = local.products.filter((p) => p.deletedAt === null);
  const byId = new Map(liveLocalProducts.map((p) => [p.id, p]));
  const byBarcode = new Map(liveLocalProducts.flatMap((p) => (p.barcode === null ? [] : [[p.barcode, p] as const])));
  const byName = new Map(liveLocalProducts.map((p) => [`${fold(p.name)}|${p.categoryId}`, p]));
  const localLiveBatches = new Map<Id, Batch[]>();
  for (const b of local.batches) {
    if (b.deletedAt !== null) continue;
    const list = localLiveBatches.get(b.productId) ?? [];
    list.push(b);
    localLiveBatches.set(b.productId, list);
  }

  const entries: ProductEntry[] = [];
  for (const imported of source.data.products) {
    if (imported.deletedAt !== null) continue;
    const mapped = mapProduct(imported, maps);
    const lp =
      byId.get(imported.id) ??
      (imported.barcode === null ? undefined : byBarcode.get(imported.barcode)) ??
      byName.get(`${fold(imported.name)}|${mapped.categoryId}`) ??
      null;
    const fileBatches = source.data.batches.filter((b) => b.productId === imported.id);
    const liveFile = fileBatches.filter((b) => b.deletedAt === null);
    if (!lp) {
      entries.push({
        imported,
        mapped,
        local: null,
        pairs: liveFile.map((b) => ({ imported: b, local: null })),
        tombstones: [],
        localOnly: [],
        detailsDiffer: false,
        quantitiesDiffer: false,
        klass: 'new',
      });
      continue;
    }

    const candidates = localLiveBatches.get(lp.id) ?? [];
    const claimed = new Set<Id>();
    const pairs: BatchPair[] = [];
    // Ids first, then the merge key (§8.6) after mapping ids.
    for (const b of liveFile) {
      const found = candidates.find((c) => !claimed.has(c.id) && c.id === b.id);
      if (found) claimed.add(found.id);
      pairs.push({ imported: b, local: found ?? null });
    }
    for (const pair of pairs) {
      if (pair.local) continue;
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
    const detailsDiffer = !productFieldsEqual(source.kind, lp, mapped);
    entries.push({
      imported,
      mapped,
      local: lp,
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
  for (const e of entries) {
    if (e.klass === 'new') preview.added.push({ name: e.imported.name });
    else if (e.local === null) continue;
    else if (e.klass === 'unchanged') preview.unchanged.push({ productId: e.local.id, name: e.local.name });
    else
      preview.conflicts.push({
        productId: e.local.id,
        name: e.local.name,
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

  for (const c of maps.newCategories) writes.push({ table: 'categories', record: c, op: 'put' });
  for (const l of maps.newLocations) writes.push({ table: 'locations', record: l, op: 'put' });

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

  for (const e of entries) {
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
    // Product fields: the side with the later updatedAt wins as a whole row (Keep newest); local kept (Keep both).
    if (rule === 'keepNewest' && e.detailsDiffer && e.imported.updatedAt > lp.updatedAt) {
      const picked: Record<string, unknown> = {};
      for (const f of fields) picked[f] = e.mapped[f];
      // A barcode held by another live product here is not taken over (barcodes are unique).
      const holder = e.mapped.barcode === null ? undefined : liveLocalBarcodes.get(e.mapped.barcode);
      if (holder !== undefined && holder !== lp.id) picked.barcode = lp.barcode;
      productWrites.push({ table: 'products', record: { ...lp, ...picked } as Product, op: 'put' });
      wrote = true;
    }

    for (const pair of e.pairs) {
      const target = pair.local;
      if (!target) {
        // Imported live batch with no local match: inserted under both rules.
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

  return {
    mode: 'merge',
    writes: [...writes, ...productWrites, ...batchWrites, ...eventWrites, ...reviewWrites],
    counts,
  };
}
