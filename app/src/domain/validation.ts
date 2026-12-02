// SPDX-License-Identifier: GPL-3.0-only
// MyPrepstock — entity invariants (architecture.md §4). Runs on every write and every imported row.
// An invalid record throws `ValidationError(field, rule)`.
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.

import { isLocalDate, lastDayOfMonth, toYearMonth } from './dates';
import { missingDetails } from './product';
import type {
  Batch,
  Category,
  Household,
  KitReview,
  LabelCorrection,
  LabelFlagId,
  LocalDate,
  Location,
  Pet,
  Product,
  Settings,
  ShoppingItem,
  SyncedTable,
} from './types';

export class ValidationError extends Error {
  readonly field: string;
  readonly rule: string;

  constructor(field: string, rule: string) {
    super(`Invalid ${field}: ${rule}`);
    this.name = 'ValidationError';
    this.field = field;
    this.rule = rule;
  }
}

function fail(field: string, rule: string): never {
  throw new ValidationError(field, rule);
}

function int(field: string, v: number, min: number, max: number): void {
  if (!Number.isInteger(v)) fail(field, 'integer');
  if (v < min || v > max) fail(field, `range ${min}-${max}`);
}

function num(field: string, v: number, min: number, max: number): void {
  if (!Number.isFinite(v) || v < min || v > max) fail(field, `range ${min}-${max}`);
}

function optInt(field: string, v: number | null, min: number, max: number): void {
  if (v !== null) int(field, v, min, max);
}

function text(field: string, v: string, min: number, max: number): void {
  if (v !== v.trim()) fail(field, 'trimmed');
  if (v.length < min || v.length > max) fail(field, `length ${min}-${max}`);
}

function optText(field: string, v: string | null, max: number): void {
  if (v === null) return;
  if (v === '') fail(field, 'empty string must be null');
  text(field, v, 1, max);
}

function date(field: string, v: LocalDate): void {
  if (!isLocalDate(v)) fail(field, 'LocalDate');
}

function timeOfDay(field: string, v: string): void {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(v);
  if (!m) fail(field, 'HH:mm');
  if (Number(m[2]) % 5 !== 0) fail(field, 'five-minute steps');
}

/* ------------------------------------------------------------------ */

export function validateHousehold(h: Pick<Household, 'adults' | 'children'>): void {
  int('adults', h.adults, 0, 20);
  int('children', h.children, 0, 20);
  if (h.adults + h.children < 1) fail('adults', 'adults + children >= 1');
}

export function validatePet(p: Pick<Pet, 'name' | 'waterMlPerDay' | 'foodGPerDay'>): void {
  optText('name', p.name, 40);
  int('waterMlPerDay', p.waterMlPerDay, 0, 20000);
  int('foodGPerDay', p.foodGPerDay, 0, 10000);
}

export function validateSettings(s: Settings): void {
  int('targetDays', s.targetDays, 1, 365);
  int('waterMlPerPersonPerDay', s.waterMlPerPersonPerDay, 500, 20000);
  if (s.waterMlPerPersonPerDay % 500 !== 0) fail('waterMlPerPersonPerDay', 'multiple of 500');
  int('kcalPerAdultPerDay', s.kcalPerAdultPerDay, 500, 6000);
  int('kcalPerChildPerDay', s.kcalPerChildPerDay, 300, 6000);
  if (s.alertThresholds.length !== 3) fail('alertThresholds', 'exactly three');
  s.alertThresholds.forEach((t, i) => {
    int(`alertThresholds[${i}].days`, t.days, 1, 365);
    const previous = s.alertThresholds[i - 1];
    if (previous && t.days >= previous.days) fail('alertThresholds', 'strictly descending');
  });
  timeOfDay('notificationTime', s.notificationTime);
  int('kitReviewIntervalMonths', s.kitReviewIntervalMonths, 1, 24);
  int('waterRotationMonths', s.waterRotationMonths, 1, 24);
  if (s.countryPresetId === '') fail('countryPresetId', 'required');
}

export interface CategoryContext {
  /** Other live categories, for the name-uniqueness rule. */
  others?: readonly Pick<Category, 'id' | 'name' | 'deletedAt'>[];
}

function sameName(a: string | null, b: string | null): boolean {
  return a !== null && b !== null && a.toLowerCase() === b.toLowerCase();
}

export function validateCategory(c: Category, ctx: CategoryContext = {}): void {
  if ((c.nameKey === null) === (c.name === null)) fail('name', 'exactly one of nameKey and name');
  if (c.name !== null) text('name', c.name, 1, 40);
  if (!c.builtIn) {
    if (c.name === null) fail('name', 'required for custom categories');
    if (c.role !== 'other') fail('role', 'custom categories have role other');
    if (c.illustrationId !== 'toolbox') fail('illustrationId', 'custom categories use toolbox');
  }
  // Uniqueness rules bind live rows only: a tombstone never conflicts (M3).
  if (c.deletedAt === null && ctx.others?.some((o) => o.id !== c.id && o.deletedAt === null && sameName(o.name, c.name))) {
    fail('name', 'unique');
  }
}

export interface LocationContext {
  others?: readonly Pick<Location, 'id' | 'name' | 'deletedAt'>[];
}

export function validateLocation(l: Location, ctx: LocationContext = {}): void {
  if ((l.nameKey === null) === (l.name === null)) fail('name', 'exactly one of nameKey and name');
  if (l.name !== null) text('name', l.name, 1, 40);
  // Go-bag fields (schema version 2, docs/design/go-bag.md G 2.1): required on every location.
  if (typeof l.isBag !== 'boolean') fail('isBag', 'boolean');
  if (l.bagType !== 'home' && l.bagType !== 'car') fail('bagType', 'home or car');
  if (l.keptIn === undefined) fail('keptIn', 'required');
  optText('keptIn', l.keptIn, 60);
  int('targetHours', l.targetHours, 1, 720);
  if (l.people === undefined) fail('people', 'required');
  if (l.people !== null) {
    if (typeof l.people !== 'object') fail('people', 'object or null');
    int('people.adults', l.people.adults, 0, 20);
    int('people.children', l.people.children, 0, 20);
    if (l.people.adults + l.people.children < 1) fail('people', 'adults + children >= 1');
  }
  if (typeof l.includePets !== 'boolean') fail('includePets', 'boolean');
  if (typeof l.countsTowardHome !== 'boolean') fail('countsTowardHome', 'boolean');
  if (l.checklist !== 'preset' && l.checklist !== 'none') fail('checklist', 'preset or none');
  if (l.deletedAt === null && ctx.others?.some((o) => o.id !== l.id && o.deletedAt === null && sameName(o.name, l.name))) {
    fail('name', 'unique');
  }
}

export interface ProductContext {
  /** The product's category, to check `needsDetails` and `kind`. */
  category?: Pick<Category, 'id' | 'role'>;
  /** Other products, for barcode uniqueness among live ones. */
  others?: readonly Pick<Product, 'id' | 'barcode' | 'deletedAt'>[];
}

export function validateProduct(p: Product, ctx: ProductContext = {}): void {
  text('name', p.name, 1, 120);
  optText('brand', p.brand, 80);
  if (p.barcode !== null && !/^\d{8,14}$/.test(p.barcode)) fail('barcode', '8-14 digits');
  if (p.unit === 'custom' !== (p.unitLabel !== null)) fail('unitLabel', 'set iff unit is custom');
  optText('unitLabel', p.unitLabel, 20);
  optInt('volumeMl', p.volumeMl, 1, 1_000_000);
  optInt('massG', p.massG, 1, 1_000_000);
  optInt('kcalPerUnit', p.kcalPerUnit, 0, 100_000);
  if (p.kcalPer100 !== null) num('kcalPer100', p.kcalPer100, 0, 900);
  if ((p.kcalBasis === null) !== (p.kcalPer100 === null)) fail('kcalBasis', 'null iff kcalPer100 is null');
  optText('notes', p.notes, 2000);
  if (p.kind === 'waterContainer') {
    if (p.categoryId !== 'cat_water') fail('categoryId', 'waterContainer needs cat_water');
    if (p.volumeMl === null) fail('volumeMl', 'required for waterContainer');
    if (p.barcode !== null) fail('barcode', 'waterContainer has no barcode');
    if (p.unit !== 'container') fail('unit', 'waterContainer uses container');
  }
  if (
    p.deletedAt === null &&
    p.barcode !== null &&
    ctx.others?.some((o) => o.id !== p.id && o.deletedAt === null && o.barcode === p.barcode)
  ) {
    fail('barcode', 'unique among live products');
  }
  if (ctx.category) {
    const expected = missingDetails(p, ctx.category).length > 0 ? 1 : 0;
    if (p.needsDetails !== expected) fail('needsDetails', 'matches missingDetails');
  }
  validateLabelFields(p);
}

const SOURCES = ['off', 'user', 'label', 'preset'] as const;
const FLAG_IDS: readonly LabelFlagId[] = [
  'missingSize', 'unitMismatch', 'multipack', 'twoWeights', 'sizeOutlier',
  'missingEnergy', 'waterHasEnergy', 'maybeKj', 'energyImpossible', 'energyEqualsSize',
  'perPackEqualsPer100', 'perPackDisagrees', 'densityOutOfClass',
];
const ISO_INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/;

/**
 * Schema version 3 (docs/design/label-check.md §5.1): the sources of the readiness numbers, the
 * net/drained kind, the check date and the kept flags, shared by products and label corrections.
 */
function validateLabelFields(
  r: Pick<Product, 'volumeMl' | 'massG' | 'kcalPer100' | 'kcalPerUnit' | 'sizeSource' | 'energySource' | 'massKind' | 'checkedAt' | 'dismissedFlags'>,
): void {
  if (r.sizeSource !== null && !SOURCES.includes(r.sizeSource)) fail('sizeSource', 'a number source or null');
  if (r.energySource !== null && !SOURCES.includes(r.energySource)) fail('energySource', 'a number source or null');
  if ((r.sizeSource === null) !== (r.massG === null && r.volumeMl === null)) fail('sizeSource', 'null iff no size');
  if ((r.energySource === null) !== (r.kcalPer100 === null && r.kcalPerUnit === null)) fail('energySource', 'null iff no energy');
  if (r.massKind !== null && r.massKind !== 'net' && r.massKind !== 'drained') fail('massKind', 'net, drained or null');
  if (r.massKind !== null && r.massG === null) fail('massKind', 'only with massG');
  if (r.checkedAt !== null && (typeof r.checkedAt !== 'string' || !ISO_INSTANT.test(r.checkedAt))) fail('checkedAt', 'instant or null');
  if (!Array.isArray(r.dismissedFlags)) fail('dismissedFlags', 'array');
  for (const f of r.dismissedFlags) if (!FLAG_IDS.includes(f)) fail('dismissedFlags', 'flag ids');
  if (new Set(r.dismissedFlags).size !== r.dismissedFlags.length) fail('dismissedFlags', 'unique');
}

/** §5.2: one row per barcode; the id is the barcode. */
export function validateLabelCorrection(c: LabelCorrection): void {
  if (!/^\d{8,14}$/.test(c.barcode)) fail('barcode', '8-14 digits');
  if (c.id !== c.barcode) fail('id', 'equals barcode');
  optInt('volumeMl', c.volumeMl, 1, 1_000_000);
  optInt('massG', c.massG, 1, 1_000_000);
  optInt('kcalPerUnit', c.kcalPerUnit, 0, 100_000);
  if (c.kcalPer100 !== null) num('kcalPer100', c.kcalPer100, 0, 900);
  if ((c.kcalBasis === null) !== (c.kcalPer100 === null)) fail('kcalBasis', 'null iff kcalPer100 is null');
  if (c.kcalBasis !== null && c.kcalBasis !== 'g' && c.kcalBasis !== 'ml') fail('kcalBasis', 'g or ml');
  optInt('packCount', c.packCount, 2, 99);
  validateLabelFields(c);
}

/** Fixed line ids whose `auto` row may carry a pack choice (shopping-list.md SL 5.1). */
const PACK_LINE = /^(water|food|pet)_/;

/** shopping-list.md SL 9.1: the invariants of a stored list line. */
export function validateShoppingItem(s: ShoppingItem): void {
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(s.id)) fail('id', 'id pattern');
  if (s.kind !== 'manual' && s.kind !== 'product' && s.kind !== 'auto') fail('kind', 'manual, product or auto');
  if (s.kind === 'manual') {
    if (typeof s.name !== 'string') fail('name', 'required');
    text('name', s.name, 1, 120);
  } else if (s.name !== null) fail('name', 'manual only');
  if (s.categoryId !== null && s.kind !== 'manual') fail('categoryId', 'manual only');
  if (s.kind === 'product' && (typeof s.productId !== 'string' || s.productId === '')) fail('productId', 'required');
  if (s.kind === 'manual' && s.productId !== null) fail('productId', 'null for manual');
  if (s.kind === 'auto' && s.productId !== null && !PACK_LINE.test(s.id)) fail('productId', 'pack choice of a gap line only');
  if (s.anyProduct !== 0 && s.anyProduct !== 1) fail('anyProduct', '0 or 1');
  if (s.anyProduct === 1 && (s.kind !== 'auto' || !PACK_LINE.test(s.id) || s.productId !== null)) {
    fail('anyProduct', 'gap lines only, without a product');
  }
  if (s.kind === 'auto') {
    if (s.quantity !== null) fail('quantity', 'null for a worked-out line');
  } else optInt('quantity', s.quantity, 1, 9999);
  if (s.replacesBatchId !== null && s.kind !== 'product') fail('replacesBatchId', 'product only');
  if (s.checkedAt !== null && (typeof s.checkedAt !== 'string' || !ISO_INSTANT.test(s.checkedAt))) fail('checkedAt', 'instant or null');
  if (s.leftOut !== 0 && s.leftOut !== 1) fail('leftOut', '0 or 1');
  if (s.leftOut === 1 && s.kind !== 'auto') fail('leftOut', 'worked-out lines only');
}

export interface BatchContext {
  product?: Pick<Product, 'kind'>;
  today?: LocalDate;
}

export function validateBatch(b: Batch, ctx: BatchContext = {}): void {
  int('quantity', b.quantity, 0, Number.MAX_SAFE_INTEGER);
  if (b.deletedAt === null && b.quantity < 1) fail('quantity', 'live batch needs quantity >= 1');
  if (b.expiryDate === null !== (b.expiryPrecision === 'none')) fail('expiryDate', 'null iff precision is none');
  if (b.expiryDate !== null) {
    date('expiryDate', b.expiryDate);
    if (b.expiryPrecision === 'month' && b.expiryDate !== lastDayOfMonth(toYearMonth(b.expiryDate))) {
      fail('expiryDate', 'month precision uses the last day of the month');
    }
  }
  if (b.filledOn !== null) {
    date('filledOn', b.filledOn);
    if (b.expiryPrecision !== 'none') fail('expiryPrecision', 'none for water containers');
    if (ctx.today !== undefined && b.filledOn > ctx.today) fail('filledOn', 'not in the future');
  }
  if (b.snoozedUntil !== null) date('snoozedUntil', b.snoozedUntil);
  if (ctx.product) {
    if ((ctx.product.kind === 'waterContainer') !== (b.filledOn !== null)) {
      fail('filledOn', 'set iff product is waterContainer');
    }
  }
}

export function validateKitReview(r: Pick<KitReview, 'startedOn' | 'completedOn' | 'checkIds' | 'done'>): void {
  date('startedOn', r.startedOn);
  if (r.completedOn !== null) date('completedOn', r.completedOn);
  if (r.checkIds.length === 0) fail('checkIds', 'not empty');
  if (new Set(r.checkIds).size !== r.checkIds.length) fail('checkIds', 'unique');
  for (const id of Object.keys(r.done)) if (!r.checkIds.includes(id)) fail('done', 'ids must be in checkIds');
}

/** Table dispatch used by `data/write.ts`. Tables without field rules here pass through. */
export function validate(table: SyncedTable, record: unknown, ctx: { category?: CategoryContext; location?: LocationContext; product?: ProductContext; batch?: BatchContext } = {}): void {
  switch (table) {
    case 'household':
      return validateHousehold(record as Household);
    case 'pets':
      return validatePet(record as Pet);
    case 'settings':
      return validateSettings(record as Settings);
    case 'categories':
      return validateCategory(record as Category, ctx.category);
    case 'locations':
      return validateLocation(record as Location, ctx.location);
    case 'products':
      return validateProduct(record as Product, ctx.product);
    case 'batches':
      return validateBatch(record as Batch, ctx.batch);
    case 'kitReviews':
      return validateKitReview(record as KitReview);
    case 'labelCorrections':
      return validateLabelCorrection(record as LabelCorrection);
    case 'shoppingItems':
      return validateShoppingItem(record as ShoppingItem);
    case 'stockEvents':
      return;
  }
}
