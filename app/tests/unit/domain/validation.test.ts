// SPDX-License-Identifier: GPL-3.0-only
import { describe, expect, it } from 'vitest';
import {
  ValidationError,
  validate,
  validateBatch,
  validateCategory,
  validateHousehold,
  validateKitReview,
  validateLocation,
  validatePet,
  validateProduct,
  validateSettings,
} from '../../../src/domain/validation';
import type { Batch, Category, Household, KitReview, Location, Pet, Product, Settings } from '../../../src/domain/types';
import {
  makeBatch,
  makeProduct,
  sampleBatches,
  sampleCategories,
  sampleHousehold,
  sampleLocations,
  samplePets,
  sampleProducts,
  sampleSettings,
} from '../../fixtures/sample-household';

function rule(fn: () => void): string {
  try {
    fn();
  } catch (e) {
    expect(e).toBeInstanceOf(ValidationError);
    const err = e as ValidationError;
    return `${err.field}: ${err.rule}`;
  }
  return 'ok';
}

describe('ValidationError', () => {
  it('carries field and rule', () => {
    const e = new ValidationError('adults', 'integer');
    expect(e).toMatchObject({ field: 'adults', rule: 'integer', name: 'ValidationError' });
    expect(e.message).toBe('Invalid adults: integer');
  });
});

describe('§4.1 household', () => {
  const h = (adults: number, children: number): Household => ({ ...sampleHousehold, adults, children });
  it('accepts the sample and the limits', () => {
    expect(rule(() => validateHousehold(sampleHousehold))).toBe('ok');
    expect(rule(() => validateHousehold(h(20, 20)))).toBe('ok');
    expect(rule(() => validateHousehold(h(0, 1)))).toBe('ok');
  });
  it('rejects none, too many, negative and fractional', () => {
    expect(rule(() => validateHousehold(h(0, 0)))).toBe('adults: adults + children >= 1');
    expect(rule(() => validateHousehold(h(21, 0)))).toBe('adults: range 0-20');
    expect(rule(() => validateHousehold(h(1, -1)))).toBe('children: range 0-20');
    expect(rule(() => validateHousehold(h(1.5, 0)))).toBe('adults: integer');
  });
});

describe('§4.2 pet', () => {
  const pet = (over: Partial<Pet>): Pet => ({ ...(samplePets[0] as Pet), ...over });
  it('accepts defaults, a name and the limits', () => {
    expect(rule(() => validatePet(pet({})))).toBe('ok');
    expect(rule(() => validatePet(pet({ name: 'Rex', waterMlPerDay: 20000, foodGPerDay: 10000 })))).toBe('ok');
  });
  it('rejects bad name and out-of-range amounts', () => {
    expect(rule(() => validatePet(pet({ name: 'x'.repeat(41) })))).toBe('name: length 1-40');
    expect(rule(() => validatePet(pet({ name: '' })))).toBe('name: empty string must be null');
    expect(rule(() => validatePet(pet({ name: ' Rex ' })))).toBe('name: trimmed');
    expect(rule(() => validatePet(pet({ waterMlPerDay: 20001 })))).toBe('waterMlPerDay: range 0-20000');
    expect(rule(() => validatePet(pet({ foodGPerDay: -1 })))).toBe('foodGPerDay: range 0-10000');
  });
});

describe('§4.3 settings', () => {
  const s = (over: Partial<Settings>): Settings => ({ ...sampleSettings, ...over });
  const th = (a: number, b: number, c: number): Settings['alertThresholds'] => [
    { days: a, enabled: true },
    { days: b, enabled: false },
    { days: c, enabled: true },
  ];
  it('accepts the defaults', () => {
    expect(rule(() => validateSettings(sampleSettings))).toBe('ok');
  });
  it.each([
    [{ targetDays: 0 }, 'targetDays: range 1-365'],
    [{ targetDays: 366 }, 'targetDays: range 1-365'],
    [{ waterMlPerPersonPerDay: 3250 }, 'waterMlPerPersonPerDay: multiple of 500'],
    [{ waterMlPerPersonPerDay: 250 }, 'waterMlPerPersonPerDay: range 500-20000'],
    [{ kcalPerAdultPerDay: 6001 }, 'kcalPerAdultPerDay: range 500-6000'],
    [{ kcalPerChildPerDay: 299 }, 'kcalPerChildPerDay: range 300-6000'],
    [{ alertThresholds: th(30, 30, 7) }, 'alertThresholds: strictly descending'],
    [{ alertThresholds: th(90, 30, 0) }, 'alertThresholds[2].days: range 1-365'],
    [{ alertThresholds: [{ days: 5, enabled: true }] as unknown as Settings['alertThresholds'] }, 'alertThresholds: exactly three'],
    [{ notificationTime: '9:00' }, 'notificationTime: HH:mm'],
    [{ notificationTime: '24:00' }, 'notificationTime: HH:mm'],
    [{ notificationTime: '09:07' }, 'notificationTime: five-minute steps'],
    [{ kitReviewIntervalMonths: 25 }, 'kitReviewIntervalMonths: range 1-24'],
    [{ waterRotationMonths: 0 }, 'waterRotationMonths: range 1-24'],
    [{ countryPresetId: '' }, 'countryPresetId: required'],
  ] as Array<[Partial<Settings>, string]>)('rejects %j', (over, expected) => {
    expect(rule(() => validateSettings(s(over)))).toBe(expected);
  });
  it('accepts custom thresholds and 23:55', () => {
    expect(rule(() => validateSettings(s({ alertThresholds: th(120, 45, 3), notificationTime: '23:55' })))).toBe('ok');
  });
});

describe('§4.4 categories and §4.5 locations', () => {
  const water = sampleCategories[0] as Category;
  const custom = (over: Partial<Category> = {}): Category => ({ ...water, id: 'c1', builtIn: false, nameKey: null, name: 'Camping', role: 'other', illustrationId: 'toolbox', ...over });
  it('accepts built-ins and custom categories', () => {
    for (const c of sampleCategories) expect(rule(() => validateCategory(c))).toBe('ok');
    expect(rule(() => validateCategory(custom()))).toBe('ok');
  });
  it('requires exactly one of nameKey and name', () => {
    expect(rule(() => validateCategory({ ...water, name: 'Water' }))).toBe('name: exactly one of nameKey and name');
    expect(rule(() => validateCategory({ ...water, nameKey: null }))).toBe('name: exactly one of nameKey and name');
  });
  it('custom categories need a name, role other and the toolbox', () => {
    expect(rule(() => validateCategory(custom({ name: null, nameKey: 'x' })))).toBe('name: required for custom categories');
    expect(rule(() => validateCategory(custom({ role: 'food' })))).toBe('role: custom categories have role other');
    expect(rule(() => validateCategory(custom({ illustrationId: 'cans' })))).toBe('illustrationId: custom categories use toolbox');
    expect(rule(() => validateCategory(custom({ name: 'x'.repeat(41) })))).toBe('name: length 1-40');
  });
  it('names are unique among live categories, ignoring case', () => {
    const others = [{ id: 'c2', name: 'camping', deletedAt: null }];
    expect(rule(() => validateCategory(custom(), { others }))).toBe('name: unique');
    expect(rule(() => validateCategory(custom(), { others: [{ id: 'c2', name: 'camping', deletedAt: 'x' }] }))).toBe('ok');
    expect(rule(() => validateCategory(custom(), { others: [{ id: 'c1', name: 'Camping', deletedAt: null }] }))).toBe('ok');
    expect(rule(() => validateCategory(water, { others: [{ id: 'c2', name: null, deletedAt: null }] }))).toBe('ok');
  });
  it('locations: one name source, 1–40 chars, unique ignoring case', () => {
    const l = sampleLocations[0] as Location;
    expect(rule(() => validateLocation(l))).toBe('ok');
    expect(rule(() => validateLocation({ ...l, name: 'Attic' }))).toBe('name: exactly one of nameKey and name');
    expect(rule(() => validateLocation({ ...l, nameKey: null, name: '' }))).toBe('name: length 1-40');
    expect(rule(() => validateLocation({ ...l, nameKey: null, name: 'Attic' }, { others: [{ id: 'z', name: 'ATTIC', deletedAt: null }] }))).toBe('name: unique');
    expect(rule(() => validateLocation({ ...l, nameKey: null, name: 'Attic' }, { others: [{ id: 'z', name: 'ATTIC', deletedAt: 'x' }] }))).toBe('ok');
  });
});

describe('§4.6 product', () => {
  const p = (over: Partial<Product> = {}): Product => makeProduct('px', { name: 'Thing', categoryId: 'cat_tools_other', ...over });
  it('accepts every sample product with its category', () => {
    for (const prod of sampleProducts) {
      const category = sampleCategories.find((c) => c.id === prod.categoryId)!;
      expect(rule(() => validateProduct(prod, { category }))).toBe('ok');
    }
  });
  it.each([
    [{ name: '' }, 'name: length 1-120'],
    [{ name: 'x'.repeat(121) }, 'name: length 1-120'],
    [{ name: ' padded ' }, 'name: trimmed'],
    [{ brand: 'x'.repeat(81) }, 'brand: length 1-80'],
    [{ barcode: '1234567' }, 'barcode: 8-14 digits'],
    [{ unit: 'custom' }, 'unitLabel: set iff unit is custom'],
    [{ unitLabel: 'torch' }, 'unitLabel: set iff unit is custom'],
    [{ unit: 'custom', unitLabel: 'x'.repeat(21) }, 'unitLabel: length 1-20'],
    [{ volumeMl: 0 }, 'volumeMl: range 1-1000000'],
    [{ massG: 1_000_001 }, 'massG: range 1-1000000'],
    [{ kcalPerUnit: -1 }, 'kcalPerUnit: range 0-100000'],
    [{ kcalPer100: 901, kcalBasis: 'g' }, 'kcalPer100: range 0-900'],
    [{ kcalPer100: 100 }, 'kcalBasis: null iff kcalPer100 is null'],
    [{ kcalBasis: 'ml' }, 'kcalBasis: null iff kcalPer100 is null'],
    [{ notes: 'x'.repeat(2001) }, 'notes: length 1-2000'],
  ] as Array<[Partial<Product>, string]>)('rejects %j', (over, expected) => {
    expect(rule(() => validateProduct(p(over)))).toBe(expected);
  });
  it('accepts a custom unit label, a barcode and limits', () => {
    expect(rule(() => validateProduct(p({ unit: 'custom', unitLabel: 'torch', barcode: '12345678', kcalPer100: 900, kcalBasis: 'g' })))).toBe('ok');
  });
  it('waterContainer rules', () => {
    const wc = (over: Partial<Product> = {}) => p({ kind: 'waterContainer', categoryId: 'cat_water', volumeMl: 10000, unit: 'container', ...over });
    expect(rule(() => validateProduct(wc()))).toBe('ok');
    expect(rule(() => validateProduct(wc({ categoryId: 'cat_food' })))).toBe('categoryId: waterContainer needs cat_water');
    expect(rule(() => validateProduct(wc({ volumeMl: null })))).toBe('volumeMl: required for waterContainer');
    expect(rule(() => validateProduct(wc({ barcode: '12345678' })))).toBe('barcode: waterContainer has no barcode');
    expect(rule(() => validateProduct(wc({ unit: 'bottle' })))).toBe('unit: waterContainer uses container');
  });
  it('one live product per barcode', () => {
    const others = [{ id: 'other', barcode: '12345678', deletedAt: null }];
    expect(rule(() => validateProduct(p({ barcode: '12345678' }), { others }))).toBe('barcode: unique among live products');
    expect(rule(() => validateProduct(p({ barcode: '12345678' }), { others: [{ ...others[0]!, deletedAt: 'x' }] }))).toBe('ok');
    expect(rule(() => validateProduct(p({ barcode: '12345678' }), { others: [{ ...others[0]!, id: 'px' }] }))).toBe('ok');
    expect(rule(() => validateProduct(p({ barcode: '12345678' }), { others: [{ ...others[0]!, barcode: '87654321' }] }))).toBe('ok');
  });
  it('needsDetails must equal missingDetails(product, category)', () => {
    const food = sampleCategories[1] as Category;
    expect(rule(() => validateProduct(p({ categoryId: 'cat_food', needsDetails: 0 }), { category: food }))).toBe('needsDetails: matches missingDetails');
    expect(rule(() => validateProduct(p({ categoryId: 'cat_food', needsDetails: 1 }), { category: food }))).toBe('ok');
  });
});

describe('§4.7 batch', () => {
  const b = (over: Partial<Batch> = {}): Batch => makeBatch('bx', { productId: 'p', locationId: 'l', quantity: 1, ...over });
  it('accepts every sample batch', () => {
    for (const batch of sampleBatches) expect(rule(() => validateBatch(batch))).toBe('ok');
  });
  it('quantity: integer ≥ 0, live ≥ 1, tombstone may be 0', () => {
    expect(rule(() => validateBatch(b({ quantity: 0 })))).toBe('quantity: live batch needs quantity >= 1');
    expect(rule(() => validateBatch(b({ quantity: 0, deletedAt: 'x' })))).toBe('ok');
    expect(rule(() => validateBatch(b({ quantity: -1 })))).toBe('quantity: range 0-9007199254740991');
    expect(rule(() => validateBatch(b({ quantity: 1.5 })))).toBe('quantity: integer');
  });
  it('expiryDate is null iff precision none', () => {
    expect(rule(() => validateBatch(b({ expiryDate: '2027-01-31', expiryPrecision: 'none' })))).toBe('expiryDate: null iff precision is none');
    expect(rule(() => validateBatch(b({ expiryDate: null, expiryPrecision: 'day' })))).toBe('expiryDate: null iff precision is none');
    expect(rule(() => validateBatch(b({ expiryDate: '2027-02-30', expiryPrecision: 'day' })))).toBe('expiryDate: LocalDate');
  });
  it('month precision uses the last day of the month', () => {
    expect(rule(() => validateBatch(b({ expiryDate: '2027-02-28', expiryPrecision: 'month' })))).toBe('ok');
    expect(rule(() => validateBatch(b({ expiryDate: '2028-02-28', expiryPrecision: 'month' })))).toBe('expiryDate: month precision uses the last day of the month');
    expect(rule(() => validateBatch(b({ expiryDate: '2028-02-28', expiryPrecision: 'day' })))).toBe('ok');
  });
  it('filledOn needs precision none, a real date and not the future', () => {
    expect(rule(() => validateBatch(b({ filledOn: '2026-06-12' })))).toBe('ok');
    expect(rule(() => validateBatch(b({ filledOn: '2026-06-12', expiryDate: '2027-01-31', expiryPrecision: 'day' })))).toBe('expiryPrecision: none for water containers');
    expect(rule(() => validateBatch(b({ filledOn: 'bad' })))).toBe('filledOn: LocalDate');
    expect(rule(() => validateBatch(b({ filledOn: '2026-11-25' }), { today: '2026-11-24' }))).toBe('filledOn: not in the future');
    expect(rule(() => validateBatch(b({ filledOn: '2026-11-24' }), { today: '2026-11-24' }))).toBe('ok');
  });
  it('snoozedUntil must be a date', () => {
    expect(rule(() => validateBatch(b({ snoozedUntil: '2026-12-01' })))).toBe('ok');
    expect(rule(() => validateBatch(b({ snoozedUntil: 'soon' })))).toBe('snoozedUntil: LocalDate');
  });
  it('filledOn is set iff the product is a waterContainer', () => {
    expect(rule(() => validateBatch(b({ filledOn: '2026-06-12' }), { product: { kind: 'waterContainer' } }))).toBe('ok');
    expect(rule(() => validateBatch(b(), { product: { kind: 'waterContainer' } }))).toBe('filledOn: set iff product is waterContainer');
    expect(rule(() => validateBatch(b({ filledOn: '2026-06-12' }), { product: { kind: 'standard' } }))).toBe('filledOn: set iff product is waterContainer');
    expect(rule(() => validateBatch(b(), { product: { kind: 'standard' } }))).toBe('ok');
  });
});

describe('kit review rows and the table dispatch', () => {
  const r = (over: Partial<KitReview> = {}): KitReview => ({
    id: 'r', createdAt: 'x', updatedAt: 'x', deletedAt: null,
    startedOn: '2026-09-14', completedOn: null, checkIds: ['dates', 'essentials'], done: {}, note: null, ...over,
  });
  it('validates dates, checkIds and done keys', () => {
    expect(rule(() => validateKitReview(r()))).toBe('ok');
    expect(rule(() => validateKitReview(r({ completedOn: '2026-09-31' })))).toBe('completedOn: LocalDate');
    expect(rule(() => validateKitReview(r({ completedOn: '2026-10-01' })))).toBe('ok');
    expect(rule(() => validateKitReview(r({ startedOn: 'x' })))).toBe('startedOn: LocalDate');
    expect(rule(() => validateKitReview(r({ checkIds: [] })))).toBe('checkIds: not empty');
    expect(rule(() => validateKitReview(r({ checkIds: ['dates', 'dates'] })))).toBe('checkIds: unique');
    expect(rule(() => validateKitReview(r({ done: { ghost: 'x' } })))).toBe('done: ids must be in checkIds');
  });
  it('validate(table, record) dispatches to each rule set', () => {
    expect(rule(() => validate('household', sampleHousehold))).toBe('ok');
    expect(rule(() => validate('household', { ...sampleHousehold, adults: 0, children: 0 }))).toContain('adults');
    expect(rule(() => validate('pets', samplePets[0]))).toBe('ok');
    expect(rule(() => validate('settings', sampleSettings))).toBe('ok');
    expect(rule(() => validate('categories', sampleCategories[0], { category: { others: [] } }))).toBe('ok');
    expect(rule(() => validate('locations', sampleLocations[0], { location: { others: [] } }))).toBe('ok');
    expect(rule(() => validate('products', sampleProducts[0]))).toBe('ok');
    expect(rule(() => validate('batches', sampleBatches[0], { batch: { today: '2026-11-24' } }))).toBe('ok');
    expect(rule(() => validate('batches', { ...sampleBatches[0], quantity: 0 }))).toContain('quantity');
    expect(rule(() => validate('kitReviews', r()))).toBe('ok');
    expect(rule(() => validate('stockEvents', {}))).toBe('ok');
  });
});
