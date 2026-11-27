// SPDX-License-Identifier: GPL-3.0-only
// The add flow with the label check and several dates (docs/design/label-check.md §3.1, §6.1): `chk`
// in the order for each kind and role, skipped when checked, the pack size pre-selected after
// "single ones", alongside the go-bag's preset location; "Add another date", equal dates summed, the
// six-date limit, Remove, Back and a tap on a finished date; one-shot FEFO choice in planUse.
import { describe, expect, it } from 'vitest';
import {
  addFlowReducer,
  allLines,
  canAddAnotherDate,
  initialAddFlowState,
  MAX_LINES,
  packChips,
  stepOrder,
  summaryChips,
} from '../../../src/domain/addFlow';
import { draftFromCache } from '../../../src/domain/labelCheck';
import { planUse } from '../../../src/domain/stock';
import type { AddEvent, AddFlowState, ScanCacheEntry } from '../../../src/domain/types';
import { makeBatch, sampleProducts } from '../../fixtures/sample-household';

const ctx = { today: '2026-11-24' };
const run = (events: AddEvent[], from: AddFlowState = initialAddFlowState()): AddFlowState =>
  events.reduce((s, e) => addFlowReducer(s, e, ctx), from);
const agua = sampleProducts.find((p) => p.id === 'p_agua15');

const WATER_PACK: ScanCacheEntry = {
  barcode: '5601045399999',
  status: 'found',
  fetchedAt: '2026-11-20T10:00:00.000Z',
  name: 'Água mineral natural',
  brand: null,
  quantityText: '6 x 1,5 l',
  volumeMl: 9000,
  massG: null,
  kcalPer100: null,
  kcalBasis: null,
  categoryHint: 'cat_water',
  lang: 'pt',
};

describe('the chk step in the order (§3.1)', () => {
  it('known: after found, while the product is not checked', () => {
    const s = run([{ type: 'start', kind: 'known', product: agua, role: 'water' }]);
    expect(stepOrder(s)).toEqual(['found', 'chk', 'exp', 'qty', 'saved']);
    const checked = run([{ type: 'start', kind: 'known', product: agua && { ...agua, checkedAt: '2026-11-01T10:00:00.000Z' }, role: 'water' }]);
    expect(stepOrder(checked)).toEqual(['found', 'exp', 'qty', 'saved']);
  });
  it('foundNew: after found, or after cat when there is no hint; never for other roles', () => {
    expect(stepOrder(run([{ type: 'start', kind: 'foundNew', cache: WATER_PACK, role: 'water' }]))).toEqual(['found', 'chk', 'exp', 'qty', 'loc', 'saved']);
    const noHint = run([{ type: 'start', kind: 'foundNew', cache: { ...WATER_PACK, categoryHint: null } }]);
    expect(stepOrder(noHint)).toEqual(['found', 'cat', 'exp', 'qty', 'loc', 'saved']);
    const food = run([{ type: 'next' }, { type: 'pickCategory', categoryId: 'cat_food', role: 'food' }], noHint);
    expect(food.step).toBe('chk');
    expect(stepOrder(food)).toEqual(['found', 'cat', 'chk', 'exp', 'qty', 'loc', 'saved']);
    const other = run([{ type: 'next' }, { type: 'pickCategory', categoryId: 'cat_medicine', role: 'other' }], noHint);
    expect(other.step).toBe('exp');
  });
  it('offline, online and manual: after cat; water containers: never', () => {
    for (const kind of ['offline', 'online'] as const) {
      const s = run([{ type: 'start', kind, barcode: '5601312109990' }, { type: 'next' }, { type: 'setName', name: 'Feijão' }, { type: 'next' }, { type: 'pickCategory', categoryId: 'cat_food', role: 'food' }]);
      expect(s.step).toBe('chk');
      expect(stepOrder(s)).toEqual(['nf', 'name', 'cat', 'chk', 'exp', 'qty', 'loc', 'saved']);
    }
    const manual = run([{ type: 'start', kind: 'manual' }, { type: 'setName', name: 'Arroz' }, { type: 'next' }, { type: 'pickCategory', categoryId: 'cat_food', role: 'food' }]);
    expect(manual.step).toBe('chk');
    expect(stepOrder(run([{ type: 'start', kind: 'water', role: 'water' }]))).toEqual(['name', 'exp', 'qty', 'loc', 'saved']);
  });
  it('a kit gap row of a food line (preset category) asks the check after the name; a bag skips loc', () => {
    const s = run([{ type: 'start', kind: 'manual', role: 'food', locationId: 'loc_go_bag', preset: { name: 'Bolachas', categoryId: 'cat_food', essentialId: 'food' } }]);
    expect(stepOrder(s)).toEqual(['name', 'chk', 'exp', 'qty', 'saved']);
  });
  it('a barcode with a checked correction skips the check; the found sheet reaches it through a jump', () => {
    const correction = {
      id: WATER_PACK.barcode, barcode: WATER_PACK.barcode, createdAt: 'x', updatedAt: 'x', deletedAt: null,
      volumeMl: 1500, massG: null, massKind: null, kcalPer100: null, kcalBasis: null, kcalPerUnit: null,
      sizeSource: 'user' as const, energySource: null, packCount: 6, dismissedFlags: [], checkedAt: '2026-11-26T10:00:00.000Z',
    };
    const s = run([{ type: 'start', kind: 'foundNew', cache: WATER_PACK, role: 'water', correction }]);
    expect(s.label).toMatchObject({ volumeMl: 1500, fromCorrection: true });
    expect(stepOrder(s)).toEqual(['found', 'exp', 'qty', 'loc', 'saved']);
    const checking = run([{ type: 'jump', to: 'chk' }], s);
    expect(checking).toMatchObject({ step: 'chk', returnTo: 'found' });
    expect(run([{ type: 'checkDone', checked: true }], checking).step).toBe('found');
  });
});

describe('answering the check', () => {
  const atChk = () => run([{ type: 'start', kind: 'foundNew', cache: WATER_PACK, role: 'water' }, { type: 'next' }]);
  it('Looks right confirms and advances; Skip advances without confirming', () => {
    expect(atChk().step).toBe('chk');
    const looks = run([{ type: 'checkDone', checked: true }], atChk());
    expect(looks).toMatchObject({ step: 'exp', labelAnswered: true });
    expect(looks.label?.checked).toBe(true);
    const skipped = run([{ type: 'checkDone', checked: false }], atChk());
    expect(skipped.step).toBe('exp');
    expect(skipped.label?.checked).toBe(false);
  });
  it('after "single ones" the quantity step pre-selects the pack size (owner decision 8) and puts it first', () => {
    const fixed = { ...draftFromCache(WATER_PACK), volumeMl: 1500, packCount: 6, checked: true, sizeSource: 'user' as const };
    const s = run([{ type: 'checkDone', checked: true, label: fixed }], atChk());
    expect(s.quantity).toBe(6);
    expect(packChips(s.kind, s.label?.packCount ?? null)).toEqual([6, 12, 24]);
    expect(packChips('foundNew', 8)).toEqual([8, 6, 12, 24]);
    expect(packChips('known', 12)).toEqual([12, 6, 24]);
  });
  it('setLabel keeps the edit on the step; R7 "Move to Food" changes the category and role there', () => {
    const edited = run([{ type: 'setLabel', label: { ...draftFromCache(WATER_PACK), volumeMl: 1500 } }], atChk());
    expect(edited).toMatchObject({ step: 'chk', labelAnswered: true });
    const moved = run([{ type: 'setCategory', categoryId: 'cat_food', role: 'food' }], atChk());
    expect(moved).toMatchObject({ step: 'chk', categoryId: 'cat_food', role: 'food' });
  });
  it('an answered check is not asked again on the way forward from the found sheet', () => {
    const answered = run([{ type: 'checkDone', checked: true }, { type: 'jump', to: 'found' }, { type: 'next' }], atChk());
    expect(answered.step).toBe('exp');
  });
});

describe('several dates in one add (§6.1)', () => {
  const atQty = () =>
    run([
      { type: 'start', kind: 'known', product: agua && { ...agua, checkedAt: 'x' } },
      { type: 'next' },
      { type: 'pickMonth', month: '2028-03' },
      { type: 'setQuantity', quantity: 4 },
    ]);

  it('the single-date path is unchanged: Done advances, no lines', () => {
    const s = run([{ type: 'confirmQuantity' }], atQty());
    expect(s).toMatchObject({ step: 'saved', lines: [], quantity: 4 });
    expect(allLines(s)).toEqual([{ expiry: { type: 'month', month: '2028-03' }, quantity: 4 }]);
  });

  it('"Add another date" keeps the line, asks the next date, then its quantity', () => {
    const s = run([{ type: 'addAnotherDate' }], atQty());
    expect(s).toMatchObject({ step: 'exp', expiry: null, quantity: 1, quantityConfirmed: false });
    expect(s.lines).toEqual([{ expiry: { type: 'month', month: '2028-03' }, quantity: 4 }]);
    const two = run([{ type: 'pickMonth', month: '2028-06' }, { type: 'setQuantity', quantity: 2 }], s);
    expect(two.step).toBe('qty');
    expect(summaryChips(two).map((c) => [c.id, c.index ?? null])).toEqual([
      ['name', null],
      ['line', 0],
      ['expiry', null],
      ['location', null],
    ]);
    const done = run([{ type: 'confirmQuantity' }], two);
    expect(allLines(done)).toEqual([
      { expiry: { type: 'month', month: '2028-03' }, quantity: 4 },
      { expiry: { type: 'month', month: '2028-06' }, quantity: 2 },
    ]);
  });

  it('a date equal to a finished one is summed into one line (rule 2), a day answer wins', () => {
    const s = run(
      [{ type: 'addAnotherDate' }, { type: 'toggleExact' }, { type: 'pickMonth', month: '2028-03' }, { type: 'pickDay', day: 31 }, { type: 'setQuantity', quantity: 3 }, { type: 'confirmQuantity' }],
      atQty(),
    );
    expect(s.lines).toEqual([]);
    expect(s).toMatchObject({ quantity: 7, expiry: { type: 'day', date: '2028-03-31' } });
    expect(allLines(s)).toEqual([{ expiry: { type: 'day', date: '2028-03-31' }, quantity: 7 }]);
  });

  it('at most six dates (rule 1)', () => {
    let s = atQty();
    for (let i = 0; i < MAX_LINES - 1; i += 1) {
      expect(canAddAnotherDate(s)).toBe(true);
      s = run([{ type: 'addAnotherDate' }, { type: 'pickMonth', month: `2029-0${i + 1}` }], s);
    }
    expect(s.lines).toHaveLength(5);
    expect(canAddAnotherDate(s)).toBe(false);
    expect(run([{ type: 'addAnotherDate' }], s)).toBe(s);
  });

  it('Remove drops the current date and returns to the previous quantity; Back does the same from exp', () => {
    const next = run([{ type: 'addAnotherDate' }, { type: 'pickMonth', month: '2028-06' }], atQty());
    const removed = run([{ type: 'removeLine' }], next);
    expect(removed).toMatchObject({ step: 'qty', lines: [], quantity: 4, expiry: { type: 'month', month: '2028-03' } });
    const back = run([{ type: 'addAnotherDate' }, { type: 'back' }], atQty());
    expect(back).toMatchObject({ step: 'qty', lines: [], quantity: 4 });
  });

  it('a tap on a finished date makes it the current one', () => {
    const two = run([{ type: 'addAnotherDate' }, { type: 'pickMonth', month: '2028-06' }, { type: 'setQuantity', quantity: 2 }], atQty());
    const edit = run([{ type: 'editLine', index: 0 }], two);
    expect(edit).toMatchObject({ step: 'qty', quantity: 4, expiry: { type: 'month', month: '2028-03' } });
    expect(edit.lines).toEqual([{ expiry: { type: 'month', month: '2028-06' }, quantity: 2 }]);
    // From the next date's question, the unanswered date is dropped.
    const fromExp = run([{ type: 'addAnotherDate' }, { type: 'editLine', index: 0 }], atQty());
    expect(fromExp).toMatchObject({ step: 'qty', lines: [], quantity: 4 });
  });

  it('self-filled water uses fill dates (rule 5)', () => {
    const s = run([
      { type: 'start', kind: 'water', defaultName: 'Jerrican 10 L' },
      { type: 'next' },
      { type: 'pickFillDate', date: '2026-11-24' },
      { type: 'setQuantity', quantity: 2 },
      { type: 'addAnotherDate' },
      { type: 'pickFillDate', date: '2026-11-17' },
      { type: 'confirmQuantity' },
    ]);
    expect(s.step).toBe('loc');
    expect(allLines(s)).toEqual([
      { expiry: { type: 'filled', date: '2026-11-24' }, quantity: 2 },
      { expiry: { type: 'filled', date: '2026-11-17' }, quantity: 1 },
    ]);
  });
});

describe('planUse with a chosen batch (§6.2)', () => {
  const product = { kind: 'standard' as const };
  const settings = { waterRotationMonths: 6 };
  const batches = [
    makeBatch('b_jun', { productId: 'p', locationId: 'loc_pantry', quantity: 5, expiryDate: '2028-06-30', expiryPrecision: 'month' }),
    makeBatch('b_mar', { productId: 'p', locationId: 'loc_pantry', quantity: 4, expiryDate: '2028-03-31', expiryPrecision: 'month' }),
  ];
  it('the default stays oldest first', () => {
    expect(planUse(batches, product, settings, 6)).toEqual([
      { batchId: 'b_mar', take: 4 },
      { batchId: 'b_jun', take: 2 },
    ]);
  });
  it('a chosen batch gives exactly one line, capped at its quantity, never spilling', () => {
    expect(planUse(batches, product, settings, 1, { batchId: 'b_jun' })).toEqual([{ batchId: 'b_jun', take: 1 }]);
    expect(planUse(batches, product, settings, 9, { batchId: 'b_jun' })).toEqual([{ batchId: 'b_jun', take: 5 }]);
    expect(planUse(batches, product, settings, 0, { batchId: 'b_jun' })).toEqual([]);
    expect(planUse(batches, product, settings, 1, { batchId: 'nope' })).toEqual([]);
  });
});
