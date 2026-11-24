// SPDX-License-Identifier: GPL-3.0-only
// The add flow reducer against docs/design/canvas/Add-Flow-Prototype.dc.html (architecture.md
// section 9): each kind's step order, chips and jump-and-return, the back rules, the exact-date
// path, the quick rows on 24 Nov 2026, and a differential run against a port of the prototype's
// own script over random answers.
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  addFlowReducer,
  clampPagerYear,
  fillDateRows,
  initialAddFlowState,
  needsSave,
  packChips,
  pagerStartYear,
  quickRows,
  stepOrder,
  summaryChips,
} from '../../../src/domain/addFlow';
import type { AddEvent, AddFlowState, AddKind, Product, ScanCacheEntry } from '../../../src/domain/types';
import { makeProduct } from '../../fixtures/sample-household';

const ctx = { today: '2026-11-24' } as const;
const run = (events: AddEvent[], from: AddFlowState = initialAddFlowState()) =>
  events.reduce((s, e) => addFlowReducer(s, e, ctx), from);

const agua: Product = makeProduct('p_agua15', {
  name: 'Água mineral 1.5 L',
  categoryId: 'cat_water',
  barcode: '5601045300150',
  unit: 'bottle',
  volumeMl: 1500,
  usualLocationId: 'loc_garage',
});
const cache = (categoryHint: string | null): ScanCacheEntry => ({
  barcode: '3017620422003',
  status: 'found',
  name: 'Nutella',
  brand: null,
  quantityText: null,
  volumeMl: null,
  massG: null,
  kcalPer100: null,
  kcalBasis: null,
  categoryHint,
  lang: null,
  fetchedAt: '2026-11-24T09:00:00.000Z',
}) as unknown as ScanCacheEntry;

const start = (kind: AddKind): AddEvent => ({
  type: 'start',
  kind,
  ...(kind === 'known' ? { product: agua, barcode: agua.barcode as string, lastQuantity: 12 } : {}),
  ...(kind === 'foundNew' ? { cache: cache(null) } : {}),
  ...(kind === 'offline' || kind === 'online' ? { barcode: '5601009920143' } : {}),
  ...(kind === 'water' ? { defaultName: 'Jerrican 10 L' } : {}),
});

/** Steps visited by answering every question with a single tap. */
function walk(kind: AddKind): string[] {
  let s = run([start(kind)]);
  const seen: string[] = [s.step];
  for (let guard = 0; guard < 12 && s.step !== 'saved'; guard += 1) {
    const events: AddEvent[] = {
      found: [{ type: 'next' }],
      nf: [{ type: 'next' }],
      name: [{ type: 'setName', name: 'Velas' }, { type: 'next' }],
      cat: [{ type: 'pickCategory', categoryId: 'cat_food' }],
      exp: [s.kind === 'water' ? { type: 'pickFillDate', date: '2026-11-24' } : { type: 'pickNoExpiry' }],
      qty: [{ type: 'confirmQuantity' }],
      loc: [{ type: 'pickLocation', locationId: 'loc_pantry' }],
    }[s.step as 'found'] as AddEvent[];
    s = run(events, s);
    seen.push(s.step);
  }
  return seen;
}

describe('step order per kind (§9.2)', () => {
  it.each([
    ['known', ['found', 'exp', 'qty', 'saved']],
    ['foundNew', ['found', 'cat', 'exp', 'qty', 'loc', 'saved']],
    ['offline', ['nf', 'name', 'cat', 'exp', 'qty', 'loc', 'saved']],
    ['online', ['nf', 'name', 'cat', 'exp', 'qty', 'loc', 'saved']],
    ['manual', ['name', 'cat', 'exp', 'qty', 'loc', 'saved']],
    ['water', ['name', 'exp', 'qty', 'loc', 'saved']],
  ] as const)('%s', (kind, steps) => {
    expect(walk(kind)).toEqual(steps);
  });

  it('known without a usual place asks the location; foundNew with a category hint skips cat', () => {
    const noPlace = { ...agua, usualLocationId: null };
    const known = run([{ type: 'start', kind: 'known', product: noPlace }]);
    expect(stepOrder(known)).toEqual(['found', 'exp', 'qty', 'loc', 'saved']);
    const hinted = run([{ type: 'start', kind: 'foundNew', cache: cache('cat_food') }]);
    expect(stepOrder(hinted)).toEqual(['found', 'exp', 'qty', 'loc', 'saved']);
    expect(hinted.categoryId).toBe('cat_food');
  });
});

describe('initial state (§9.3)', () => {
  it('known: name, category, usual place and the quantity of the latest add', () => {
    const s = run([start('known')]);
    expect(s).toMatchObject({
      step: 'found',
      productId: 'p_agua15',
      name: 'Água mineral 1.5 L',
      categoryId: 'cat_water',
      locationId: 'loc_garage',
      usualLocationId: 'loc_garage',
      quantity: 12,
      expiry: null,
    });
    expect(run([{ type: 'start', kind: 'known', product: agua }]).quantity).toBe(1);
  });
  it('water: cat_water, 10 L and the default name', () => {
    expect(run([start('water')])).toMatchObject({
      step: 'name',
      categoryId: 'cat_water',
      containerMl: 10000,
      name: 'Jerrican 10 L',
      quantity: 1,
    });
  });
  it('the default water name follows the size until the user types', () => {
    let s = run([start('water'), { type: 'setContainerMl', ml: 20000, defaultName: 'Jerrican 20 L' }]);
    expect(s.name).toBe('Jerrican 20 L');
    s = run([{ type: 'setName', name: 'Velas' }, { type: 'setContainerMl', ml: 5000, defaultName: 'Jerrican 5 L' }], s);
    expect(s).toMatchObject({ name: 'Velas', containerMl: 5000 });
  });
  it('foundNew takes name and quantity 1; manual and not-found start empty', () => {
    expect(run([start('foundNew')])).toMatchObject({ name: 'Nutella', quantity: 1, barcode: '3017620422003' });
    expect(run([start('manual')])).toMatchObject({ name: '', barcode: null, step: 'name' });
    expect(run([start('offline')])).toMatchObject({ name: '', barcode: '5601009920143', step: 'nf' });
  });
});

describe('answers and auto-advance (§9.4)', () => {
  it('Name needs a non-empty trimmed name', () => {
    const s = run([start('manual'), { type: 'setName', name: '   ' }, { type: 'next' }]);
    expect(s.step).toBe('name');
    expect(run([{ type: 'setName', name: ' Velas ' }, { type: 'next' }], s).step).toBe('cat');
  });
  it('a month answers and advances; exact on opens the day step; quick rows never do', () => {
    const base = run([start('manual'), { type: 'setName', name: 'X' }, { type: 'next' }, { type: 'pickCategory', categoryId: 'cat_food' }]);
    expect(base.step).toBe('exp');
    const month = run([{ type: 'pickMonth', month: '2027-11' }], base);
    expect(month).toMatchObject({ step: 'qty', expiry: { type: 'month', month: '2027-11' } });

    const exact = run([{ type: 'toggleExact' }, { type: 'pickMonth', month: '2027-11' }], base);
    expect(exact).toMatchObject({ step: 'day', pendingMonth: '2027-11' });
    const day = run([{ type: 'pickDay', day: 30 }], exact);
    expect(day).toMatchObject({ step: 'qty', expiry: { type: 'day', date: '2027-11-30' }, pendingMonth: null });
    expect(run([{ type: 'pickDay', day: 31 }], exact).step).toBe('day');

    const quick = run([{ type: 'toggleExact' }, { type: 'pickMonth', month: '2027-05', quick: true }], base);
    expect(quick).toMatchObject({ step: 'qty', expiry: { type: 'month', month: '2027-05' } });
  });
  it('quantity stays at 1 or more and only Done advances', () => {
    let s = run([start('manual'), { type: 'setName', name: 'X' }, { type: 'next' }, { type: 'pickCategory', categoryId: 'cat_food' }, { type: 'pickNoExpiry' }]);
    expect(s.step).toBe('qty');
    s = run([{ type: 'setQuantity', quantity: 0 }], s);
    expect(s).toMatchObject({ quantity: 1, step: 'qty' });
    s = run([{ type: 'setQuantity', quantity: 24 }], s);
    expect(s.step).toBe('qty');
    expect(run([{ type: 'confirmQuantity' }], s)).toMatchObject({ step: 'loc', quantityConfirmed: true, quantity: 24 });
  });
  it('a fill date must be in the past or today', () => {
    const s = run([start('water'), { type: 'next' }]);
    expect(run([{ type: 'pickFillDate', date: '2026-11-25' }], s).step).toBe('exp');
    expect(run([{ type: 'pickFillDate', date: '2026-11-17' }], s)).toMatchObject({
      step: 'qty',
      expiry: { type: 'filled', date: '2026-11-17' },
    });
  });
  it('reaching saved asks for the save once; `saved` stores the result', () => {
    const s = run([start('known'), { type: 'next' }, { type: 'pickNoExpiry' }, { type: 'confirmQuantity' }]);
    expect(s.step).toBe('saved');
    expect(needsSave(s)).toBe(true);
    const done = run([{ type: 'saved', result: { productId: 'p' } as never }], s);
    expect(needsSave(done)).toBe(false);
    expect(done.result).not.toBeNull();
    expect(run([{ type: 'answerUsual', answer: 'yes' }], done).usualAnswer).toBe('yes');
  });
});

describe('summary chips and jump-and-return (§9.5)', () => {
  const manualAtQty = () =>
    run([
      start('manual'),
      { type: 'setName', name: 'Velas' },
      { type: 'next' },
      { type: 'pickCategory', categoryId: 'cat_tools_other' },
      { type: 'pickMonth', month: '2027-11' },
    ]);

  it('shows only answered questions, never the current one', () => {
    const s = manualAtQty();
    expect(s.step).toBe('qty');
    expect(summaryChips(s).map((c) => c.id)).toEqual(['name', 'category', 'expiry']);
    const afterQty = run([{ type: 'confirmQuantity' }], s);
    expect(afterQty.step).toBe('loc');
    expect(summaryChips(afterQty).map((c) => c.id)).toEqual(['name', 'category', 'expiry', 'quantity']);
    expect(summaryChips(run([start('manual')]).step === 'name' ? run([start('manual')]) : s)).toEqual([]);
  });
  it('is empty on found, nf, scan and saved', () => {
    expect(summaryChips(run([start('known')]))).toEqual([]);
    expect(summaryChips(run([start('offline')]))).toEqual([]);
    expect(summaryChips(initialAddFlowState())).toEqual([]);
  });
  it('known: the usual place is a chip from the first answered step', () => {
    const s = run([start('known'), { type: 'next' }]);
    expect(s.step).toBe('exp');
    expect(summaryChips(s)).toEqual([
      { id: 'name', jumpTo: 'found' },
      { id: 'location', jumpTo: 'loc' },
    ]);
  });
  it('jumps to one step and returns to where the flow was', () => {
    const s = manualAtQty();
    const jumped = run([{ type: 'jump', to: 'cat' }], s);
    expect(jumped).toMatchObject({ step: 'cat', returnTo: 'qty' });
    const back = run([{ type: 'pickCategory', categoryId: 'cat_food' }], jumped);
    expect(back).toMatchObject({ step: 'qty', returnTo: null, categoryId: 'cat_food' });
  });
  it('a jump from the day step returns to the step the flow was on, and the expiry chip hides on exp', () => {
    const s = run([start('known'), { type: 'next' }, { type: 'toggleExact' }, { type: 'pickMonth', month: '2027-11' }]);
    expect(s.step).toBe('day');
    expect(summaryChips(s).map((c) => c.id)).toEqual(['name', 'location']);
    expect(run([{ type: 'jump', to: 'loc' }], s).returnTo).toBe('exp');
  });
  it('the Location chip on the known path round-trips', () => {
    const s = run([start('known'), { type: 'next' }, { type: 'jump', to: 'loc' }, { type: 'pickLocation', locationId: 'loc_pantry' }]);
    expect(s).toMatchObject({ step: 'exp', locationId: 'loc_pantry', returnTo: null });
  });
  it('the Name chip of a known product reopens the found sheet', () => {
    const s = run([start('known'), { type: 'next' }, { type: 'jump', to: 'found' }, { type: 'next' }]);
    expect(s.step).toBe('exp');
  });
  it('the Category chip of a hinted foundNew product reopens cat and returns', () => {
    const s = run([{ type: 'start', kind: 'foundNew', cache: cache('cat_food') }, { type: 'next' }]);
    expect(s.step).toBe('exp');
    const chips = summaryChips(s);
    expect(chips.map((c) => c.id)).toEqual(['name', 'category']);
    const edited = run([{ type: 'jump', to: 'cat' }, { type: 'pickCategory', categoryId: 'cat_medicine' }], s);
    expect(edited).toMatchObject({ step: 'exp', categoryId: 'cat_medicine' });
  });
  it('water has no category chip', () => {
    const s = run([start('water'), { type: 'next' }, { type: 'pickFillDate', date: '2026-11-24' }]);
    expect(summaryChips(s).map((c) => c.id)).toEqual(['name', 'expiry']);
  });
});

describe('back rules (§9.4)', () => {
  it('goes to the previous step, or to Scan from the first one', () => {
    const s = run([start('manual'), { type: 'setName', name: 'X' }, { type: 'next' }]);
    expect(run([{ type: 'back' }], s).step).toBe('name');
    expect(run([{ type: 'back' }], run([start('manual')])).step).toBe('scan');
    expect(run([{ type: 'back' }], run([start('known')]))).toEqual(initialAddFlowState());
    expect(run([{ type: 'back' }, { type: 'back' }], run([start('offline'), { type: 'next' }])).step).toBe('scan');
  });
  it('from day goes to exp; with a returnTo it goes there first', () => {
    const atDay = run([start('known'), { type: 'next' }, { type: 'toggleExact' }, { type: 'pickMonth', month: '2027-11' }]);
    expect(run([{ type: 'back' }], atDay).step).toBe('exp');
    const viaChip = run([{ type: 'jump', to: 'loc' }, { type: 'back' }], atDay);
    expect(viaChip).toMatchObject({ step: 'exp', returnTo: null });
  });
  it('is ignored on saved, where the write is done', () => {
    const saved = run([{ type: 'saved', result: {} as never }], run([start('known'), { type: 'next' }, { type: 'pickNoExpiry' }, { type: 'confirmQuantity' }]));
    expect(run([{ type: 'back' }], saved)).toBe(saved);
  });
  it('restart clears everything', () => {
    expect(run([start('known'), { type: 'restart' }])).toEqual(initialAddFlowState());
  });
});

describe('helpers (§9.4 details)', () => {
  it('quick rows on 24 Nov 2026 are May 2027, Nov 2027, Nov 2028', () => {
    expect(quickRows('2026-11-24').map((q) => q.month)).toEqual(['2027-05', '2027-11', '2028-11']);
  });
  it('the year pager starts next year and stops at this year', () => {
    expect(pagerStartYear('2026-11-24')).toBe(2027);
    expect(clampPagerYear(2025, '2026-11-24')).toBe(2026);
    expect(clampPagerYear(2031, '2026-11-24')).toBe(2031);
  });
  it('fill-date rows carry their refill-by dates (§8.8)', () => {
    expect(fillDateRows('2026-11-24', 6)).toEqual([
      { id: 'today', date: '2026-11-24', refillBy: '2027-05-24' },
      { id: 'yesterday', date: '2026-11-23', refillBy: '2027-05-23' },
      { id: 'weekAgo', date: '2026-11-17', refillBy: '2027-05-17' },
    ]);
  });
  it('pack chips: 6 / 12 / 24, and 1 / 2 / 4 for water', () => {
    expect(packChips('known')).toEqual([6, 12, 24]);
    expect(packChips('water')).toEqual([1, 2, 4]);
  });
});

/* ------------------------------------------------------------------------------------------------
   A port of the prototype's script (renderVals): order(), advance(), back(), jump() and the chip
   rules, driven by the same random answers as the reducer.
------------------------------------------------------------------------------------------------- */
interface Proto {
  step: string;
  kind: string;
  name: string;
  cat: boolean;
  exp: boolean;
  qd: boolean;
  loc: boolean;
  ret: string;
  exact: boolean;
}
const protoOrder = (kind: string): string[] =>
  kind === 'known'
    ? ['found', 'exp', 'qty', 'saved']
    : kind === 'offline' || kind === 'online'
      ? ['nf', 'name', 'cat', 'exp', 'qty', 'loc', 'saved']
      : kind === 'water'
        ? ['name', 'exp', 'qty', 'loc', 'saved']
        : ['name', 'cat', 'exp', 'qty', 'loc', 'saved'];
function protoStart(kind: string): Proto {
  const base: Proto = { step: '', kind, name: '', cat: false, exp: false, qd: false, loc: false, ret: '', exact: false };
  if (kind === 'known') Object.assign(base, { name: 'Água', cat: true, loc: true });
  if (kind === 'water') Object.assign(base, { name: 'Jerrican 10 L', cat: true });
  base.step = protoOrder(kind)[0] as string;
  return base;
}
function protoApply(s: Proto, e: string): Proto {
  const order = protoOrder(s.kind);
  const cur = s.step === 'day' ? 'exp' : s.step;
  const advance = (patch: Partial<Proto>): Proto => ({
    ...s,
    ...patch,
    step: s.ret || (order[Math.min(order.indexOf(cur) + 1, order.length - 1)] as string),
    ret: '',
  });
  switch (e) {
    case 'next':
      return ['found', 'nf', 'name'].includes(s.step) ? advance({}) : s;
    case 'cat':
      return s.step === 'cat' ? advance({ cat: true }) : s;
    case 'month':
      return s.step === 'exp' ? (s.exact ? { ...s, step: 'day' } : advance({ exp: true })) : s;
    case 'quick':
      return s.step === 'exp' ? advance({ exp: true }) : s;
    case 'none':
    case 'fill':
      return s.step === 'exp' ? advance({ exp: true }) : s;
    case 'exact':
      return s.step === 'exp' ? { ...s, exact: !s.exact } : s;
    case 'day':
      return s.step === 'day' ? advance({ exp: true }) : s;
    case 'qty':
      return s.step === 'qty' ? advance({ qd: true }) : s;
    case 'loc':
      return s.step === 'loc' ? advance({ loc: true }) : s;
    case 'back': {
      if (s.ret) return { ...s, step: s.ret, ret: '' };
      if (s.step === 'day') return { ...s, step: 'exp' };
      const i = order.indexOf(s.step);
      return i <= 0 ? { ...s, step: 'scan', kind: '', ret: '' } : { ...s, step: order[i - 1] as string };
    }
    default:
      return s;
  }
}
function protoChips(s: Proto): { id: string; to: string }[] {
  if (!['name', 'cat', 'exp', 'day', 'qty', 'loc'].includes(s.step)) return [];
  const cur = s.step === 'day' ? 'exp' : s.step;
  const out: { id: string; to: string }[] = [];
  if (s.name && s.step !== 'name') out.push({ id: 'name', to: s.kind === 'known' ? 'found' : 'name' });
  if (s.cat && s.kind !== 'known' && s.kind !== 'water' && s.step !== 'cat') out.push({ id: 'category', to: 'cat' });
  if (s.exp && cur !== 'exp') out.push({ id: 'expiry', to: 'exp' });
  if (s.qd && s.step !== 'qty') out.push({ id: 'quantity', to: 'qty' });
  if (s.loc && s.step !== 'loc') out.push({ id: 'location', to: 'loc' });
  return out;
}

const ANSWERS = ['next', 'cat', 'month', 'quick', 'none', 'fill', 'exact', 'day', 'qty', 'loc', 'back', 'chip0', 'chip1', 'chip2', 'chip3', 'chip4'];

function toEvent(answer: string, s: AddFlowState): AddEvent | null {
  switch (answer) {
    case 'next':
      return { type: 'next' };
    case 'cat':
      return { type: 'pickCategory', categoryId: 'cat_food' };
    case 'month':
      return { type: 'pickMonth', month: '2027-11' };
    case 'quick':
      return { type: 'pickMonth', month: '2027-05', quick: true };
    case 'none':
      return { type: 'pickNoExpiry' };
    case 'fill':
      return { type: 'pickFillDate', date: '2026-11-24' };
    case 'exact':
      return { type: 'toggleExact' };
    case 'day':
      return { type: 'pickDay', day: 15 };
    case 'qty':
      return { type: 'confirmQuantity' };
    case 'loc':
      return { type: 'pickLocation', locationId: 'loc_pantry' };
    case 'back':
      return { type: 'back' };
    default: {
      const chip = summaryChips(s)[Number(answer.slice(4))];
      return chip ? { type: 'jump', to: chip.jumpTo } : null;
    }
  }
}

describe('differential run against the prototype script', () => {
  it('step, returnTo and chips agree for random click-throughs', () => {
    const kinds = ['known', 'offline', 'online', 'manual', 'water'] as const;
    fc.assert(
      fc.property(fc.constantFrom(...kinds), fc.array(fc.constantFrom(...ANSWERS), { maxLength: 40 }), (kind, answers) => {
        let proto = protoStart(kind);
        let state = run([start(kind)]);
        if (kind === 'offline' || kind === 'online' || kind === 'manual') {
          // The prototype pre-fills names; the reducer needs a typed one for Continue.
          state = run([{ type: 'setName', name: 'Velas' }], state);
          proto = { ...proto, name: 'Velas' };
        }
        for (const answer of answers) {
          if (state.step === 'scan') break;
          if (proto.step === 'saved') break;
          const event = toEvent(answer, state);
          if (!event) continue;
          // `chipN` jumps only exist on the prototype's chip row for the same step.
          if (answer.startsWith('chip')) {
            const chip = protoChips(proto)[Number(answer.slice(4))];
            expect(chip?.to).toBe(summaryChips(state)[Number(answer.slice(4))]?.jumpTo);
            proto = { ...proto, ret: proto.step === 'day' ? 'exp' : proto.step, step: (chip as { to: string }).to };
          } else {
            proto = protoApply(proto, answer);
          }
          state = run([event], state);
          // Water's first name step has the default name, so its chips match from the start.
          expect({ step: state.step, ret: state.returnTo ?? '' }).toEqual({ step: proto.step, ret: proto.ret });
          expect(summaryChips(state).map((c) => ({ id: c.id, to: c.jumpTo }))).toEqual(protoChips(proto));
          if (proto.step === 'scan') break;
        }
      }),
      { numRuns: 300 },
    );
  });
});
