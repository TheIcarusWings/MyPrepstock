// SPDX-License-Identifier: GPL-3.0-only
// Structural validation of a snapshot (or export) file before it may be restored (docs/architecture.md
// 10.4 rule 6, 10.5.4): envelope, versions, every row through domain/validation.ts, and the
// references inside the file. A file is accepted or rejected as a whole. The full JSON Schema of
// the export format arrives with T18; this check is deliberately strict on its own.
import { liftExportData } from '../../data/migrations/rows';
import { SCHEMA_VERSION, SYNCED_STORES } from '../../data/schema';
import {
  EXPORT_FORMAT,
  type Category,
  type ExportFileV1,
  type Id,
  type Product,
  type SyncedTable,
} from '../../domain/types';
import { validate } from '../../domain/validation';

export type ParseResult = { ok: true; file: ExportFileV1 } | { ok: false; error: string };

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
    if (!Array.isArray(raw.data[table])) return { ok: false, error: `invalid: data.${table}` };
  }
  const data = liftExportData(raw.data as ExportFileV1['data'], schemaVersion);
  const error = validateData(data);
  if (error) return { ok: false, error };
  const counts = {} as ExportFileV1['counts'];
  for (const table of SYNCED_STORES) counts[table] = data[table].length;
  return { ok: true, file: { ...(raw as unknown as ExportFileV1), schemaVersion: SCHEMA_VERSION, counts, data } };
}

function validateData(data: ExportFileV1['data']): string | null {
  const categories = new Map<Id, Category>(data.categories.map((c) => [c.id, c]));
  const locations = new Set(data.locations.map((l) => l.id));
  const products = new Map<Id, Product>(data.products.map((p) => [p.id, p]));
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
        validateRow(table, row, { categories, locations, products, data });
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

function validateRow(
  table: SyncedTable,
  row: Record<string, unknown>,
  ctx: {
    categories: Map<Id, Category>;
    locations: Set<Id>;
    products: Map<Id, Product>;
    data: ExportFileV1['data'];
  },
): void {
  switch (table) {
    case 'products': {
      const p = row as unknown as Product;
      const category = ctx.categories.get(p.categoryId);
      if (!category) throw new Error('product → category missing');
      validate('products', p, { product: { category, others: ctx.data.products } });
      return;
    }
    case 'batches': {
      const b = row as unknown as ExportFileV1['data']['batches'][number];
      const product = ctx.products.get(b.productId);
      if (!product) throw new Error('batch → product missing');
      if (!ctx.locations.has(b.locationId)) throw new Error('batch → location missing');
      validate('batches', b, { batch: { product } });
      return;
    }
    case 'stockEvents':
      if (typeof row.groupId !== 'string' || typeof row.batchId !== 'string') throw new Error('event fields');
      return;
    default:
      validate(table, row);
  }
}
