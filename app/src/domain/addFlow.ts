// SPDX-License-Identifier: GPL-3.0-only
// MyPrepstock: the add flow state machine (docs/architecture.md section 9). Pure: the UI renders
// `state.step` and dispatches events; the save happens outside, on the transition into `saved`.
// Source of truth for the logic: docs/design/canvas/Add-Flow-Prototype.dc.html.
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.

import { addDays, addMonths, daysInMonth, formatLocalDate, parseYearMonth, toYearMonth } from './dates';
import { refillBy } from './water';
import type { AddEvent, AddFlowState, AddKind, AddStep, Id, LocalDate, YearMonth } from './types';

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
  };
}

/** `order(kind)` of section 9.2. `day` is a sub-step of `exp` and is not in the order. */
export function stepOrder(
  state: Pick<AddFlowState, 'kind' | 'usualLocationId' | 'categoryHint'> & Partial<Pick<AddFlowState, 'presetLocationId'>>,
): AddStep[] {
  const order = baseOrder(state);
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
  const order = stepOrder(state);
  const i = order.indexOf(curOf(state.step));
  const next = state.returnTo ?? order[Math.min(i + 1, order.length - 1)] ?? 'saved';
  return { ...state, ...patch, step: next, returnTo: null };
}

function begin(event: Extract<AddEvent, { type: 'start' }>): AddFlowState {
  const base = initialAddFlowState();
  const { kind, product, cache } = event;
  const state: AddFlowState = {
    ...base,
    kind,
    barcode: event.barcode ?? cache?.barcode ?? product?.barcode ?? null,
  };
  switch (kind) {
    case 'known':
      state.productId = product?.id ?? null;
      state.name = product?.name ?? '';
      state.categoryId = product?.categoryId ?? null;
      state.locationId = product?.usualLocationId ?? null;
      state.usualLocationId = product?.usualLocationId ?? null;
      state.quantity = Math.max(1, Math.floor(event.lastQuantity ?? 1));
      break;
    case 'foundNew':
      state.name = cache?.name ?? '';
      state.categoryId = cache?.categoryHint ?? null;
      state.categoryHint = cache?.categoryHint ?? null;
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
      }
      break;
    default:
      break;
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
      return state.step === 'cat' ? advance(state, { categoryId: event.categoryId }) : state;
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
      return state.step === 'qty' ? advance(state, { quantityConfirmed: true }) : state;
    case 'pickLocation':
      return state.step === 'loc' ? advance(state, { locationId: event.locationId }) : state;
    case 'saved':
      return { ...state, step: 'saved', returnTo: null, result: event.result };
    case 'answerUsual':
      return { ...state, usualAnswer: event.answer };
  }
}

/** True on the render where the UI must call `addStock` (once): the flow reached `saved`. */
export function needsSave(state: AddFlowState): boolean {
  return state.step === 'saved' && state.result === null;
}

/* ------------------------------------------------------------------ summary chips (section 9.5) */

export type ChipId = 'name' | 'category' | 'expiry' | 'quantity' | 'location';
export interface SummaryChip {
  id: ChipId;
  /** The step a tap jumps to; the flow returns to where it was afterwards. */
  jumpTo: AddStep;
}

const CHIP_STEPS: readonly AddStep[] = ['name', 'cat', 'exp', 'day', 'qty', 'loc'];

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
  if (state.expiry !== null && cur !== 'exp') chips.push({ id: 'expiry', jumpTo: 'exp' });
  if (state.quantityConfirmed && state.step !== 'qty') chips.push({ id: 'quantity', jumpTo: 'qty' });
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

export function packChips(kind: AddKind | null): readonly number[] {
  return kind === 'water' ? [1, 2, 4] : [6, 12, 24];
}

export const CONTAINER_SIZES_ML = [5000, 10000, 20000] as const;

/** The location pre-highlighted on the Location step (section 9.4 detail 6). */
export function highlightedLocation(
  state: Pick<AddFlowState, 'locationId'>,
  lastUsedLocationId: Id | null,
): Id | null {
  return state.locationId ?? lastUsedLocationId;
}
