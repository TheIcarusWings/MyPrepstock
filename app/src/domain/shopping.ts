// SPDX-License-Identifier: GPL-3.0-only
// MyPrepstock — the shopping list (docs/design/shopping-list.md SL 5): what to buy, worked out from the
// stock every time it is shown and never stored. Water, food and pet-food gaps turned into whole packs
// of what the household stocks (SL 5.3), replacements for what is expired or due within the middle
// reminder threshold (SL 5.2), checklist and kit lines that can be bought (SL 5.4), a bag's water and
// food on request, and the user's own lines (SL 5.6). The stored rows (`shoppingItems`) only add ticks,
// "Not this trip" and pack choices. Pure: no I/O, no clock.
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.

import { atHomeScope, batchesInBag, bagKitStatus, computeBagReadiness, computeHomeReadiness, homeCountedBatches, isBagLocation, liveBags, type ListScope } from './bag';
import { addDays, daysBetween } from './dates';
import { GROUP_ORDER } from './essentialsPicker';
import { compareDue, dueInfo } from './expiry';
import { unitKcal } from './product';
import { dailyNeeds, isCountable, petTypesOf } from './readiness';
import { G_PER_LB, G_PER_OZ, ML_PER_FL_OZ, ML_PER_US_GAL, type Quantity } from './units';
import type {
  Batch,
  Category,
  CategoryRole,
  DueInfo,
  EssentialItem,
  Household,
  Id,
  IsoInstant,
  LiveBag,
  LocalDate,
  Location,
  Pet,
  PetType,
  Product,
  Settings,
  ShoppingItem,
  UnitId,
  UnitSystem,
} from './types';

/* ------------------------------------------------------------------ line ids (SL 5.1) */

export const WATER_HOME = 'water_home';
export const FOOD_HOME = 'food_home';
export const petLineId = (type: PetType): string => `pet_${type}_home`;
export const repLineId = (productId: Id): string => `rep_${productId}`;
export const essLineId = (essentialId: string): string => `ess_${essentialId}`;
export const bagWaterLineId = (bagId: Id): string => `water_${bagId}`;
export const bagFoodLineId = (bagId: Id): string => `food_${bagId}`;

/** A bag's water and food are on the list only on request (owner decision, 2 Dec 2026): the row is the request. */
export function isBagRequestId(id: string): boolean {
  return (id.startsWith('water_') || id.startsWith('food_')) && id !== WATER_HOME && id !== FOOD_HOME;
}

/** The bag a request line belongs to, or `null`. */
export function bagOfRequestId(id: string): Id | null {
  if (!isBagRequestId(id)) return null;
  return id.slice(id.indexOf('_') + 1);
}

/* ------------------------------------------------------------------ the shapes */

export type LineResource = 'water' | 'food' | 'petFood';
export type ShoppingSection = 'yours' | 'reach' | 'replace' | 'essentials' | 'bag';

/** One way to buy a gap: whole units of a product the household stocks (SL 5.3). */
export interface PackOption {
  productId: Id;
  /** ml, kcal or g in one unit of the product. */
  perUnit: number;
  /** `ceil(toBuy / perUnit)`: whole packs, never fewer than needed. */
  count: number;
  /** Countable stock of the product in the resource's unit (the ranking). */
  stock: number;
}

export interface GapInfo {
  resource: LineResource;
  petType: PetType | null;
  /** `null` for the home gap; the bag of a requested bag line. */
  bagId: Id | null;
  perDay: number;
  target: number;
  stock: number;
  /** The gap before the replacement credit. */
  short: number;
  /** What is left to buy once replacements already on the list are counted (SL 5.3 credit). */
  toBuy: number;
  /** The candidates, best first. Empty: no candidate (the plain amount). */
  options: PackOption[];
  /** The option the line shows; `null` for the plain amount ("Any", or no candidate). */
  chosen: PackOption | null;
  /** "Any water / food" was chosen. */
  any: boolean;
}

export interface ReplacementInfo {
  /** Units due (expired or within the horizon) in the scope. */
  dueUnits: number;
  expiredUnits: number;
  /** Units added since the oldest due batch came within the horizon. */
  addedSince: number;
  /** The most urgent due batch: the sub-line ("Expired 24 days ago"). */
  urgent: DueInfo;
  /** Bag of the most urgent batch, or `null`. */
  urgentBagId: Id | null;
  /** The expired due batches, oldest first (removed on "Add what you bought", SL 8). */
  expiredBatchIds: Id[];
}

export type EssentialReason = 'checklist' | 'checklistBoth' | 'toPack';

export interface ShoppingLine {
  id: string;
  kind: 'gap' | 'replace' | 'essential' | 'manual' | 'product';
  section: ShoppingSection;
  /** Section `bag`: the bag; a gap line: its bag (`null` at home). */
  bagId: Id | null;
  productId: Id | null;
  essential: EssentialItem | null;
  /** A manual line's text. Product names are looked up by the caller; essentials are translated. */
  name: string | null;
  /** The aisle (SL 7). */
  categoryId: Id;
  /** Whole units to buy, or `null` for a plain amount or a line with no amount. */
  count: number | null;
  /** A plain amount, rounded up (SL 5.3): ml, kcal or g. */
  plain: { resource: LineResource; amount: number } | null;
  gap: GapInfo | null;
  rep: ReplacementInfo | null;
  essentialReason: EssentialReason | null;
  /** `checklistBoth`: the bag that is short too. */
  essentialBagId: Id | null;
  /** The stored row of this line, if any. */
  row: ShoppingItem | null;
  /** `product` rows folded into this `rep_` line (SL 5.6). */
  foldedRowIds: Id[];
  /** `product` line: the batch it replaces (added from Expiring). */
  replacesBatchId: Id | null;
  checked: boolean;
  leftOut: boolean;
}

export interface ShoppingInput {
  household: Pick<Household, 'adults' | 'children'>;
  pets: readonly Pet[];
  settings: Pick<
    Settings,
    | 'targetDays'
    | 'waterMlPerPersonPerDay'
    | 'kcalPerAdultPerDay'
    | 'kcalPerChildPerDay'
    | 'alertThresholds'
    | 'waterRotationMonths'
  >;
  categories: readonly Category[];
  locations: readonly Location[];
  products: readonly Product[];
  batches: readonly Batch[];
  /** The preset's home checklist and kit list. */
  essentials: readonly EssentialItem[];
  kit: readonly EssentialItem[];
  /** Live `add` stock events, with the local date they happened on. */
  addEvents: ReadonlyArray<{ productId: Id; quantityDelta: number; date: LocalDate }>;
  /** Live `shoppingItems` rows. */
  items: readonly ShoppingItem[];
  scope: ListScope;
  today: LocalDate;
}

export interface ShoppingResult {
  lines: ShoppingLine[];
  /** Checklist and kit lines that are short but are prepared rather than bought (SL 5.4 footer). */
  notToBuy: EssentialItem[];
  /** No live batch at all: the starter list (SL 6, artboard 142). */
  starter: boolean;
  /** The replacement horizon in days (the middle reminder threshold). */
  horizon: number;
}

/* ------------------------------------------------------------------ helpers */

const byId = <T extends { id: Id }>(rows: readonly T[]): Map<Id, T> => new Map(rows.map((r) => [r.id, r]));
const cmpId = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

const liveRows = <T extends { deletedAt: string | null }>(rows: readonly T[]): T[] => rows.filter((r) => r.deletedAt === null);

/** The first live category of a role, by `sortOrder` (the aisle of plain water, food and pet food). */
function categoryOfRole(categories: readonly Category[], role: CategoryRole): Category | undefined {
  return [...categories]
    .filter((c) => c.deletedAt === null && c.role === role)
    .sort((a, b) => a.sortOrder - b.sortOrder || cmpId(a.id, b.id))[0];
}

/** Tools & other, or the last live category when it is gone. */
function fallbackCategory(categories: readonly Category[]): Id {
  const live = categories.filter((c) => c.deletedAt === null);
  if (live.some((c) => c.id === 'cat_tools_other')) return 'cat_tools_other';
  const last = [...live].sort((a, b) => b.sortOrder - a.sortOrder || cmpId(a.id, b.id))[0];
  return last?.id ?? 'cat_tools_other';
}

/** One unit of a product in the resource's unit, or `null` when unknown (SL 5.3 `perUnit`). */
export function perUnitOf(product: Pick<Product, 'volumeMl' | 'massG' | 'kcalPerUnit' | 'kcalPer100' | 'kcalBasis'>, resource: LineResource): number | null {
  if (resource === 'water') return product.volumeMl;
  if (resource === 'food') return unitKcal(product);
  return product.massG;
}

/**
 * SL 5.3: a plain amount rounded up, never half-up, to the precision of §5.1: litres and kilograms to
 * one decimal, below 1 L or 1 kg to 10 ml or 10 g, kcal to the integer.
 */
export function ceilPlain(resource: LineResource, amount: number): number {
  const a = Math.max(0, amount);
  if (resource === 'food') return Math.ceil(a - 1e-9);
  if (a >= 1000) return Math.ceil(a / 100 - 1e-9) * 100;
  return Math.ceil(a / 10 - 1e-9) * 10;
}

const ceilTo = (value: number, decimals: number): number => {
  const f = 10 ** decimals;
  return Math.ceil(value * f - 1e-9) / f;
};

/** The display parts of a volume to buy: like `volumeParts`, but rounded up (SL 5.3). */
export function ceilVolumeParts(ml: number, system: UnitSystem): Quantity {
  if (system === 'metric') {
    if (ml < 1000) return { value: Math.ceil(ml / 10 - 1e-9) * 10, unit: 'ml' };
    return { value: ceilTo(ml / 1000, 1), unit: 'L' };
  }
  if (ml < 1000) return { value: ceilTo(ml / ML_PER_FL_OZ, 1), unit: 'fl oz' };
  return { value: ceilTo(ml / ML_PER_US_GAL, 1), unit: 'gal' };
}

/** The display parts of a mass to buy, rounded up. */
export function ceilMassParts(g: number, system: UnitSystem): Quantity {
  if (system === 'metric') {
    if (g < 1000) return { value: Math.ceil(g / 10 - 1e-9) * 10, unit: 'g' };
    return { value: ceilTo(g / 1000, 1), unit: 'kg' };
  }
  if (g < 1000) return { value: ceilTo(g / G_PER_OZ, 1), unit: 'oz' };
  return { value: ceilTo(g / G_PER_LB, 1), unit: 'lb' };
}

/** `count` is capped at 999 for display ("999+", SL 5.3). */
export const COUNT_CAP = 999;

/* ------------------------------------------------------------------ SL 5.2 replacements */

interface Replacement {
  productId: Id;
  need: number;
  info: ReplacementInfo;
}

/**
 * SL 5.2 for one product over `batches` (already in scope): the due batches (expired or within the
 * horizon, not snoozed), and what was added since the oldest of them came within the horizon.
 */
function replacementOf(
  product: Product,
  batches: readonly Batch[],
  addedOn: (productId: Id, from: LocalDate) => number,
  input: Pick<ShoppingInput, 'settings' | 'today' | 'locations'>,
  horizon: number,
): Replacement | null {
  const due: Array<{ batch: Batch; info: DueInfo }> = [];
  for (const b of batches) {
    if (b.productId !== product.id || b.deletedAt !== null || b.quantity < 1) continue;
    const info = dueInfo(b, product, input.settings, input.today);
    if (info.snoozed || info.daysLeft === null) continue;
    if (info.bucket === 'expired' || info.bucket === 'd7' || info.bucket === 'd30') due.push({ batch: b, info });
  }
  if (due.length === 0) return null;
  due.sort((a, b) => compareDue(a.info, b.info));
  const first = due[0] as { batch: Batch; info: DueInfo };
  const dueUnits = due.reduce((s, d) => s + d.batch.quantity, 0);
  const expired = due.filter((d) => (d.info.daysLeft as number) < 0);
  const expiredUnits = expired.reduce((s, d) => s + d.batch.quantity, 0);
  const entry = addDays(first.info.dueDate as LocalDate, -horizon);
  const addedSince = addedOn(product.id, entry);
  const need = Math.max(0, dueUnits - addedSince);
  const loc = input.locations.find((l) => l.id === first.batch.locationId);
  return {
    productId: product.id,
    need,
    info: {
      dueUnits,
      expiredUnits,
      addedSince,
      urgent: first.info,
      urgentBagId: isBagLocation(loc) ? loc.id : null,
      expiredBatchIds: expired.map((d) => d.batch.id),
    },
  };
}

/**
 * SL 8: the batches "Add what you bought" takes out of stock for a replacement: every live, unsnoozed
 * batch of the product that has expired, except `keep` (the batches the add itself wrote).
 */
export function expiredDueBatches(
  product: Pick<Product, 'id' | 'kind'>,
  batches: readonly Batch[],
  settings: Pick<Settings, 'alertThresholds' | 'waterRotationMonths'>,
  today: LocalDate,
  keep: ReadonlySet<Id> = new Set(),
): Batch[] {
  if (product.kind !== 'standard') return [];
  return batches
    .filter((b) => b.productId === product.id && b.deletedAt === null && b.quantity >= 1 && !keep.has(b.id))
    .filter((b) => {
      const info = dueInfo(b, product, settings, today);
      return !info.snoozed && info.daysLeft !== null && info.daysLeft < 0;
    })
    .sort((a, b) => cmpId(a.expiryDate ?? '', b.expiryDate ?? '') || cmpId(a.id, b.id));
}

/* ------------------------------------------------------------------ SL 5.3 gaps */

/** Candidates of a role, ranked by countable stock, then later `updatedAt`, then lower id. */
function candidatesFor(
  resource: LineResource,
  petType: PetType | null,
  input: Pick<ShoppingInput, 'categories' | 'products' | 'batches' | 'today' | 'pets'>,
): Array<{ product: Product; perUnit: number; stock: number }> {
  const roles = new Map(input.categories.filter((c) => c.deletedAt === null).map((c) => [c.id, c.role]));
  const role: CategoryRole = resource;
  const petTypes = petTypesOf(input.pets);
  const out: Array<{ product: Product; perUnit: number; stock: number }> = [];
  for (const p of input.products) {
    if (p.deletedAt !== null || p.kind !== 'standard' || roles.get(p.categoryId) !== role) continue;
    if (resource === 'petFood') {
      const type = p.petType ?? (petTypes.length === 1 ? petTypes[0] : undefined);
      if (type !== petType) continue;
    }
    const perUnit = perUnitOf(p, resource);
    if (perUnit === null || perUnit <= 0) continue;
    const units = input.batches
      .filter((b) => b.productId === p.id && isCountable(b, input.today))
      .reduce((s, b) => s + b.quantity, 0);
    out.push({ product: p, perUnit, stock: units * perUnit });
  }
  return out.sort(
    (a, b) =>
      b.stock - a.stock ||
      (a.product.updatedAt === b.product.updatedAt ? 0 : a.product.updatedAt > b.product.updatedAt ? -1 : 1) ||
      cmpId(a.product.id, b.product.id),
  );
}

function gapLine(args: {
  id: string;
  resource: LineResource;
  petType: PetType | null;
  bagId: Id | null;
  cover: { perDay: number; target: number; stock: number; short: number };
  credit: number;
  row: ShoppingItem | null;
  input: ShoppingInput;
}): ShoppingLine | null {
  const { id, resource, petType, bagId, cover, credit, row, input } = args;
  const toBuy = Math.max(0, cover.short - credit);
  if (toBuy <= 0) return null;
  const ranked = candidatesFor(resource, petType, input);
  const options: PackOption[] = ranked.map((c) => ({
    productId: c.product.id,
    perUnit: c.perUnit,
    count: Math.ceil(toBuy / c.perUnit - 1e-9),
    stock: c.stock,
  }));
  const any = row?.anyProduct === 1;
  const saved = row?.productId ? options.find((o) => o.productId === row.productId) : undefined;
  const chosen = any ? null : (saved ?? options[0] ?? null);
  const roleCategory = categoryOfRole(input.categories, resource === 'petFood' ? 'petFood' : resource);
  const product = chosen ? input.products.find((p) => p.id === chosen.productId) : undefined;
  return {
    id,
    kind: 'gap',
    section: bagId === null ? 'reach' : 'bag',
    bagId,
    productId: chosen?.productId ?? null,
    essential: null,
    name: null,
    categoryId: product?.categoryId ?? roleCategory?.id ?? fallbackCategory(input.categories),
    count: chosen ? chosen.count : null,
    plain: chosen ? null : { resource, amount: ceilPlain(resource, toBuy) },
    gap: { resource, petType, bagId, perDay: cover.perDay, target: cover.target, stock: cover.stock, short: cover.short, toBuy, options, chosen, any },
    rep: null,
    essentialReason: null,
    essentialBagId: null,
    row,
    foldedRowIds: [],
    replacesBatchId: null,
    checked: row?.checkedAt != null,
    leftOut: row?.leftOut === 1,
  };
}

/* ------------------------------------------------------------------ the list */

export function shoppingLines(input: ShoppingInput): ShoppingResult {
  const { scope, today } = input;
  const horizon = input.settings.alertThresholds[1].days;
  const products = liveRows(input.products);
  const productById = byId(products);
  const liveBatches = input.batches.filter((b) => b.deletedAt === null && b.quantity >= 1);
  const rows = liveRows(input.items);
  const rowById = byId(rows);
  const bags = liveBags(input.locations);
  const lines: ShoppingLine[] = [];

  // What was added per product per day, for `addedSince` (SL 5.2).
  const adds = new Map<Id, Array<{ date: LocalDate; delta: number }>>();
  for (const e of input.addEvents) {
    const list = adds.get(e.productId);
    if (list) list.push({ date: e.date, delta: e.quantityDelta });
    else adds.set(e.productId, [{ date: e.date, delta: e.quantityDelta }]);
  }
  const addedOn = (productId: Id, from: LocalDate): number =>
    (adds.get(productId) ?? []).filter((a) => a.date >= from).reduce((s, a) => s + Math.max(0, a.delta), 0);

  /* ---------------------------------------------------------------- SL 5.2 replacements */
  const scoped = scope.kind === 'all' ? liveBatches : scope.kind === 'home' ? atHomeScope(liveBatches, input.locations) : batchesInBag(liveBatches, scope.bagId);
  const homeCounted = homeCountedBatches(liveBatches, input.locations);
  const repLines = new Map<Id, ShoppingLine>();
  for (const p of products) {
    if (p.kind !== 'standard') continue;
    const r = replacementOf(p, scoped, addedOn, input, horizon);
    if (!r || r.need <= 0) continue;
    const id = repLineId(p.id);
    const row = rowById.get(id) ?? null;
    const line: ShoppingLine = {
      id,
      kind: 'replace',
      section: 'replace',
      bagId: null,
      productId: p.id,
      essential: null,
      name: null,
      categoryId: p.categoryId,
      count: r.need,
      plain: null,
      gap: null,
      rep: r.info,
      essentialReason: null,
      essentialBagId: null,
      row,
      foldedRowIds: [],
      replacesBatchId: null,
      checked: row?.checkedAt != null,
      leftOut: row?.leftOut === 1,
    };
    repLines.set(p.id, line);
  }

  /* ---------------------------------------------------------------- SL 5.3 home gaps */
  if (scope.kind !== 'bag') {
    const home = computeHomeReadiness({ ...input, batches: liveBatches, today });
    // The credit: an expired, home-counted batch already on the list as a replacement closes that much.
    const credit: Record<LineResource, number> & { pets: Partial<Record<PetType, number>> } = { water: 0, food: 0, petFood: 0, pets: {} };
    const roles = new Map(input.categories.map((c) => [c.id, c.role]));
    const petTypes = petTypesOf(input.pets);
    for (const p of products) {
      if (p.kind !== 'standard') continue;
      const role = roles.get(p.categoryId);
      if (role !== 'water' && role !== 'food' && role !== 'petFood') continue;
      const r = replacementOf(p, homeCounted, addedOn, input, horizon);
      if (!r || r.need <= 0) continue;
      const expiredNeed = Math.max(0, r.info.expiredUnits - r.info.addedSince);
      const per = perUnitOf(p, role);
      if (!per || expiredNeed === 0) continue;
      if (role === 'petFood') {
        const type = p.petType ?? (petTypes.length === 1 ? petTypes[0] : undefined);
        if (type) credit.pets[type] = (credit.pets[type] ?? 0) + expiredNeed * per;
      } else credit[role] += expiredNeed * per;
    }
    const water = gapLine({ id: WATER_HOME, resource: 'water', petType: null, bagId: null, cover: home.water, credit: credit.water, row: rowById.get(WATER_HOME) ?? null, input: { ...input, batches: liveBatches } });
    if (water) lines.push(water);
    const food = gapLine({ id: FOOD_HOME, resource: 'food', petType: null, bagId: null, cover: home.food, credit: credit.food, row: rowById.get(FOOD_HOME) ?? null, input: { ...input, batches: liveBatches } });
    if (food) lines.push(food);
    for (const pf of home.petFood) {
      // A pet type with no daily amount gives no line.
      if (pf.cover.perDay === 0) continue;
      const id = petLineId(pf.petType);
      const line = gapLine({ id, resource: 'petFood', petType: pf.petType, bagId: null, cover: pf.cover, credit: credit.pets[pf.petType] ?? 0, row: rowById.get(id) ?? null, input: { ...input, batches: liveBatches } });
      if (line) lines.push(line);
    }
  }

  /* ---------------------------------------------------------------- a bag's water and food, on request */
  for (const bag of bags) {
    if (scope.kind === 'home' || (scope.kind === 'bag' && scope.bagId !== bag.id)) continue;
    const waterRow = rowById.get(bagWaterLineId(bag.id));
    const foodRow = rowById.get(bagFoodLineId(bag.id));
    if (!waterRow && !foodRow) continue;
    const readiness = computeBagReadiness(bag, { ...input, batches: liveBatches, kit: [], today });
    const asCover = (c: { perDay: number; target: number; stock: number; short: number }) => c;
    if (waterRow) {
      const line = gapLine({ id: waterRow.id, resource: 'water', petType: null, bagId: bag.id, cover: asCover(readiness.water), credit: 0, row: waterRow, input: { ...input, batches: liveBatches } });
      if (line) lines.push(line);
    }
    if (foodRow) {
      const line = gapLine({ id: foodRow.id, resource: 'food', petType: null, bagId: bag.id, cover: asCover(readiness.food), credit: 0, row: foodRow, input: { ...input, batches: liveBatches } });
      if (line) lines.push(line);
    }
  }

  /* ---------------------------------------------------------------- SL 5.4 checklist and kit lines */
  const people = input.household.adults + input.household.children;
  const homeLinked = new Set(input.essentials.filter((e) => e.rule.kind === 'linkedProducts').map((e) => e.id));
  const kitBags = bags.filter((b) => b.checklist === 'preset' && input.kit.length > 0);
  const kitStatus = new Map<Id, ReturnType<typeof bagKitStatus>>();
  for (const bag of kitBags) kitStatus.set(bag.id, bagKitStatus(bag, input.kit, input.household, products, liveBatches));
  const order: EssentialItem[] = [];
  for (const e of [...input.essentials, ...input.kit]) {
    if (e.rule.kind !== 'linkedProducts' || order.some((o) => o.id === e.id)) continue;
    order.push(e);
  }
  const notToBuy: EssentialItem[] = [];
  const linkedUnits = (essentialId: string, batches: readonly Batch[]): number => {
    const ids = new Set(products.filter((p) => p.essentialId === essentialId).map((p) => p.id));
    return batches.filter((b) => ids.has(b.productId)).reduce((s, b) => s + b.quantity, 0);
  };
  for (const e of order) {
    const nh = homeLinked.has(e.id) ? e.base + e.perPerson * people : 0;
    const homeShort = nh > 0 && linkedUnits(e.id, homeCounted) < nh;
    let nb = 0;
    const shortBags: LiveBag[] = [];
    for (const bag of kitBags) {
      const st = kitStatus.get(bag.id)?.statuses.find((s) => s.item.id === e.id);
      if (!st) continue;
      nb += st.needed;
      if (!st.met) shortBags.push(bag);
    }
    if (!homeShort && shortBags.length === 0) continue;
    if (!e.shop) {
      notToBuy.push(e);
      continue;
    }
    const t = linkedUnits(e.id, liveBatches);
    const count = Math.max(0, Math.max(nh, nb) - t);
    // "One at home, bag short": packing the one at home is the kit list's job, not a purchase.
    if (count === 0) continue;
    if (scope.kind === 'home' && !homeShort) continue;
    if (scope.kind === 'bag' && !shortBags.some((b) => b.id === scope.bagId)) continue;
    const id = essLineId(e.id);
    const row = rowById.get(id) ?? null;
    const firstBag = shortBags[0] ?? null;
    const inBagScope = scope.kind === 'bag';
    lines.push({
      id,
      kind: 'essential',
      section: homeShort && !inBagScope ? 'essentials' : 'bag',
      bagId: homeShort && !inBagScope ? null : inBagScope ? scope.bagId : (firstBag?.id ?? null),
      productId: null,
      essential: e,
      name: null,
      categoryId: e.categoryId,
      count,
      plain: null,
      gap: null,
      rep: null,
      essentialReason: homeShort ? (firstBag ? 'checklistBoth' : 'checklist') : 'toPack',
      essentialBagId: homeShort ? (firstBag?.id ?? null) : null,
      row,
      foldedRowIds: [],
      replacesBatchId: null,
      checked: row?.checkedAt != null,
      leftOut: row?.leftOut === 1,
    });
  }

  /* ---------------------------------------------------------------- SL 5.6 the user's own lines */
  const own = rows.filter((r) => r.kind === 'manual' || r.kind === 'product').sort((a, b) => cmpId(a.createdAt, b.createdAt) || cmpId(a.id, b.id));
  const fallback = fallbackCategory(input.categories);
  const liveCategories = new Set(input.categories.filter((c) => c.deletedAt === null).map((c) => c.id));
  for (const r of own) {
    if (r.kind === 'product') {
      const p = r.productId ? productById.get(r.productId) : undefined;
      if (!p) continue;
      const rep = repLines.get(p.id);
      if (rep) {
        // Folded into the replacement: the larger amount wins, nothing is listed twice.
        rep.count = Math.max(rep.count ?? 0, r.quantity ?? 0);
        rep.foldedRowIds.push(r.id);
        if (r.checkedAt !== null) rep.checked = true;
        continue;
      }
      lines.push({
        id: r.id,
        kind: 'product',
        section: 'yours',
        bagId: null,
        productId: p.id,
        essential: null,
        name: null,
        categoryId: p.categoryId,
        count: r.quantity,
        plain: null,
        gap: null,
        rep: null,
        essentialReason: null,
        essentialBagId: null,
        row: r,
        foldedRowIds: [],
        replacesBatchId: r.replacesBatchId,
        checked: r.checkedAt !== null,
        leftOut: false,
      });
      continue;
    }
    lines.push({
      id: r.id,
      kind: 'manual',
      section: 'yours',
      bagId: null,
      productId: null,
      essential: null,
      name: r.name,
      categoryId: r.categoryId !== null && liveCategories.has(r.categoryId) ? r.categoryId : fallback,
      count: r.quantity,
      plain: null,
      gap: null,
      rep: null,
      essentialReason: null,
      essentialBagId: null,
      row: r,
      foldedRowIds: [],
      replacesBatchId: null,
      checked: r.checkedAt !== null,
      leftOut: false,
    });
  }
  lines.push(...repLines.values());

  return {
    lines: planOrder(lines, { bags, essentials: order }),
    notToBuy,
    starter: liveBatches.length === 0,
    horizon,
  };
}

/* ------------------------------------------------------------------ SL 5.7 order and counts */

const SECTION_ORDER: readonly ShoppingSection[] = ['yours', 'reach', 'replace', 'essentials', 'bag'];
const RESOURCE_ORDER: Record<LineResource, number> = { water: 0, food: 1, petFood: 2 };

/**
 * Plan order (artboard 133): Added by you (oldest first) · To reach N days (water, food, pet food) ·
 * Replace (most urgent first) · Essentials (picker group order) · one section per bag in `sortOrder`.
 * Ticked and left-out lines keep their place here; the screen moves them to "In the basket" and
 * "Left out".
 */
export function planOrder(
  lines: readonly ShoppingLine[],
  ctx: { bags: readonly LiveBag[]; essentials: readonly EssentialItem[] },
): ShoppingLine[] {
  const bagRank = new Map(ctx.bags.map((b, i) => [b.id, i]));
  const essRank = (e: EssentialItem | null): number => {
    if (!e) return 0;
    const g = GROUP_ORDER.indexOf(e.group);
    return g * 1000 + ctx.essentials.findIndex((x) => x.id === e.id);
  };
  const ownIndex = new Map(lines.filter((l) => l.section === 'yours').map((l, i) => [l.id, i]));
  return [...lines].sort((a, b) => {
    const s = SECTION_ORDER.indexOf(a.section) - SECTION_ORDER.indexOf(b.section);
    if (s !== 0) return s;
    switch (a.section) {
      case 'yours':
        return (ownIndex.get(a.id) ?? 0) - (ownIndex.get(b.id) ?? 0);
      case 'reach':
        return gapRank(a) - gapRank(b) || cmpId(a.id, b.id);
      case 'replace':
        return compareDue((a.rep as ReplacementInfo).urgent, (b.rep as ReplacementInfo).urgent) || cmpId(a.id, b.id);
      case 'essentials':
        return essRank(a.essential) - essRank(b.essential);
      case 'bag': {
        const r = (bagRank.get(a.bagId ?? '') ?? 99) - (bagRank.get(b.bagId ?? '') ?? 99);
        if (r !== 0) return r;
        const ga = a.kind === 'gap' ? 0 : 1;
        const gb = b.kind === 'gap' ? 0 : 1;
        return ga - gb || gapRank(a) - gapRank(b) || essRank(a.essential) - essRank(b.essential);
      }
    }
  });
}

function gapRank(l: ShoppingLine): number {
  if (!l.gap) return 0;
  return RESOURCE_ORDER[l.gap.resource] * 10 + (l.gap.petType === 'dog' ? 0 : l.gap.petType === 'cat' ? 1 : 2);
}

/** "N to buy": lines that are neither ticked nor left out (SL 5.7). */
export function toBuyCount(lines: readonly ShoppingLine[]): number {
  return lines.filter((l) => !l.checked && !l.leftOut).length;
}

/** Ticked lines ("in the basket"), not left out. */
export function basketCount(lines: readonly ShoppingLine[]): number {
  return lines.filter((l) => l.checked && !l.leftOut).length;
}

/** SL 7: by aisle (category `sortOrder`), then by name in the app language. Left-out lines are not shown. */
export function shopOrder(
  lines: readonly ShoppingLine[],
  categories: readonly Category[],
  nameOf: (line: ShoppingLine) => string,
  locale?: string,
): Array<{ categoryId: Id; lines: ShoppingLine[] }> {
  const rank = new Map(categories.map((c) => [c.id, c.sortOrder]));
  const groups = new Map<Id, ShoppingLine[]>();
  for (const l of lines) {
    if (l.leftOut) continue;
    const list = groups.get(l.categoryId);
    if (list) list.push(l);
    else groups.set(l.categoryId, [l]);
  }
  return [...groups.entries()]
    .sort(([a], [b]) => (rank.get(a) ?? 999) - (rank.get(b) ?? 999) || cmpId(a, b))
    .map(([categoryId, list]) => ({
      categoryId,
      lines: list.sort((a, b) => nameOf(a).localeCompare(nameOf(b), locale) || cmpId(a.id, b.id)),
    }));
}

/* ------------------------------------------------------------------ SL 9.1 clean-up */

/** 24 hours: a device whose date is a day behind must not delete a tick another device just made. */
export const STALE_AFTER_MS = 24 * 60 * 60 * 1000;

/**
 * SL 9.1 clean-up, when the list opens and on resume: `auto` rows whose line is not generated now
 * (scope All) and whose `updatedAt` is more than 24 hours old; `product` rows whose product is gone.
 */
export function staleRows(
  items: readonly ShoppingItem[],
  generatedIds: ReadonlySet<string>,
  liveProductIds: ReadonlySet<Id>,
  now: IsoInstant,
): ShoppingItem[] {
  const t = Date.parse(now);
  return items.filter((r) => {
    if (r.deletedAt !== null) return false;
    if (r.kind === 'product') return r.productId === null || !liveProductIds.has(r.productId);
    if (r.kind !== 'auto') return false;
    if (generatedIds.has(r.id)) return false;
    return t - Date.parse(r.updatedAt) > STALE_AFTER_MS;
  });
}

/** An `auto` row that carries nothing (no tick, not left out, no pack choice) is tombstoned (SL 9.1). */
export function carriesNothing(r: Pick<ShoppingItem, 'id' | 'kind' | 'checkedAt' | 'leftOut' | 'productId' | 'anyProduct'>): boolean {
  if (r.kind !== 'auto' || isBagRequestId(r.id)) return false;
  return r.checkedAt === null && r.leftOut === 0 && r.productId === null && r.anyProduct === 0;
}

/** The days until (or since, negative) a due date: the sub-line of a replacement. */
export function daysFromToday(today: LocalDate, date: LocalDate): number {
  return daysBetween(today, date);
}

/** The scope a stored string names (`all`, `home`, `bag:<id>`), as the lists read it. */
export type { ListScope };

/** Daily needs for the starter list's arithmetic line ("3 people × 3 L + 1 dog × 1 L, for 7 days"). */
export { dailyNeeds };

/** The product a gap or replacement line names, if it is live. */
export function lineProduct(line: Pick<ShoppingLine, 'productId'>, products: readonly Product[]): Product | undefined {
  return line.productId ? products.find((p) => p.id === line.productId && p.deletedAt === null) : undefined;
}

/** Which unit a line counts in: its product's, or its checklist line's. */
export function lineUnit(line: ShoppingLine, products: readonly Product[]): { unit: UnitId; unitLabel: string | null } | null {
  const p = lineProduct(line, products);
  if (p) return { unit: p.unit, unitLabel: p.unitLabel };
  if (line.essential) return { unit: line.essential.unit, unitLabel: null };
  return null;
}
