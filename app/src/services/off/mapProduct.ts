// SPDX-License-Identifier: GPL-3.0-only
// Maps an Open Food Facts v3.6 response to a scan-cache entry (docs/architecture.md 10.2 rule 2).
// Pure: no I/O. The response shape is recorded in tests/fixtures/off/README.md.
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.
import type {
  Barcode,
  BuiltInCategoryId,
  IsoInstant,
  KcalBasis,
  ScanCacheEntry,
} from '../../domain/types';

export type Mapped =
  | { status: 'found'; entry: ScanCacheEntry }
  | { status: 'notFound'; entry: ScanCacheEntry }
  | { status: 'rateLimited' }
  | { status: 'error'; kind: 'http' | 'parse' };

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown): string | null => (typeof v === 'string' ? v : null);
const num = (v: unknown): number | null => {
  const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v;
  return typeof n === 'number' && Number.isFinite(n) ? n : null;
};

export function notFoundEntry(barcode: Barcode, now: IsoInstant): ScanCacheEntry {
  return {
    barcode,
    status: 'notFound',
    fetchedAt: now,
    name: null,
    brand: null,
    quantityText: null,
    volumeMl: null,
    massG: null,
    kcalPer100: null,
    kcalBasis: null,
    categoryHint: null,
    lang: null,
    kjPer100: null,
    offTags: null,
    drainedMassG: null,
  };
}

/** `product_quantity` + `product_quantity_unit` -> ml or g; anything else -> null. */
export function parseQuantity(
  quantity: unknown,
  unit: unknown,
): { volumeMl: number | null; massG: number | null } {
  const q = num(quantity);
  const u = str(unit)?.trim().toLowerCase();
  const none = { volumeMl: null, massG: null };
  if (q === null || q <= 0 || !u) return none;
  const ml = { ml: 1, cl: 10, l: 1000 }[u as 'ml' | 'cl' | 'l'];
  if (ml) return clampInt({ volumeMl: q * ml, massG: null });
  const g = { g: 1, kg: 1000 }[u as 'g' | 'kg'];
  if (g) return clampInt({ volumeMl: null, massG: q * g });
  return none;
}

/** Product fields are integers 1-1 000 000 (4.6); out-of-range values are dropped. */
function clampInt(v: { volumeMl: number | null; massG: number | null }) {
  const fix = (n: number | null) => {
    if (n === null) return null;
    const r = Math.round(n);
    return r >= 1 && r <= 1_000_000 ? r : null;
  };
  return { volumeMl: fix(v.volumeMl), massG: fix(v.massG) };
}

/**
 * kcal per 100 g/ml. v3.6: `nutrition.aggregated_set` with `preparation: 'as_sold'`, `per` of
 * `100g` or `100ml`, and `nutrients['energy-kcal'].value` (estimates are ignored). Falls back to the
 * pre-3.5 `nutriments['energy-kcal_100g']` in case a server answers with the old schema.
 */
export function parseKcalPer100(product: Obj): number | null {
  let kcal: number | null = null;
  const agg = isObj(product['nutrition']) ? product['nutrition']['aggregated_set'] : undefined;
  if (isObj(agg)) {
    const per = str(agg['per']);
    const prep = str(agg['preparation']);
    const energy = isObj(agg['nutrients']) ? agg['nutrients']['energy-kcal'] : undefined;
    if (
      (per === '100g' || per === '100ml') &&
      (prep === null || prep === 'as_sold') &&
      isObj(energy)
    ) {
      const unit = str(energy['unit']);
      if (energy['source'] !== 'estimate' && (unit === null || unit === 'kcal'))
        kcal = num(energy['value']);
    }
  }
  if (kcal === null && isObj(product['nutriments']))
    kcal = num(product['nutriments']['energy-kcal_100g']);
  if (kcal === null || kcal < 0 || kcal > 900) return null;
  return Math.round(kcal * 10) / 10;
}

/**
 * kJ per 100 g/ml for the kJ/kcal cross-check (docs/design/label-check.md §5.3, rule R8): the
 * `energy-kj` (or `energy` in kJ) nutrient of the same aggregated set, else the legacy
 * `nutriments['energy-kj_100g']`. Estimates are ignored.
 */
export function parseKjPer100(product: Obj): number | null {
  let kj: number | null = null;
  const agg = isObj(product['nutrition']) ? product['nutrition']['aggregated_set'] : undefined;
  if (isObj(agg)) {
    const per = str(agg['per']);
    const prep = str(agg['preparation']);
    const nutrients = isObj(agg['nutrients']) ? agg['nutrients'] : {};
    const energy = isObj(nutrients['energy-kj']) ? nutrients['energy-kj'] : nutrients['energy'];
    if ((per === '100g' || per === '100ml') && (prep === null || prep === 'as_sold') && isObj(energy)) {
      const unit = str(energy['unit']);
      if (energy['source'] !== 'estimate' && (unit === null || unit.toLowerCase() === 'kj')) kj = num(energy['value']);
    }
  }
  if (kj === null && isObj(product['nutriments'])) kj = num(product['nutriments']['energy-kj_100g']);
  if (kj === null || kj < 0 || kj > 4000) return null;
  return Math.round(kj * 10) / 10;
}

/** `categories_tags` kept for the density classes of rule R13: strings only, at most 20. */
export function offTagsFrom(tags: unknown): string[] | null {
  if (!Array.isArray(tags)) return null;
  const list = tags.filter((t): t is string => typeof t === 'string' && t.length <= 80).slice(0, 20);
  return list.length > 0 ? list : null;
}

export function categoryHintFrom(tags: unknown): BuiltInCategoryId | null {
  if (!Array.isArray(tags)) return null;
  const list = tags.filter((t): t is string => typeof t === 'string');
  if (list.length === 0) return null;
  if (list.includes('en:waters')) return 'cat_water';
  if (list.some((t) => t === 'en:pet-foods' || /^en:.*pet-foods?$/.test(t))) return 'cat_pets';
  return 'cat_food';
}

/** First comma-separated value, trimmed; empty -> null. */
function firstBrand(brands: unknown): string | null {
  const first = str(brands)?.split(',')[0]?.trim();
  return first ? first.slice(0, 80) : null;
}

function emptyToNull(v: unknown): string | null {
  const s = str(v)?.trim();
  return s ? s : null;
}

/** True when a v3 body says the product does not exist. */
function saysNotFound(body: Obj): boolean {
  const result = isObj(body['result']) ? str(body['result']['id']) : null;
  if (result === 'product_not_found') return true;
  const errors = Array.isArray(body['errors']) ? body['errors'] : [];
  return errors.some(
    (e) => isObj(e) && isObj(e['message']) && e['message']['id'] === 'product_not_found',
  );
}

export function mapResponse(
  barcode: Barcode,
  status: number,
  body: unknown,
  now: IsoInstant,
): Mapped {
  if (status === 429 || status === 503) return { status: 'rateLimited' };
  if (status === 404) return { status: 'notFound', entry: notFoundEntry(barcode, now) };
  if (status !== 200) return { status: 'error', kind: 'http' };
  if (!isObj(body)) return { status: 'error', kind: 'parse' };
  if (saysNotFound(body)) return { status: 'notFound', entry: notFoundEntry(barcode, now) };
  const product = body['product'];
  if (!isObj(product)) return { status: 'error', kind: 'parse' };

  const name = emptyToNull(product['product_name']);
  // A product without a name is no help to the add flow: treat it as not found (10.2 rule 2).
  if (name === null) return { status: 'notFound', entry: notFoundEntry(barcode, now) };

  const { volumeMl, massG } = parseQuantity(
    product['product_quantity'],
    product['product_quantity_unit'],
  );
  const kcalPer100 = parseKcalPer100(product);
  const kcalBasis: KcalBasis | null = kcalPer100 === null ? null : volumeMl !== null ? 'ml' : 'g';
  return {
    status: 'found',
    entry: {
      barcode,
      status: 'found',
      fetchedAt: now,
      name: name.slice(0, 120),
      brand: firstBrand(product['brands']),
      quantityText: emptyToNull(product['quantity']),
      volumeMl,
      massG,
      kcalPer100,
      kcalBasis,
      categoryHint: categoryHintFrom(product['categories_tags']),
      lang: emptyToNull(product['lang']),
      kjPer100: parseKjPer100(product),
      offTags: offTagsFrom(product['categories_tags']),
      // §5.3: the v3.6 product schema has no separate drained-weight field in the requested
      // fields; rule R4 reads both weights from `quantity` ("120 g (78 g)") instead.
      drainedMassG: null,
    },
  };
}
