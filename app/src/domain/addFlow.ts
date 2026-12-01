// SPDX-License-Identifier: GPL-3.0-only
// MyPrepstock: the add flow state machine (docs/architecture.md section 9). Pure: the UI renders
// `state.step` and dispatches events; the save happens outside, on the transition into `saved`.
// Source of truth for the logic: docs/design/canvas/Add-Flow-Prototype.dc.html.
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.

import { addDays, addMonths, daysInMonth, formatLocalDate, lastDayOfMonth, parseYearMonth, toYearMonth } from './dates';
import { contextOf, draftFromCache, draftFromProduct, emptyDraft, isCheckRole } from './labelCheck';
import { refillBy } from './water';
import type { AddEvent, AddFlowState, AddKind, AddLine, AddStep, ExpiryAnswer, Id, LocalDate, YearMonth } from './types';

export interface AddFlowCtx {
  /** The device's local date; nothing else is needed (section 9). */
  today: LocalDate;
}

export const DEFAULT_CONTAINER_ML = 10000;
export const WATER_CATEGORY_ID = 'cat_water';

export function initialAddFlowState(): AddFlowState {
  return {
    step: 'scan',
    kind: null,
    returnTo: null,
    barcode: null,
    productId: null,
    name: '',
    categoryId: null,
    categoryHint: null,
    nameTouched: false,
    containerMl: DEFAULT_CONTAINER_ML,
    expiry: null,
    exact: false,
    pendingMonth: null,
    quantity: 1,
    quantityConfirmed: false,
    locationId: null,
    usualLocationId: null,
    usualAnswer: null,
    result: null,
    presetLocationId: null,
    essentialId: null,
    skipExpiry: false,
    presetUnit: null,
    role: null,
    productChecked: false,
    label: null,
    labelAnswered: false,
    lines: [],
  };
}

/** §6.1 rule 1: at most this many dates in one add. */
export const MAX_LINES = 6;

type OrderState = Pick<AddFlowState, 'kind' | 'usualLocationId' | 'categoryHint'> &
  Partial<Pick<AddFlowState, 'presetLocationId' | 'role' | 'productChecked' | 'skipExpiry'>>;

/**
 * label-check.md §3.1: `chk` is asked for the roles that feed readiness, once per product: always for
 * a new product, for a `known` one only while it is not checked. A new product whose barcode has a
 * checked correction (§3.7) skips it too: the found sheet shows the user's values and "Check
 * details". Self-filled water asks its size on `name` and never has it.
 */
export function asksCheck(state: OrderState): boolean {
  if (!isCheckRole(state.role) || state.kind === 'water' || state.kind === null) return false;
  return state.productChecked !== true;
}

/** `order(kind)` of section 9.2. `day` is a sub-step of `exp` and is not in the order. */
export function stepOrder(state: OrderState): AddStep[] {
  let order = baseOrder(state);
  // label-check.md §3.1: the check sits right before the expiry question.
  if (asksCheck(state)) {
    const i = order.indexOf('exp');
    order = [...order.slice(0, i), 'chk', ...order.slice(i)];
  }
  // add-essentials.md E 7.2 rule 3: a line that does not expire skips the expiry question (its
  // answer is "No expiry", shown as a chip that still opens the step).
  if (state.skipExpiry) order = order.filter((s) => s !== 'exp');
  // Go-bag G 8.5 rule 2: a location chosen before the flow started is not asked again.
  return state.presetLocationId ? order.filter((s) => s !== 'loc') : order;
}

function baseOrder(state: Pick<AddFlowState, 'kind' | 'usualLocationId' | 'categoryHint'>): AddStep[] {
  switch (state.kind) {
    case 'known':
      return state.usualLocationId === null
        ? ['found', 'exp', 'qty', 'loc', 'saved']
        : ['found', 'exp', 'qty', 'saved'];
    case 'foundNew':
      return state.categoryHint === null
        ? ['found', 'cat', 'exp', 'qty', 'loc', 'saved']
        : ['found', 'exp', 'qty', 'loc', 'saved'];
    case 'offline':
    case 'online':
      return ['nf', 'name', 'cat', 'exp', 'qty', 'loc', 'saved'];
    case 'manual':
      // A kit gap row gives the category with the name.
      return state.categoryHint === null ? ['name', 'cat', 'exp', 'qty', 'loc', 'saved'] : ['name', 'exp', 'qty', 'loc', 'saved'];
    case 'water':
      return ['name', 'exp', 'qty', 'loc', 'saved'];
    default:
      return ['scan'];
  }
}

/** `cur` of section 9.4: `day` belongs to `exp`. */
const curOf = (step: AddStep): AddStep => (step === 'day' ? 'exp' : step);

function advance(state: AddFlowState, patch: Partial<AddFlowState> = {}): AddFlowState {
  // A new category can add or drop the check (§3.1: "re-evaluates the order").
  const order = stepOrder({ ...state, ...patch });
  const i = order.indexOf(curOf(state.step));
  let next = state.returnTo ?? order[Math.min(i + 1, order.length - 1)] ?? 'saved';
  // A check already answered in this flow is not asked again on the way forward (the found sheet
  // reached through its chip, §3.2).
  if (next === 'chk' && state.returnTo === null && state.labelAnswered && patch.labelAnswered === undefined) {
    next = order[Math.min(i + 2, order.length - 1)] ?? 'saved';
  }
  return { ...state, ...patch, step: next, returnTo: null };
}

/* ------------------------------------------------------------------ several dates (§6.1) */

/** The effective date of an answer (§5.2 rule 4): a month equals its last day. */
export function effectiveDateKey(answer: ExpiryAnswer): string {
  switch (answer.type) {
    case 'month':
      return `d:${lastDayOfMonth(answer.month)}`;
    case 'day':
      return `d:${answer.date}`;
    case 'none':
      return 'none';
    case 'filled':
      return `f:${answer.date}`;
  }
}

/** Rule 2: a date equal to a finished one is summed into it; the current line takes the sum. */
function foldCurrent(state: AddFlowState): Pick<AddFlowState, 'lines' | 'quantity' | 'expiry'> {
  if (!state.expiry) return { lines: state.lines, quantity: state.quantity, expiry: state.expiry };
  const key = effectiveDateKey(state.expiry);
  const same = state.lines.findIndex((l) => effectiveDateKey(l.expiry) === key);
  if (same < 0) return { lines: state.lines, quantity: state.quantity, expiry: state.expiry };
  const twin = state.lines[same] as AddLine;
  // A day answer wins over a month answer of the same date (§8.6 rule 6, as the merge does).
  const expiry = state.expiry.type === 'day' || twin.expiry.type !== 'day' ? state.expiry : twin.expiry;
  return { lines: state.lines.filter((_, i) => i !== same), quantity: state.quantity + twin.quantity, expiry };
}

/** Every date of the add, the current one last, equal dates summed. */
export function allLines(state: Pick<AddFlowState, 'lines' | 'expiry' | 'quantity'>): AddLine[] {
  const out: AddLine[] = [];
  const add = (line: AddLine) => {
    const key = effectiveDateKey(line.expiry);
    const twin = out.find((l) => effectiveDateKey(l.expiry) === key);
    if (twin) {
      twin.quantity += line.quantity;
      if (line.expiry.type === 'day') twin.expiry = line.expiry;
    } else out.push({ ...line });
  };
  for (const l of state.lines) add(l);
  if (state.expiry) add({ expiry: state.expiry, quantity: state.quantity });
  return out;
}

/** "Add another date" is offered: the current date is answered and fewer than six are used. */
export function canAddAnotherDate(state: AddFlowState): boolean {
  if (state.step !== 'qty' || state.expiry === null || state.quantity < 1) return false;
  return foldCurrent(state).lines.length + 1 < MAX_LINES;
}

function begin(event: Extract<AddEvent, { type: 'start' }>): AddFlowState {
  const base = initialAddFlowState();
  const { kind, product, cache } = event;
  const state: AddFlowState = {
    ...base,
    kind,
    barcode: event.barcode ?? cache?.barcode ?? product?.barcode ?? null,
    role: event.role ?? null,
  };
  switch (kind) {
    case 'known':
      state.productId = product?.id ?? null;
      state.name = product?.name ?? '';
      state.categoryId = product?.categoryId ?? null;
      state.locationId = product?.usualLocationId ?? null;
      state.usualLocationId = product?.usualLocationId ?? null;
      state.quantity = Math.max(1, Math.floor(event.quantity ?? event.lastQuantity ?? 1));
      state.productChecked = product ? product.checkedAt !== null : false;
      state.label = product ? draftFromProduct(product, contextOf(cache)) : emptyDraft();
      break;
    case 'foundNew':
      state.name = cache?.name ?? '';
      state.categoryId = cache?.categoryHint ?? null;
      state.categoryHint = cache?.categoryHint ?? null;
      state.label = draftFromCache(cache, event.correction);
      break;
    case 'water':
      state.categoryId = WATER_CATEGORY_ID;
      state.name = event.defaultName ?? '';
      break;
    case 'manual':
      if (event.preset) {
        state.name = event.preset.name;
        state.categoryId = event.preset.categoryId;
        state.categoryHint = event.preset.categoryId;
        state.essentialId = event.preset.essentialId;
        state.skipExpiry = event.preset.skipExpiry === true;
        state.presetUnit = event.preset.unit ?? null;
      } else if (event.name) {
        state.name = event.name.trim().slice(0, 80);
      }
      if (event.quantity !== undefined) state.quantity = Math.max(1, Math.floor(event.quantity));
      break;
    default:
      break;
  }
  // add-essentials.md E 4, E 7.1: a known or scanned product added for a checklist line.
  if (state.essentialId === null && event.essentialId) state.essentialId = event.essentialId;
  if (kind === 'known' && event.skipExpiry) state.skipExpiry = true;
  if (state.skipExpiry) state.expiry = { type: 'none' };
  // No match, lookup off, offline, by hand (§3.5): empty rows, or pre-filled from a correction.
  if (state.label === null) state.label = event.correction ? draftFromCache(null, event.correction) : emptyDraft();
  const correction = event.correction;
  if (kind !== 'known' && correction && correction.deletedAt === null && correction.checkedAt !== null) {
    state.productChecked = true;
  }
  if (event.locationId) {
    state.locationId = event.locationId;
    state.presetLocationId = event.locationId;
  }
  state.step = stepOrder(state)[0] ?? 'scan';
  return state;
}

/** The reducer of section 9.4. Unknown or out-of-place events return the state unchanged. */
export function addFlowReducer(state: AddFlowState, event: AddEvent, ctx: AddFlowCtx): AddFlowState {
  switch (event.type) {
    case 'start':
      return begin(event);
    case 'restart':
      return initialAddFlowState();
    case 'next':
      if (state.step === 'found' || state.step === 'nf') return advance(state);
      if (state.step === 'name') return state.name.trim() === '' ? state : advance(state);
      return state;
    case 'back': {
      if (state.step === 'scan' || state.step === 'saved') return state;
      if (state.returnTo) return { ...state, step: state.returnTo, returnTo: null };
      if (state.step === 'day') return { ...state, step: 'exp' };
      // §6.1: back from the next date's question returns to the previous date's quantity.
      if (state.step === 'exp' && state.lines.length > 0) {
        const last = state.lines[state.lines.length - 1] as AddLine;
        return { ...state, lines: state.lines.slice(0, -1), expiry: last.expiry, quantity: last.quantity, quantityConfirmed: false, step: 'qty' };
      }
      const order = stepOrder(state);
      const i = order.indexOf(state.step);
      if (i <= 0) return initialAddFlowState();
      return { ...state, step: order[i - 1] as AddStep };
    }
    case 'jump':
      return { ...state, step: event.to, returnTo: curOf(state.step) };
    case 'setName':
      return { ...state, name: event.name, nameTouched: true };
    case 'setContainerMl': {
      const follow = state.kind === 'water' && !state.nameTouched && event.defaultName !== undefined;
      return {
        ...state,
        containerMl: event.ml,
        name: follow ? (event.defaultName as string) : state.name,
      };
    }
    case 'pickCategory':
      return state.step === 'cat'
        ? advance(state, {
            categoryId: event.categoryId,
            role: event.role ?? (event.categoryId === state.categoryId ? state.role : null),
          })
        : state;
    case 'setLabel':
      return state.step === 'chk' ? { ...state, label: event.label, labelAnswered: true } : state;
    case 'setCategory':
      return state.step === 'chk' ? { ...state, categoryId: event.categoryId, role: event.role } : state;
    case 'checkDone': {
      if (state.step !== 'chk') return state;
      const base = event.label ?? state.label;
      const label = base ? { ...base, checked: base.checked || event.checked } : base;
      // Owner decision 8: after "single ones" the quantity step pre-selects the pack size.
      const pack = label?.packCount ?? null;
      const quantity = pack !== null && pack >= 1 && !state.quantityConfirmed && state.lines.length === 0 ? pack : state.quantity;
      return advance(state, { label, labelAnswered: true, quantity });
    }
    case 'addAnotherDate': {
      if (!canAddAnotherDate(state)) return state;
      const folded = foldCurrent(state);
      return {
        ...state,
        lines: [...folded.lines, { expiry: folded.expiry as ExpiryAnswer, quantity: folded.quantity }],
        expiry: null,
        quantity: 1,
        quantityConfirmed: false,
        exact: false,
        pendingMonth: null,
        returnTo: null,
        step: 'exp',
      };
    }
    case 'removeLine': {
      if ((state.step !== 'qty' && state.step !== 'exp') || state.lines.length === 0) return state;
      const last = state.lines[state.lines.length - 1] as AddLine;
      return { ...state, lines: state.lines.slice(0, -1), expiry: last.expiry, quantity: last.quantity, returnTo: null, step: 'qty' };
    }
    case 'editLine': {
      const line = state.lines[event.index];
      if (!line || !['qty', 'exp', 'day', 'loc'].includes(state.step)) return state;
      const rest = state.lines.filter((_, i) => i !== event.index);
      // The current date trades places with the one tapped; an unanswered current date is dropped.
      const lines = state.expiry ? [...rest, { expiry: state.expiry, quantity: state.quantity }] : rest;
      return {
        ...state,
        lines,
        expiry: line.expiry,
        quantity: line.quantity,
        pendingMonth: null,
        step: 'qty',
        returnTo: state.step === 'loc' ? 'loc' : null,
      };
    }
    case 'toggleExact':
      return state.step === 'exp' ? { ...state, exact: !state.exact } : state;
    case 'pickMonth':
      if (state.step !== 'exp' || !parseYearMonth(event.month)) return state;
      if (state.exact && !event.quick) return { ...state, pendingMonth: event.month, step: 'day' };
      return advance(state, { expiry: { type: 'month', month: event.month }, pendingMonth: null });
    case 'pickDay': {
      const parts = state.step === 'day' && state.pendingMonth ? parseYearMonth(state.pendingMonth) : null;
      if (!parts || !Number.isInteger(event.day) || event.day < 1 || event.day > daysInMonth(parts.y, parts.m)) {
        return state;
      }
      const date = formatLocalDate(parts.y, parts.m, event.day);
      return advance(state, { expiry: { type: 'day', date }, pendingMonth: null });
    }
    case 'pickNoExpiry':
      return state.step === 'exp' ? advance(state, { expiry: { type: 'none' } }) : state;
    case 'pickFillDate':
      // Past dates only (section 9.4 detail 3).
      return state.step !== 'exp' || event.date > ctx.today
        ? state
        : advance(state, { expiry: { type: 'filled', date: event.date } });
    case 'setQuantity':
      return state.step === 'qty' && Number.isFinite(event.quantity)
        ? { ...state, quantity: Math.max(1, Math.floor(event.quantity)) }
        : state;
    case 'confirmQuantity':
      return state.step === 'qty' ? advance(state, { ...foldCurrent(state), quantityConfirmed: true }) : state;
    case 'pickLocation':
      return state.step === 'loc' ? advance(state, { locationId: event.locationId }) : state;
    case 'saved':
      return { ...state, step: 'saved', returnTo: null, result: event.result };
    case 'answerUsual':
      return { ...state, usualAnswer: event.answer };
    case 'unlinkEssential':
      return state.step === 'saved' ? state : { ...state, essentialId: null };
  }
}

/** True on the render where the UI must call `addStock` (once): the flow reached `saved`. */
export function needsSave(state: AddFlowState): boolean {
  return state.step === 'saved' && state.result === null;
}

/* ------------------------------------------------------------------ summary chips (section 9.5) */

export type ChipId = 'name' | 'category' | 'expiry' | 'quantity' | 'location' | 'line';
export interface SummaryChip {
  id: ChipId;
  /** The step a tap jumps to; the flow returns to where it was afterwards. */
  jumpTo: AddStep;
  /** `line`: the finished date it stands for (`editLine`). */
  index?: number;
}

const CHIP_STEPS: readonly AddStep[] = ['name', 'cat', 'chk', 'exp', 'day', 'qty', 'loc'];

/** The chips for the current state, in order; none outside the steps that show them. */
export function summaryChips(state: AddFlowState): SummaryChip[] {
  if (!CHIP_STEPS.includes(state.step)) return [];
  const cur = curOf(state.step);
  const chips: SummaryChip[] = [];
  if (state.name !== '' && state.step !== 'name') {
    chips.push({ id: 'name', jumpTo: state.kind === 'known' || state.kind === 'foundNew' ? 'found' : 'name' });
  }
  if (state.categoryId !== null && state.kind !== 'known' && state.kind !== 'water' && state.step !== 'cat') {
    chips.push({ id: 'category', jumpTo: 'cat' });
  }
  if (state.lines.length > 0) {
    // §6.1: one chip per finished date ("4 × Mar 2028") replaces the expiry and quantity chips.
    state.lines.forEach((_, index) => chips.push({ id: 'line', jumpTo: 'qty', index }));
    if (state.quantityConfirmed && state.step !== 'qty') chips.push({ id: 'quantity', jumpTo: 'qty' });
    else if (state.expiry !== null && cur !== 'exp') chips.push({ id: 'expiry', jumpTo: 'exp' });
  } else {
    if (state.expiry !== null && cur !== 'exp') chips.push({ id: 'expiry', jumpTo: 'exp' });
    if (state.quantityConfirmed && state.step !== 'qty') chips.push({ id: 'quantity', jumpTo: 'qty' });
  }
  if (state.locationId !== null && state.step !== 'loc') chips.push({ id: 'location', jumpTo: 'loc' });
  return chips;
}

/* ------------------------------------------------------------------ helpers the steps render */

export interface QuickRow {
  id: 'plus6' | 'plus12' | 'plus24';
  months: 6 | 12 | 24;
  month: YearMonth;
}

/** `+6 mo`, `+1 yr`, `+2 yr` from `today`: on 24 Nov 2026, May 2027, Nov 2027, Nov 2028. */
export function quickRows(today: LocalDate): QuickRow[] {
  return (
    [
      ['plus6', 6],
      ['plus12', 12],
      ['plus24', 24],
    ] as const
  ).map(([id, months]) => ({ id, months, month: toYearMonth(addMonths(today, months)) }));
}

/** The year pager starts at next year and cannot go below this year (section 9.4 detail 2). */
export const pagerStartYear = (today: LocalDate): number => Number(today.slice(0, 4)) + 1;
export const clampPagerYear = (year: number, today: LocalDate): number =>
  Math.max(Number(today.slice(0, 4)), year);

export interface FillRow {
  id: 'today' | 'yesterday' | 'weekAgo';
  date: LocalDate;
  refillBy: LocalDate;
}

/** Fill-date rows for self-filled water, each with its refill-by date (section 8.8). */
export function fillDateRows(today: LocalDate, rotationMonths: number): FillRow[] {
  return (
    [
      ['today', 0],
      ['yesterday', 1],
      ['weekAgo', 7],
    ] as const
  ).map(([id, ago]) => {
    const date = addDays(today, -ago);
    return { id, date, refillBy: refillBy(date, rotationMonths) };
  });
}

/**
 * Pack chips (§9.4 detail 4); a multipack's pack size from R3 comes first (§6.1 rule 6). None for an
 * add from a checklist line (add-essentials.md E 7.3).
 */
export function packChips(kind: AddKind | null, packCount: number | null = null, essential = false): readonly number[] {
  if (essential) return [];
  const base = kind === 'water' ? [1, 2, 4] : [6, 12, 24];
  return packCount !== null && packCount >= 1 ? [packCount, ...base.filter((n) => n !== packCount)] : base;
}

export const CONTAINER_SIZES_ML = [5000, 10000, 20000] as const;

/** The location pre-highlighted on the Location step (section 9.4 detail 6). */
export function highlightedLocation(
  state: Pick<AddFlowState, 'locationId'>,
  lastUsedLocationId: Id | null,
): Id | null {
  return state.locationId ?? lastUsedLocationId;
}
