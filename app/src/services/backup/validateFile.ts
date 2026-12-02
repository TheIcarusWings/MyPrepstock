// SPDX-License-Identifier: GPL-3.0-only
// Structural validation of a snapshot (or export) file before it may be restored (docs/architecture.md
// 10.4 rule 6, 10.5.4): envelope, versions, every row through domain/validation.ts, and the
// references inside the file. A file is accepted or rejected as a whole. The full JSON Schema of
// the export format arrives with T18; this check is deliberately strict on its own.
// It enforces the same cross-row invariants as the write path (data/write.ts), for live rows only:
// a tombstone never blocks a restore (M3). References that can be repaired safely are repaired (m3).
// Every check is linear in the file size (m6).
import { liftExportData, TABLE_SINCE } from '../../data/migrations/rows';
import { SCHEMA_VERSION, SYNCED_STORES } from '../../data/schema';
import {
  EXPORT_FORMAT,
  type Category,
  type ExportFileV1,
  type Id,
  type Location,
  type Product,
  type SyncedTable,
} from '../../domain/types';
import { ValidationError, validate } from '../../domain/validation';

/**
 * `file` is lifted to the current schema version; `fromSchemaVersion` is the version the file was
 * written at, so an import can tell which fields the file never knew (domain/importMerge FIELDS_SINCE).
 */
export type ParseResult = { ok: true; file: ExportFileV1; fromSchemaVersion: number } | { ok: false; error: string };

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isIso = (v: unknown) => typeof v === 'string' && !Number.isNaN(Date.parse(v));

export function parseBackupFile(text: string): ParseResult {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: 'notJson' };
  }
  return parseBackupObject(raw);
}

/** The same checks on an already parsed value (Import runs the JSON Schema and the sanitiser first). */
export function parseBackupObject(raw: unknown): ParseResult {
  if (!isObj(raw) || raw.format !== EXPORT_FORMAT) return { ok: false, error: 'notMyPrepstock' };
  if (raw.formatVersion !== 1) return { ok: false, error: 'newerVersion' };
  const schemaVersion = raw.schemaVersion;
  if (typeof schemaVersion !== 'number' || !Number.isInteger(schemaVersion) || schemaVersion < 1) {
    return { ok: false, error: 'invalid: schemaVersion' };
  }
  if (schemaVersion > SCHEMA_VERSION) return { ok: false, error: 'newerVersion' };
  if (raw.kind !== 'export' && raw.kind !== 'snapshot') return { ok: false, error: 'invalid: kind' };
  if (!isIso(raw.exportedAt)) return { ok: false, error: 'invalid: exportedAt' };
  if (typeof raw.deviceId !== 'string') return { ok: false, error: 'invalid: deviceId' };
  if (!isObj(raw.data)) return { ok: false, error: 'invalid: data' };
  for (const table of SYNCED_STORES) {
    // A table added by a later version is missing from an older file; the lift adds it (§6.2 rule 7).
    if ((TABLE_SINCE[table] ?? 1) > schemaVersion && raw.data[table] === undefined) continue;
    if (!Array.isArray(raw.data[table])) return { ok: false, error: `invalid: data.${table}` };
  }
  const data = repairData(liftExportData(raw.data as ExportFileV1['data'], schemaVersion));
  const error = validateData(data);
  if (error) return { ok: false, error };
  const counts = {} as ExportFileV1['counts'];
  for (const table of SYNCED_STORES) counts[table] = data[table].length;
  return {
    ok: true,
    file: { ...(raw as unknown as ExportFileV1), schemaVersion: SCHEMA_VERSION, counts, data },
    fromSchemaVersion: schemaVersion,
  };
}

/**
 * m3: references the app can repair without losing anything are repaired, not rejected: a usual
 * place or last-used location that is missing or deleted becomes null, and a history event that
 * points at no product or batch of the file is dropped (it could only break Undo).
 */
/** The rows that are objects (the others are rejected by validateData). */
const objects = <T>(rows: readonly T[]): T[] => rows.filter((r) => isObj(r));

function repairData(data: ExportFileV1['data']): ExportFileV1['data'] {
  // Malformed rows are left as they are, for validateData to reject.
  const liveLocations = new Set(objects(data.locations).filter((l) => l.deletedAt === null).map((l) => l.id));
  const productIds = new Set(objects(data.products).map((p) => p.id));
  const batchIds = new Set(objects(data.batches).map((b) => b.id));
  const liveLocation = (id: Id | null) => id === null || liveLocations.has(id);
  const categoryIds = new Set(objects(data.categories).map((c) => c.id));
  return {
    ...data,
    labelCorrections: data.labelCorrections ?? [],
    // shopping-list.md SL 9.3: a list line pointing at no product of the file is dropped; a missing
    // aisle or replaced batch becomes null (the repair rule of §10.5.4).
    shoppingItems: (data.shoppingItems ?? [])
      .filter((s) => !isObj(s) || s.kind !== 'product' || (typeof s.productId === 'string' && productIds.has(s.productId)))
      .map((s) => {
        if (!isObj(s)) return s;
        let out = s;
        if (s.categoryId != null && !categoryIds.has(s.categoryId)) out = { ...out, categoryId: null };
        if (s.replacesBatchId != null && !batchIds.has(s.replacesBatchId)) out = { ...out, replacesBatchId: null };
        if (s.kind === 'auto' && s.productId != null && !productIds.has(s.productId)) out = { ...out, productId: null };
        return out;
      }),
    products: data.products.map((p) =>
      isObj(p) && p.deletedAt === null && !liveLocation(p.usualLocationId) ? { ...p, usualLocationId: null } : p,
    ),
    settings: data.settings.map((s) =>
      !isObj(s) || liveLocation(s.lastUsedLocationId ?? null) ? s : { ...s, lastUsedLocationId: null },
    ),
    stockEvents: data.stockEvents.filter(
      (e) => !isObj(e) || (productIds.has(e.productId) && batchIds.has(e.batchId)),
    ),
  };
}

/** The checks of the write path (data/write.ts validateInTx) that need other rows, built once (m6). */
interface CrossRows {
  categories: Map<Id, Category>;
  locations: Map<Id, Location>;
  products: Map<Id, Product>;
  /** Live products by barcode (M3: tombstones are exempt from the uniqueness rule). */
  liveByBarcode: Map<string, Product[]>;
  liveCategoriesByName: Map<string, Category[]>;
  liveLocationsByName: Map<string, Location[]>;
  openReviews: number;
}

function groupLive<T extends { deletedAt: string | null }>(rows: readonly T[], key: (row: T) => string | null) {
  const out = new Map<string, T[]>();
  for (const row of rows) {
    if (row.deletedAt !== null) continue;
    const k = key(row);
    if (k === null) continue;
    const list = out.get(k);
    if (list) list.push(row);
    else out.set(k, [row]);
  }
  return out;
}

const lowerName = (row: { name: string | null }) => (typeof row.name === 'string' ? row.name.toLowerCase() : null);

function crossRows(data: ExportFileV1['data']): CrossRows {
  const products = objects(data.products);
  const categories = objects(data.categories);
  const locations = objects(data.locations);
  return {
    categories: new Map(categories.map((c) => [c.id, c])),
    locations: new Map(locations.map((l) => [l.id, l])),
    products: new Map(products.map((p) => [p.id, p])),
    liveByBarcode: groupLive(products, (p) => (typeof p.barcode === 'string' ? p.barcode : null)),
    liveCategoriesByName: groupLive(categories, lowerName),
    liveLocationsByName: groupLive(locations, lowerName),
    openReviews: objects(data.kitReviews).filter((r) => r.deletedAt === null && r.completedOn === null).length,
  };
}

function validateData(data: ExportFileV1['data']): string | null {
  const ctx = crossRows(data);
  for (const table of SYNCED_STORES) {
    const rows = data[table] as unknown[];
    const ids = new Set<string>();
    for (let i = 0; i < rows.length; i += 1) {
      const row = rows[i];
      const where = `row ${i + 1} of ${table}`;
      if (!isObj(row) || typeof row.id !== 'string' || !isIso(row.createdAt) || !isIso(row.updatedAt)) {
        return `invalid: ${where}`;
      }
      if (row.deletedAt !== null && !isIso(row.deletedAt)) return `invalid: ${where}`;
      if (ids.has(row.id)) return `invalid: ${where} (duplicate id)`;
      ids.add(row.id);
      try {
        validateRow(table, row, ctx);
      } catch (e) {
        return `invalid: ${where}: ${(e as Error).message}`;
      }
    }
  }
  if (!data.household.some((h) => h.deletedAt === null) || !data.settings.some((s) => s.deletedAt === null)) {
    return 'invalid: household or settings missing';
  }
  return null;
}

function validateRow(table: SyncedTable, row: Record<string, unknown>, ctx: CrossRows): void {
  const live = row.deletedAt === null;
  switch (table) {
    case 'products': {
      const p = row as unknown as Product;
      const category = ctx.categories.get(p.categoryId);
      if (!category) throw new Error('product → category missing');
      if (live && category.deletedAt !== null) throw new ValidationError('categoryId', 'live category');
      // As in the write path, uniqueness is checked for live rows only (M3).
      const others = live && typeof p.barcode === 'string' ? (ctx.liveByBarcode.get(p.barcode) ?? []) : [];
      validate('products', p, { product: { category, others } });
      return;
    }
    case 'batches': {
      const b = row as unknown as ExportFileV1['data']['batches'][number];
      const product = ctx.products.get(b.productId);
      if (!product) throw new Error('batch → product missing');
      const location = ctx.locations.get(b.locationId);
      if (!location) throw new Error('batch → location missing');
      if (live && product.deletedAt !== null) throw new ValidationError('productId', 'live product');
      if (live && location.deletedAt !== null) throw new ValidationError('locationId', 'live location');
      validate('batches', b, { batch: { product } });
      return;
    }
    case 'categories': {
      const others = live ? (ctx.liveCategoriesByName.get(lowerName(row as { name: string | null }) ?? '') ?? []) : [];
      validate('categories', row, { category: { others } });
      return;
    }
    case 'locations': {
      const others = live ? (ctx.liveLocationsByName.get(lowerName(row as { name: string | null }) ?? '') ?? []) : [];
      validate('locations', row, { location: { others } });
      return;
    }
    case 'kitReviews':
      validate('kitReviews', row);
      if (live && row.completedOn === null && ctx.openReviews > 1) {
        throw new ValidationError('completedOn', 'at most one review in progress');
      }
      return;
    case 'stockEvents':
      if (typeof row.groupId !== 'string' || typeof row.batchId !== 'string') throw new Error('event fields');
      return;
    default:
      validate(table, row);
  }
}
