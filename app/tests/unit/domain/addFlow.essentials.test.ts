// SPDX-License-Identifier: GPL-3.0-only
// The add flow started from a checklist line (docs/design/add-essentials.md E 4, E 7, E 14): the
// expiry step skipped for a line that does not expire, the location step skipped with a bag, the
// label check never asked for a `linkedProducts` line, the quantity starting at what is needed, the
// unit of the line, "Don't link to the checklist"; and the routes that carry `essential`, `location`
// and `name`, on the phone and as the desktop dialog.
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.
import { afterEach, describe, expect, it } from 'vitest';
import {
  addFlowReducer,
  initialAddFlowState,
  packChips,
  stepOrder,
  summaryChips,
} from '../../../src/domain/addFlow';
import type { AddEvent, AddFlowState, CategoryRole } from '../../../src/domain/types';
import { addStockInputFromFlow } from '../../../src/data/operations/addStock';
import { getPreset } from '../../../src/presets';
import {
  addKindPath,
  addParamFor,
  addSearchFor,
  essentialsLocationOf,
  essentialsPath,
  extrasOf,
  resolveOverlayPath,
  scanPath,
  setOverlayHost,
  splitAddValue,
} from '../../../src/routes';
import { parseAddEntry } from '../../../src/ui/pages/add/AddPage';
import { entryOf } from '../../../src/ui/desktop/dialogs';
import { sampleProducts } from '../../fixtures/sample-household';

const ctx = { today: '2026-11-24' };
const PT = getPreset('pt');
const run = (state: AddFlowState, ...events: AddEvent[]) =>
  events.reduce((s, e) => addFlowReducer(s, e, ctx), state);
const start = (event: Extract<AddEvent, { type: 'start' }>) => run(initialAddFlowState(), event);

function fromLine(id: string, extra: Partial<Extract<AddEvent, { type: 'start' }>> = {}) {
  const item = PT.essentials.find((e) => e.id === id)!;
  const role: CategoryRole = 'other';
  return start({
    type: 'start',
    kind: 'manual',
    preset: {
      name: 'X',
      categoryId: item.categoryId,
      essentialId: id,
      skipExpiry: !item.expires,
      unit: item.unit,
    },
    role,
    ...extra,
  });
}

describe('stepOrder with skipExpiry (E 7.2)', () => {
  it('a torch skips the expiry: name → qty → loc → saved, with "No expiry" answered', () => {
    const s = fromLine('torch');
    expect(stepOrder(s)).toEqual(['name', 'qty', 'loc', 'saved']);
    expect(s.expiry).toEqual({ type: 'none' });
    expect(s.skipExpiry).toBe(true);
  });

  it('usual medication asks it: name → exp → qty → loc → saved', () => {
    const s = fromLine('medication');
    expect(stepOrder(s)).toEqual(['name', 'exp', 'qty', 'loc', 'saved']);
    expect(s.expiry).toBeNull();
  });

  it('with a location (a bag) there is no loc step either', () => {
    const s = fromLine('whistle', { locationId: 'loc_go_bag' });
    expect(stepOrder(s)).toEqual(['name', 'qty', 'saved']);
  });

  it('never asks the label check for a linkedProducts line (no line has a checked role)', () => {
    for (const item of PT.essentials.filter((e) => e.rule.kind === 'linkedProducts')) {
      expect(stepOrder(fromLine(item.id))).not.toContain('chk');
      expect(stepOrder(fromLine(item.id))).not.toContain('cat');
    }
  });

  it('Continue on the name goes straight to the quantity; the No expiry chip still opens the date', () => {
    let s = run(fromLine('radio'), { type: 'next' });
    expect(s.step).toBe('qty');
    expect(summaryChips(s).map((c) => c.id)).toContain('expiry');
    s = run(s, { type: 'jump', to: 'exp' });
    expect(s.step).toBe('exp');
    s = run(s, { type: 'pickMonth', month: '2030-01', quick: true });
    expect(s.step).toBe('qty');
    expect(s.expiry).toEqual({ type: 'month', month: '2030-01' });
    // Back from the quantity returns to the name, not to a step that was never asked.
    expect(run(s, { type: 'back' }).step).toBe('name');
  });
});

describe('quantity and unit (E 7.3)', () => {
  it('starts at the quantity given (what the line needs)', () => {
    expect(fromLine('clothes', { quantity: 2 }).quantity).toBe(2);
    expect(fromLine('clothes').quantity).toBe(1);
  });

  it('a known product from its line starts there too, not at its last quantity', () => {
    const product = sampleProducts.find((p) => p.id === 'p_lanterna')!;
    const s = start({
      type: 'start',
      kind: 'known',
      product,
      lastQuantity: 5,
      quantity: 2,
      skipExpiry: true,
    });
    expect(s.quantity).toBe(2);
    expect(stepOrder(s)).not.toContain('exp');
  });

  it('carries the line unit into the saved product', () => {
    let s = run(
      fromLine('firstAidKit'),
      { type: 'next' },
      { type: 'pickNoExpiry' },
      { type: 'confirmQuantity' },
      { type: 'pickLocation', locationId: 'loc_pantry' },
    );
    expect(s.step).toBe('saved');
    expect(addStockInputFromFlow(s)).toMatchObject({ essentialId: 'firstAidKit', unit: 'kit' });
    s = run(
      fromLine('torch'),
      { type: 'next' },
      { type: 'confirmQuantity' },
      { type: 'pickLocation', locationId: 'loc_pantry' },
    );
    expect(addStockInputFromFlow(s)).toMatchObject({
      essentialId: 'torch',
      unit: 'unit',
      expiry: { type: 'none' },
    });
  });

  it('has no pack chips for a line', () => {
    expect(packChips('manual', null, true)).toEqual([]);
    expect(packChips('manual', null)).toEqual([6, 12, 24]);
  });
});

describe('the line chip (E 7.1)', () => {
  it('"Don\'t link to the checklist" clears the line for this add, nothing else', () => {
    const s = run(fromLine('radio'), { type: 'next' }, { type: 'unlinkEssential' });
    expect(s.essentialId).toBeNull();
    expect(s.step).toBe('qty');
    expect(s.name).toBe('X');
  });

  it('a scanned product carries the line to the save (E 4)', () => {
    const product = sampleProducts.find((p) => p.id === 'p_pilhas')!;
    const s = start({ type: 'start', kind: 'known', product, essentialId: 'radio' });
    expect(s.essentialId).toBe('radio');
    expect(s.skipExpiry).toBe(false);
  });

  it('a name from search presets the field only', () => {
    const s = start({ type: 'start', kind: 'manual', name: '  candles  ' });
    expect(s).toMatchObject({ name: 'candles', essentialId: null, categoryId: null, step: 'name' });
  });
});

describe('routes (E 4)', () => {
  afterEach(() => setOverlayHost(null));

  it('parseAddEntry: essential and location together, a name, an unknown essential', () => {
    expect(parseAddEntry('?kind=item&location=loc_go_bag&essential=radio')).toEqual({
      type: 'kind',
      kind: 'item',
      locationId: 'loc_go_bag',
      essentialId: 'radio',
    });
    expect(parseAddEntry('?kind=item&name=candles')).toEqual({
      type: 'kind',
      kind: 'item',
      name: 'candles',
    });
    expect(parseAddEntry('?kind=item&essential=nope')).toEqual({
      type: 'kind',
      kind: 'item',
      essentialId: 'nope',
    });
    expect(parseAddEntry('?barcode=5601045300150&essential=radio')).toMatchObject({
      type: 'barcode',
      essentialId: 'radio',
    });
  });

  it('name is trimmed and cut at 80 characters', () => {
    const long = `  ${'a'.repeat(100)}  `;
    expect(extrasOf(addKindPath('item', { name: long }).split('?')[1]!).name).toBe('a'.repeat(80));
    expect(addKindPath('item', { name: '   ' })).toBe('/add?kind=item');
  });

  it('essentialsPath, At home and for a bag', () => {
    expect(essentialsPath()).toBe('/essentials');
    expect(essentialsPath({ location: 'loc_go_bag' })).toBe('/essentials?location=loc_go_bag');
    expect(essentialsLocationOf('?location=loc_go_bag')).toBe('loc_go_bag');
    expect(essentialsLocationOf('')).toBeNull();
    expect(scanPath('ios', { essential: 'radio', location: 'loc_go_bag' })).toBe(
      '/tabs/scan?location=loc_go_bag&essential=radio',
    );
  });

  it('the desktop dialog form round-trips', () => {
    setOverlayHost(() => ({ pathname: '/tabs/dashboard', search: '' }));
    const dialog = essentialsPath({ location: 'loc_go_bag' });
    expect(dialog.startsWith('/tabs/dashboard?dialog=')).toBe(true);
    const search = dialog.slice(dialog.indexOf('?'));
    expect(essentialsLocationOf(search)).toBe('loc_go_bag');
    const raw = new URLSearchParams(search).get('dialog')!;
    expect(splitAddValue(raw)).toEqual({ base: 'essentials', extras: { location: 'loc_go_bag' } });
    // The add dialog of a line, and of a name with characters that must not split the value.
    const add = resolveOverlayPath('/add?kind=item&location=loc_go_bag&essential=radio');
    expect(new URLSearchParams(add.slice(add.indexOf('?'))).get('add')).toBe(
      'item|location=loc_go_bag|essential=radio',
    );
    const named = addParamFor('?kind=item&name=a|b=c');
    expect(splitAddValue(named).extras.name).toBe('a|b=c');
    expect(entryOf(named)).toEqual({ type: 'kind', kind: 'item', name: 'a|b=c' });
    expect(addSearchFor(named)).toBe('?kind=item&name=a%7Cb%3Dc');
  });
});
