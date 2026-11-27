// SPDX-License-Identifier: GPL-3.0-only
// MyPrepstock — the label check (docs/design/label-check.md §3): the plausibility rules R1–R13, their
// one-tap fixes, and the helpers that move readiness numbers between a product, the Open Food Facts
// cache, a stored correction and the check card's working copy. Pure: no I/O, no i18n.
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.

import { unitKcal } from './product';
import type {
  CategoryRole,
  IsoInstant,
  KcalBasis,
  LabelContext,
  LabelCorrection,
  LabelDraft,
  LabelFlagId,
  LabelValues,
  MassKind,
  NumberSource,
  Product,
  ScanCacheEntry,
} from './types';

/* ------------------------------------------------------------------ which products are checked */

/** The roles whose numbers feed readiness (§8.2): only these are checked. */
export type CheckRole = 'food' | 'water' | 'petFood';

export function isCheckRole(role: CategoryRole | null | undefined): role is CheckRole {
  return role === 'food' || role === 'water' || role === 'petFood';
}

/**
 * "Not checked yet" (§3.6, owner decision 5): a product of a checked role whose numbers were never
 * confirmed. A self-filled container's size is typed on the name step, so it is never listed.
 */
export function needsCheck(
  product: Pick<Product, 'checkedAt' | 'kind'>,
  role: CategoryRole | null | undefined,
): boolean {
  return isCheckRole(role) && product.kind !== 'waterContainer' && product.checkedAt === null;
}

/* ------------------------------------------------------------------ the size of one */

export type SizeUnit = 'g' | 'ml';

/** The size the rules use: volume for water, mass for pet food, the energy basis' size for food. */
export function sizeOf(v: LabelValues, role: CategoryRole): { value: number; unit: SizeUnit } | null {
  if (role === 'water') return v.volumeMl !== null ? { value: v.volumeMl, unit: 'ml' } : null;
  if (role === 'petFood') return v.massG !== null ? { value: v.massG, unit: 'g' } : null;
  if (v.kcalBasis === 'ml' && v.volumeMl !== null) return { value: v.volumeMl, unit: 'ml' };
  if (v.massG !== null) return { value: v.massG, unit: 'g' };
  if (v.volumeMl !== null) return { value: v.volumeMl, unit: 'ml' };
  return null;
}

/** Energy density `d` of §3.4, kcal per 100 g or ml; `null` when it cannot be known. */
export function densityOf(v: LabelValues, role: CategoryRole): number | null {
  if (v.kcalPer100 !== null) return v.kcalPer100;
  const size = sizeOf(v, role);
  if (v.kcalPerUnit === null || size === null || size.value === 0) return null;
  return (v.kcalPerUnit * 100) / size.value;
}

/** `computed` of §3.4: the per-100 figure times the size. */
export function computedKcal(v: LabelValues, role: CategoryRole): number | null {
  const size = sizeOf(v, role);
  if (v.kcalPer100 === null || size === null) return null;
  return Math.round((v.kcalPer100 * size.value) / 100);
}

/* ------------------------------------------------------------------ matchers */

const NUM = '(\\d+(?:[.,]\\d+)?)';
const UNIT = '(ml|cl|l|g|kg)';
/** `MULTI` of §3.4: "6 x 1,5 l", "6×1.5L", "4 x 125 g". */
const MULTI = new RegExp(`(\\d{1,2})\\s*[x×*]\\s*${NUM}\\s*${UNIT}(?![\\p{L}])`, 'iu');
/** The same with the two numbers swapped: "1,5 l x 6". */
const MULTI_SWAPPED = new RegExp(`${NUM}\\s*${UNIT}\\s*[x×*]\\s*(\\d{1,2})(?!\\d)`, 'iu');

const toCanonical = (value: number, unit: string): { value: number; unit: SizeUnit } => {
  switch (unit.toLowerCase()) {
    case 'kg':
      return { value: Math.round(value * 1000), unit: 'g' };
    case 'g':
      return { value: Math.round(value), unit: 'g' };
    case 'l':
      return { value: Math.round(value * 1000), unit: 'ml' };
    case 'cl':
      return { value: Math.round(value * 10), unit: 'ml' };
    default:
      return { value: Math.round(value), unit: 'ml' };
  }
};

const decimal = (text: string) => Number(text.replace(',', '.'));

/** A multipack listing: `n` items of `each` (canonical ml or g). `null` when the text is not one. */
export function matchMulti(text: string | null): { n: number; each: number; unit: SizeUnit } | null {
  if (!text) return null;
  const m = MULTI.exec(text);
  if (m) {
    const each = toCanonical(decimal(m[2] as string), m[3] as string);
    return { n: Number(m[1]), each: each.value, unit: each.unit };
  }
  const s = MULTI_SWAPPED.exec(text);
  if (s) {
    const each = toCanonical(decimal(s[1] as string), s[2] as string);
    return { n: Number(s[3]), each: each.value, unit: each.unit };
  }
  return null;
}

/** `DRAINED` of §3.4, in the languages labels are printed in. */
export const DRAINED_WORDS = [
  'escorrido', 'drained', 'égoutté', 'egoutte', 'escurrido', 'sgocciolato', 'abtropfgewicht',
  'odsączeni', 'после слива', '固形量', '固形物',
] as const;

export function matchesDrained(text: string | null): boolean {
  if (!text) return false;
  const lower = text.toLocaleLowerCase();
  return DRAINED_WORDS.some((w) => lower.includes(w));
}

const MASS_RE = /(\d+(?:[.,]\d+)?)\s*(kg|g)(?![\p{L}])/giu;

/** Every mass in a text, in grams, in the order written: "120 g (78 g)" → [120, 78]. */
export function massesIn(text: string | null): number[] {
  if (!text) return [];
  const out: number[] = [];
  for (const m of text.matchAll(MASS_RE)) out.push(toCanonical(decimal(m[1] as string), m[2] as string).value);
  return out;
}

/** Whether a label's nutrition heading ties the table to the drained weight ("per 100 g drained"). */
function tiedToDrained(text: string | null): boolean {
  if (!text) return false;
  const lower = text.toLocaleLowerCase();
  return DRAINED_WORDS.some((w) => new RegExp(`100\\s*g\\s*(?:de\\s+)?${w}`, 'u').test(lower));
}

/* ------------------------------------------------------------------ density classes (R13) */

export type DensityClass = 'anyFood' | 'oilsFats' | 'driedStaples' | 'nutsChocolate' | 'cannedFishMeat' | 'cannedVeg' | 'drinks';

export const DENSITY_RANGES: Record<DensityClass, readonly [number, number]> = {
  anyFood: [10, 900],
  oilsFats: [650, 900],
  driedStaples: [250, 600],
  nutsChocolate: [400, 750],
  cannedFishMeat: [60, 400],
  cannedVeg: [10, 200],
  drinks: [0, 150],
};

/** The first matching class in table order after the default; drinks by their ml basis. */
export function densityClassOf(tags: readonly string[] | null, basis: KcalBasis | null): DensityClass {
  const has = (t: string) => tags?.includes(t) ?? false;
  if (has('en:fats') || has('en:vegetable-oils')) return 'oilsFats';
  if (
    has('en:pastas') ||
    has('en:rices') ||
    has('en:flours') ||
    (has('en:cereals-and-potatoes') && has('en:dried-products')) ||
    has('en:breakfast-cereals') ||
    has('en:biscuits')
  ) {
    return 'driedStaples';
  }
  if (has('en:nuts') || has('en:chocolates') || has('en:nut-butters')) return 'nutsChocolate';
  if (has('en:canned-fishes') || has('en:canned-meats')) return 'cannedFishMeat';
  if (has('en:canned-vegetables') || has('en:canned-legumes') || has('en:soups') || has('en:canned-fruits')) {
    return 'cannedVeg';
  }
  if (basis === 'ml') return 'drinks';
  return 'anyFood';
}

/* ------------------------------------------------------------------ flags */

export type LabelField = 'size' | 'energy';

export type FixId =
  | 'typeIt'
  | 'edit'
  | 'keep'
  | 'useVolume'
  | 'singles'
  | 'wholePacks'
  | 'drained'
  | 'net'
  | 'removeEnergy'
  | 'moveToFood'
  | 'useKcal'
  | 'useComputed'
  | 'keepPerUnit'
  | 'usePerUnit';

export interface Fix {
  id: FixId;
  /** The suggested fix is drawn as the primary button; a rule with no default has none. */
  primary: boolean;
}

/** Numbers the messages and fix labels need. Masses in g, volumes in ml, energy in kcal. */
export interface FlagParams {
  size?: number;
  unit?: SizeUnit;
  n?: number;
  each?: number;
  total?: number;
  a?: number;
  b?: number;
  kcalA?: number | null;
  kcalB?: number | null;
  /** The figure the rule is about (R8: the typed value; R9: the energy). */
  value?: number;
  kcal?: number;
  computed?: number;
  kcalPerUnit?: number;
  kcalPer100?: number;
  d?: number;
  high?: boolean;
  densityClass?: DensityClass;
  basis?: KcalBasis;
}

export interface LabelFlag {
  id: LabelFlagId;
  field: LabelField;
  /** In reading order; the suggested one first. */
  fixes: Fix[];
  params: FlagParams;
}

/** Which field each rule is about. */
export const FLAG_FIELD: Record<LabelFlagId, LabelField> = {
  missingSize: 'size',
  unitMismatch: 'size',
  multipack: 'size',
  twoWeights: 'size',
  sizeOutlier: 'size',
  missingEnergy: 'energy',
  waterHasEnergy: 'energy',
  maybeKj: 'energy',
  energyImpossible: 'energy',
  energyEqualsSize: 'energy',
  perPackEqualsPer100: 'energy',
  perPackDisagrees: 'energy',
  densityOutOfClass: 'energy',
};

export interface CheckInput extends LabelValues {
  energySource?: NumberSource | null;
  massKind?: MassKind | null;
}

export interface CheckCtx extends Partial<LabelContext> {
  role: CategoryRole;
  /** Text read from the label (a later camera reading); none in this build. */
  labelText?: string | null;
}

const fix = (id: FixId, primary = false): Fix => ({ id, primary });
const within = (value: number, target: number, ratio: number) => Math.abs(value - target) <= ratio * target;

const MULTI_EACH_ML = [250, 330, 500, 750, 1000, 1500, 2000] as const;

/** R3's second branch: a big water volume that is `n` bottles of a common size; smallest `n` wins. */
function waterPack(volumeMl: number): { n: number; each: number } | null {
  for (let n = 2; n <= 24; n += 1) {
    for (const e of MULTI_EACH_ML) if (within(volumeMl, n * e, 0.02)) return { n, each: e };
  }
  return null;
}

function sizeRules(v: CheckInput, ctx: CheckCtx): LabelFlag[] {
  const { role } = ctx;
  const out: LabelFlag[] = [];
  const size = sizeOf(v, role);
  // R1
  if (
    (role === 'water' && v.volumeMl === null && v.massG === null) ||
    (role === 'petFood' && v.massG === null) ||
    (role === 'food' && v.kcalPerUnit === null && v.massG === null && v.volumeMl === null)
  ) {
    out.push({ id: 'missingSize', field: 'size', fixes: [fix('typeIt', true)], params: {} });
  }
  // R2
  if (role === 'water' && v.volumeMl === null && v.massG !== null) {
    out.push({
      id: 'unitMismatch',
      field: 'size',
      fixes: [fix('useVolume', true), fix('edit')],
      params: { size: v.massG, unit: 'g', total: v.massG },
    });
  }
  // R3
  if (size !== null) {
    const multi = matchMulti(ctx.quantityText ?? null);
    let pack: { n: number; each: number; unit: SizeUnit } | null = null;
    if (multi && multi.n >= 2 && multi.unit === size.unit && within(size.value, multi.n * multi.each, 0.02)) pack = multi;
    else if (role === 'water' && v.volumeMl !== null && v.volumeMl > 3000) {
      const w = waterPack(v.volumeMl);
      if (w) pack = { ...w, unit: 'ml' };
    }
    if (pack) {
      out.push({
        id: 'multipack',
        field: 'size',
        fixes: [fix('singles', true), fix('wholePacks')],
        params: { n: pack.n, each: pack.each, total: size.value, unit: pack.unit },
      });
    }
  }
  // R4: two weights on a tin or jar. No default unless the label ties the table to one.
  if ((role === 'food' || role === 'petFood') && v.massKind == null) {
    const text = [ctx.quantityText, ctx.labelText].filter(Boolean).join(' ');
    const desc = (xs: number[]) => [...new Set(xs)].sort((x, y) => y - x);
    const inText = desc(massesIn(text));
    let a: number | undefined;
    let second: number | undefined;
    if (inText.length >= 2 && (inText[1] as number) >= 0.3 * (inText[0] as number) && (inText[1] as number) < (inText[0] as number)) {
      a = inText[0];
      second = inText[1];
    } else if (matchesDrained(text) || ctx.drainedMassG != null) {
      const pool = desc([...inText, ...(v.massG !== null ? [v.massG] : []), ...(ctx.drainedMassG != null ? [ctx.drainedMassG] : [])]);
      a = pool[0];
      second = ctx.drainedMassG != null && ctx.drainedMassG !== a ? ctx.drainedMassG : pool[1];
    }
    if (a !== undefined && second !== undefined && second < a) {
      const kcalFor = (g: number) => (v.kcalPer100 !== null ? Math.round((v.kcalPer100 * g) / 100) : null);
      const tied = tiedToDrained(ctx.labelText ?? null);
      out.push({
        id: 'twoWeights',
        field: 'size',
        fixes: [fix('drained', tied), fix('net')],
        params: { a, b: second, kcalA: kcalFor(a), kcalB: kcalFor(second) },
      });
    }
  }
  // R5
  if (size !== null) {
    const outlier =
      role === 'food'
        ? (v.massG !== null && (v.massG < 5 || v.massG > 25_000)) ||
          (v.volumeMl !== null && (v.volumeMl < 10 || v.volumeMl > 25_000))
        : role === 'water'
          ? v.volumeMl !== null && (v.volumeMl < 200 || v.volumeMl > 25_000)
          : role === 'petFood'
            ? v.massG !== null && (v.massG < 50 || v.massG > 30_000)
            : false;
    if (outlier) {
      out.push({ id: 'sizeOutlier', field: 'size', fixes: [fix('keep'), fix('edit')], params: { size: size.value, unit: size.unit } });
    }
  }
  return out;
}

function energyRules(v: CheckInput, ctx: CheckCtx): LabelFlag[] {
  const { role } = ctx;
  const out: LabelFlag[] = [];
  const size = sizeOf(v, role);
  const d = densityOf(v, role);
  const computed = computedKcal(v, role);
  const basis: KcalBasis = v.kcalBasis ?? (size?.unit === 'ml' ? 'ml' : 'g');
  // R6
  if (role === 'food' && unitKcal(v) === null && size !== null) {
    out.push({ id: 'missingEnergy', field: 'energy', fixes: [fix('typeIt', true)], params: {} });
  }
  // R7
  if (role === 'water' && ((v.kcalPer100 !== null && v.kcalPer100 > 1) || (v.kcalPerUnit !== null && v.kcalPerUnit > 10))) {
    out.push({ id: 'waterHasEnergy', field: 'energy', fixes: [fix('removeEnergy', true), fix('moveToFood')], params: {} });
  }
  if (role === 'water') return out;
  // R8
  const typed = v.energySource === 'user' || v.energySource === 'label';
  const kj = ctx.kjPer100 ?? null;
  // A label with no energy lists 0 kJ and 0 kcal: equal, but not a kJ figure taken for kcal.
  const kjMatch = kj !== null && kj > 0 && v.kcalPer100 !== null && Math.abs(v.kcalPer100 - kj) <= 0.02 * kj;
  const typedKj = typed && v.kcalPer100 !== null && v.kcalPer100 > 900 && v.kcalPer100 <= 3766;
  const r8 = kjMatch || typedKj;
  if (r8 && v.kcalPer100 !== null) {
    out.push({
      id: 'maybeKj',
      field: 'energy',
      fixes: [fix('useKcal', true), fix('edit')],
      params: { value: v.kcalPer100, kcal: Math.round(v.kcalPer100 / 4.184), basis },
    });
  }
  // R9
  if (d !== null && d > 900 && !r8) {
    out.push({
      id: 'energyImpossible',
      field: 'energy',
      fixes: [fix('edit', true)],
      params: {
        kcal: v.kcalPer100 !== null && v.kcalPerUnit === null ? v.kcalPer100 : (v.kcalPerUnit ?? v.kcalPer100 ?? 0),
        size: v.kcalPer100 !== null && v.kcalPerUnit === null ? 100 : (size?.value ?? 100),
        unit: size?.unit ?? 'g',
      },
    });
  }
  // R10
  if (size !== null) {
    const perUnitSame = v.kcalPerUnit !== null && v.kcalPerUnit >= 100 && v.kcalPerUnit === size.value;
    const per100Same = v.kcalPer100 !== null && v.kcalPer100 >= 100 && v.kcalPer100 === size.value;
    if (perUnitSame || per100Same) {
      out.push({ id: 'energyEqualsSize', field: 'energy', fixes: [fix('edit'), fix('keep')], params: { n: size.value, unit: size.unit } });
    }
  }
  // R11, R12
  let r11 = false;
  if (v.kcalPerUnit !== null && v.kcalPer100 !== null && size !== null && computed !== null) {
    r11 = size.value >= 150 && Math.abs(v.kcalPerUnit - v.kcalPer100) <= Math.max(2, 0.02 * v.kcalPer100);
    const params = { kcalPerUnit: v.kcalPerUnit, kcalPer100: v.kcalPer100, size: size.value, unit: size.unit, computed, basis };
    if (r11) {
      out.push({ id: 'perPackEqualsPer100', field: 'energy', fixes: [fix('useComputed', true), fix('keepPerUnit')], params });
    } else if (Math.abs(v.kcalPerUnit - computed) > Math.max(20, 0.15 * computed)) {
      out.push({ id: 'perPackDisagrees', field: 'energy', fixes: [fix('useComputed'), fix('usePerUnit')], params });
    }
  }
  // R13
  if (role === 'food' && d !== null) {
    const densityClass = densityClassOf(ctx.offTags ?? null, v.kcalBasis);
    const [low, high] = DENSITY_RANGES[densityClass];
    if (d < low || d > high) {
      out.push({
        id: 'densityOutOfClass',
        field: 'energy',
        fixes: [fix('keep'), fix('edit')],
        params: { d: Math.round(d), high: d > high, densityClass, basis },
      });
    }
  }
  return out;
}

/** Every rule that matches, in evaluation order (R1 … R13), before dismissals and the one-per-field cut. */
export function allMatches(v: CheckInput, ctx: CheckCtx): LabelFlag[] {
  if (!isCheckRole(ctx.role)) return [];
  return [...sizeRules(v, ctx), ...energyRules(v, ctx)];
}

/**
 * `checkLabel` of §3.4: at most one flag per field, the first that matches and was not kept
 * (`dismissed`). The others are evaluated again after the user answers.
 */
export function checkLabel(v: CheckInput, ctx: CheckCtx, dismissed: readonly LabelFlagId[] = []): LabelFlag[] {
  const out: LabelFlag[] = [];
  const seen = new Set<LabelField>();
  for (const flag of allMatches(v, ctx)) {
    if (dismissed.includes(flag.id) || seen.has(flag.field)) continue;
    seen.add(flag.field);
    out.push(flag);
  }
  return out;
}

/** The flags of a working copy. */
export function draftFlags(draft: LabelDraft, role: CategoryRole, labelText: string | null = null): LabelFlag[] {
  return checkLabel(draft, { role, ...draft.context, labelText }, draft.dismissedFlags);
}

/** A required value is missing (R1 or R6 open): the card offers "Skip for now". */
export function missingRequired(flags: readonly LabelFlag[]): boolean {
  return flags.some((f) => f.id === 'missingSize' || f.id === 'missingEnergy');
}

/* ------------------------------------------------------------------ applying fixes and edits */

const SIZE_KEYS = ['volumeMl', 'massG'] as const;
const ENERGY_KEYS = ['kcalPer100', 'kcalBasis', 'kcalPerUnit'] as const;

const sizeChanged = (a: LabelValues, b: LabelValues) => SIZE_KEYS.some((k) => a[k] !== b[k]);
const energyChanged = (a: LabelValues, b: LabelValues) => ENERGY_KEYS.some((k) => a[k] !== b[k]);

const dropFieldFlags = (flags: readonly LabelFlagId[], field: LabelField) => flags.filter((f) => FLAG_FIELD[f] !== field);

/**
 * A product edited in a form (Edit, Add details): a changed size or energy becomes `user` unless
 * the patch names its source, loses its kept flags, and a changed mass forgets net/drained. The
 * sources of numbers that were cleared become `null` (§5.1 invariants).
 */
export function editNumbers<P extends Product>(current: P, patch: Partial<P>): { next: P; numbersChanged: boolean } {
  const next: P = { ...current, ...patch };
  const changed = (keys: readonly (keyof LabelValues)[]) =>
    keys.some((k) => k in patch && (patch as Partial<LabelValues>)[k] !== current[k]);
  const size = changed(SIZE_KEYS);
  const energy = changed(ENERGY_KEYS);
  let flags = next.dismissedFlags ?? [];
  if (size) {
    if (patch.sizeSource === undefined) next.sizeSource = 'user';
    if (patch.massKind === undefined && next.massG !== current.massG) next.massKind = null;
    flags = dropFieldFlags(flags, 'size');
  }
  if (energy) {
    if (patch.energySource === undefined) next.energySource = 'user';
    flags = dropFieldFlags(flags, 'energy');
  }
  if (patch.dismissedFlags === undefined) next.dismissedFlags = flags;
  if (next.massG === null && next.volumeMl === null) next.sizeSource = null;
  if (next.kcalPer100 === null && next.kcalPerUnit === null) next.energySource = null;
  if (next.massG === null) next.massKind = null;
  return { next, numbersChanged: size || energy };
}

/**
 * Applies a new set of values the user chose (an edit or a fix): the changed field's source
 * becomes `source` (`user` for anything typed or decided, §3.4 Behaviour) and its kept flags are
 * cleared, because the value changed.
 */
export function withValues(draft: LabelDraft, next: Partial<LabelValues> & { massKind?: MassKind | null }, source: NumberSource = 'user'): LabelDraft {
  const merged: LabelDraft = { ...draft, ...next };
  let dismissed = draft.dismissedFlags;
  if (sizeChanged(draft, merged)) {
    merged.sizeSource = merged.massG === null && merged.volumeMl === null ? null : source;
    if (merged.massG === null) merged.massKind = null;
    else if (next.massKind === undefined && merged.massG !== draft.massG) merged.massKind = null;
    dismissed = dropFieldFlags(dismissed, 'size');
  }
  if (energyChanged(draft, merged)) {
    merged.energySource = merged.kcalPer100 === null && merged.kcalPerUnit === null ? null : source;
    dismissed = dropFieldFlags(dismissed, 'energy');
  }
  merged.dismissedFlags = dismissed;
  return merged;
}

export type FixEffect =
  /** Open the inline editor of the flag's field. */
  | { kind: 'edit'; field: LabelField }
  /** R7 "Move to Food": the host changes the category. */
  | { kind: 'moveToFood' }
  | { kind: 'none' };

/**
 * Applies one fix of a flag. A fix that decides the value marks the copy as checked (§5.1
 * `checkedAt`); one that keeps the value records the flag as kept so it is not raised again.
 */
export function applyFix(draft: LabelDraft, flag: LabelFlag, fixId: FixId): { draft: LabelDraft; effect: FixEffect } {
  const p = flag.params;
  const keep = (): LabelDraft => ({
    ...draft,
    dismissedFlags: draft.dismissedFlags.includes(flag.id) ? draft.dismissedFlags : [...draft.dismissedFlags, flag.id],
    // The user decided about this field: it is theirs now.
    sizeSource: flag.field === 'size' && draft.sizeSource !== null ? 'user' : draft.sizeSource,
    energySource: flag.field === 'energy' && draft.energySource !== null ? 'user' : draft.energySource,
    checked: true,
  });
  const decided = (d: LabelDraft): LabelDraft => ({ ...d, checked: true });
  switch (fixId) {
    case 'typeIt':
    case 'edit':
      return { draft, effect: { kind: 'edit', field: flag.field } };
    case 'moveToFood':
      return { draft: decided(draft), effect: { kind: 'moveToFood' } };
    case 'keep':
    case 'wholePacks':
    case 'keepPerUnit':
      return { draft: keep(), effect: { kind: 'none' } };
    case 'useVolume':
      return { draft: decided(withValues(draft, { volumeMl: draft.massG, massG: null })), effect: { kind: 'none' } };
    case 'singles': {
      const each = p.each ?? null;
      const values = p.unit === 'g' ? { massG: each } : { volumeMl: each };
      return { draft: { ...decided(withValues(draft, values)), packCount: p.n ?? null }, effect: { kind: 'none' } };
    }
    case 'drained':
      return { draft: decided(withValues(draft, { massG: p.b ?? draft.massG, massKind: 'drained' })), effect: { kind: 'none' } };
    case 'net':
      return { draft: decided(withValues(draft, { massG: p.a ?? draft.massG, massKind: 'net' })), effect: { kind: 'none' } };
    case 'removeEnergy':
      return {
        draft: decided(withValues(draft, { kcalPer100: null, kcalBasis: null, kcalPerUnit: null })),
        effect: { kind: 'none' },
      };
    case 'useKcal':
      return { draft: decided(withValues(draft, { kcalPer100: p.kcal ?? null })), effect: { kind: 'none' } };
    case 'useComputed':
      return { draft: decided(withValues(draft, { kcalPerUnit: null })), effect: { kind: 'none' } };
    case 'usePerUnit':
      return { draft: decided(withValues(draft, { kcalPer100: null, kcalBasis: null })), effect: { kind: 'none' } };
  }
}

/* ------------------------------------------------------------------ inline edit parsing */

const SIZE_INPUT = /^(\d+(?:[.,]\d+)?)\s*(\p{L}*)$/u;
const UNIT_WORDS: Record<string, 'g' | 'kg' | 'ml' | 'cl' | 'l'> = {
  g: 'g', gr: 'g', kg: 'kg', ml: 'ml', cl: 'cl', l: 'l', lt: 'l',
  г: 'g', кг: 'kg', мл: 'ml', л: 'l', グラム: 'g', キログラム: 'kg', ミリリットル: 'ml', リットル: 'l',
  克: 'g', 千克: 'kg', 公斤: 'kg', 毫升: 'ml', 升: 'l',
};

/**
 * The size field of the inline edit (§3.3): `g`, `kg`, `ml`, `cl`, `L`. A bare number takes the
 * unit already shown, or `g` for food and pet food and `L` for water. `null` when it is not a size.
 */
export function parseSizeInput(
  text: string,
  role: CategoryRole,
  shown: 'g' | 'kg' | 'ml' | 'L' | null,
): { massG: number | null; volumeMl: number | null } | null {
  const m = SIZE_INPUT.exec(text.normalize('NFKC').trim().replace(/(\d)[\s\u00a0\u202f]+(?=\d)/g, '$1'));
  if (!m) return null;
  const value = decimal(m[1] as string);
  const word = (m[2] as string).toLowerCase();
  const unit = word === '' ? (shown === 'L' ? 'l' : shown ?? (role === 'water' ? 'l' : 'g')) : UNIT_WORDS[word];
  if (!unit) return null;
  const c = toCanonical(value, unit);
  if (c.value < 1 || c.value > 1_000_000) return null;
  return c.unit === 'g' ? { massG: c.value, volumeMl: null } : { massG: null, volumeMl: c.value };
}

/** The energy field: a number, decimal comma or point, with or without "kcal". */
export function parseEnergyInput(text: string): number | null {
  const m = /^(\d+(?:[.,]\d+)?)\s*(kcal|ккал|キロカロリー|千卡|大卡)?$/iu.exec(
    text.normalize('NFKC').trim().replace(/(\d)[\s\u00a0\u202f]+(?=\d)/g, '$1'),
  );
  if (!m) return null;
  const v = decimal(m[1] as string);
  return Number.isFinite(v) && v >= 0 && v <= 100_000 ? v : null;
}

/* ------------------------------------------------------------------ moving numbers around */

const EMPTY_CONTEXT: LabelContext = { quantityText: null, offTags: null, kjPer100: null, drainedMassG: null };

export function contextOf(cache: ScanCacheEntry | null | undefined): LabelContext {
  if (!cache || cache.status !== 'found') return EMPTY_CONTEXT;
  return {
    quantityText: cache.quantityText,
    offTags: cache.offTags ?? null,
    kjPer100: cache.kjPer100 ?? null,
    drainedMassG: cache.drainedMassG ?? null,
  };
}

const roundedOrNull = (v: number | null | undefined, min: number, max: number) => {
  if (v === null || v === undefined || !Number.isFinite(v)) return null;
  const r = Math.round(v);
  return r >= min && r <= max ? r : null;
};

/** The usable numbers of a found cache entry, as §8.9 copies them into a new product. */
export function cacheValues(cache: ScanCacheEntry | null | undefined): LabelValues {
  if (!cache || cache.status !== 'found') {
    return { volumeMl: null, massG: null, kcalPer100: null, kcalBasis: null, kcalPerUnit: null };
  }
  const kcalOk = cache.kcalPer100 !== null && cache.kcalBasis !== null && cache.kcalPer100 >= 0 && cache.kcalPer100 <= 900;
  return {
    volumeMl: roundedOrNull(cache.volumeMl, 1, 1_000_000),
    massG: roundedOrNull(cache.massG, 1, 1_000_000),
    kcalPer100: kcalOk ? cache.kcalPer100 : null,
    kcalBasis: kcalOk ? cache.kcalBasis : null,
    kcalPerUnit: null,
  };
}

const sourceOr = (has: boolean, source: NumberSource | null): NumberSource | null => (has ? source : null);

/** A working copy of a product's numbers. */
export function draftFromProduct(
  p: Pick<Product, 'volumeMl' | 'massG' | 'kcalPer100' | 'kcalBasis' | 'kcalPerUnit' | 'sizeSource' | 'energySource' | 'massKind' | 'dismissedFlags' | 'checkedAt'>,
  context: LabelContext = EMPTY_CONTEXT,
): LabelDraft {
  return {
    volumeMl: p.volumeMl,
    massG: p.massG,
    kcalPer100: p.kcalPer100,
    kcalBasis: p.kcalBasis,
    kcalPerUnit: p.kcalPerUnit,
    sizeSource: p.sizeSource,
    energySource: p.energySource,
    massKind: p.massKind,
    dismissedFlags: [...(p.dismissedFlags ?? [])],
    packCount: null,
    checked: p.checkedAt !== null,
    context,
    fromCorrection: false,
  };
}

/** A working copy from the cache (values from Open Food Facts), with a live correction on top (§3.7). */
export function draftFromCache(cache: ScanCacheEntry | null | undefined, correction?: LabelCorrection | null): LabelDraft {
  const v = cacheValues(cache);
  const base: LabelDraft = {
    ...v,
    sizeSource: sourceOr(v.massG !== null || v.volumeMl !== null, 'off'),
    energySource: sourceOr(v.kcalPer100 !== null, 'off'),
    massKind: null,
    dismissedFlags: [],
    packCount: null,
    checked: false,
    context: contextOf(cache),
    fromCorrection: false,
  };
  if (!correction || correction.deletedAt !== null) return base;
  return {
    ...base,
    volumeMl: correction.volumeMl,
    massG: correction.massG,
    massKind: correction.massKind,
    kcalPer100: correction.kcalPer100,
    kcalBasis: correction.kcalBasis,
    kcalPerUnit: correction.kcalPerUnit,
    sizeSource: correction.sizeSource,
    energySource: correction.energySource,
    dismissedFlags: [...(correction.dismissedFlags ?? [])],
    packCount: correction.packCount,
    checked: correction.checkedAt !== null,
    fromCorrection: true,
  };
}

/** An empty working copy (no barcode match, typed by hand). */
export function emptyDraft(): LabelDraft {
  return draftFromCache(null);
}

/** The product fields a confirmed working copy writes. */
export function productPatchFromDraft(draft: LabelDraft, now: IsoInstant | null): Pick<
  Product,
  'volumeMl' | 'massG' | 'kcalPer100' | 'kcalBasis' | 'kcalPerUnit' | 'sizeSource' | 'energySource' | 'massKind' | 'dismissedFlags'
> & { checkedAt?: IsoInstant | null } {
  const kcalPer100 = draft.kcalPer100 !== null && draft.kcalPer100 <= 900 ? draft.kcalPer100 : null;
  const hasSize = draft.massG !== null || draft.volumeMl !== null;
  const hasEnergy = kcalPer100 !== null || draft.kcalPerUnit !== null;
  const out = {
    volumeMl: draft.volumeMl,
    massG: draft.massG,
    kcalPer100,
    kcalBasis: kcalPer100 === null ? null : (draft.kcalBasis ?? (draft.massG === null && draft.volumeMl !== null ? 'ml' : 'g')),
    kcalPerUnit: draft.kcalPerUnit !== null ? Math.round(draft.kcalPerUnit) : null,
    sizeSource: hasSize ? (draft.sizeSource ?? 'user') : null,
    energySource: hasEnergy ? (draft.energySource ?? 'user') : null,
    massKind: draft.massG === null ? null : draft.massKind,
    dismissedFlags: [...draft.dismissedFlags],
  };
  return draft.checked && now !== null ? { ...out, checkedAt: now } : out;
}

/**
 * §3.7: a correction is kept for a barcode product whose size or energy the user typed, read from
 * the label, or confirmed. `null` when there is nothing of theirs to remember.
 */
export function correctionFromProduct(
  p: Pick<Product, 'barcode' | 'volumeMl' | 'massG' | 'massKind' | 'kcalPer100' | 'kcalBasis' | 'kcalPerUnit' | 'sizeSource' | 'energySource' | 'dismissedFlags' | 'checkedAt'>,
  packCount: number | null = null,
): Omit<LabelCorrection, 'createdAt' | 'updatedAt' | 'deletedAt'> | null {
  if (p.barcode === null) return null;
  const theirs = (s: NumberSource | null) => s === 'user' || s === 'label';
  if (!theirs(p.sizeSource) && !theirs(p.energySource) && p.checkedAt === null) return null;
  return {
    id: p.barcode,
    barcode: p.barcode,
    volumeMl: p.volumeMl,
    massG: p.massG,
    massKind: p.massKind,
    kcalPer100: p.kcalPer100,
    kcalBasis: p.kcalBasis,
    kcalPerUnit: p.kcalPerUnit,
    sizeSource: p.sizeSource,
    energySource: p.energySource,
    packCount,
    dismissedFlags: [...(p.dismissedFlags ?? [])],
    checkedAt: p.checkedAt,
  };
}

/** The numbers of a correction differ from what Open Food Facts lists (the found sheet names both). */
export function correctionDiffers(correction: LabelValues, cache: ScanCacheEntry | null | undefined): boolean {
  const off = cacheValues(cache);
  return (['volumeMl', 'massG', 'kcalPer100', 'kcalPerUnit'] as const).some((k) => correction[k] !== off[k]);
}

/**
 * §5.1 migration: a value is `off` when the product's name came from Open Food Facts and the value
 * equals the cached one; otherwise `user` when it is set. A backup file carries no cache
 * (`'unknown'`): there a value of an Open Food Facts product counts as `off` when it is of a kind
 * Open Food Facts gives (a size, or energy per 100 without a per-unit figure).
 */
export function migratedSources(
  p: Pick<Product, 'source' | 'volumeMl' | 'massG' | 'kcalPer100' | 'kcalBasis' | 'kcalPerUnit'>,
  cache: ScanCacheEntry | null | undefined | 'unknown',
): { sizeSource: NumberSource | null; energySource: NumberSource | null } {
  const hasSize = p.volumeMl !== null || p.massG !== null;
  const hasEnergy = p.kcalPer100 !== null || p.kcalPerUnit !== null;
  if (cache === 'unknown') {
    const fromOff = p.source === 'off';
    return {
      sizeSource: hasSize ? (fromOff ? 'off' : 'user') : null,
      energySource: hasEnergy ? (fromOff && p.kcalPerUnit === null ? 'off' : 'user') : null,
    };
  }
  const off = cacheValues(cache);
  const fromOff = p.source === 'off' && cache?.status === 'found';
  const sizeOff = fromOff && p.volumeMl === off.volumeMl && p.massG === off.massG;
  const energyOff = fromOff && p.kcalPerUnit === null && p.kcalPer100 === off.kcalPer100 && p.kcalBasis === off.kcalBasis;
  return {
    sizeSource: hasSize ? (sizeOff ? 'off' : 'user') : null,
    energySource: hasEnergy ? (energyOff ? 'off' : 'user') : null,
  };
}
