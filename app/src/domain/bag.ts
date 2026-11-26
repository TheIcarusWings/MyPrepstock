// SPDX-License-Identifier: GPL-3.0-only
// MyPrepstock — go-bags and the car kit (docs/design/go-bag.md G 3): which batches count where,
// bag needs and readiness in hours, the bags' share of home cover, the kit checklist, the weight
// estimate and the split suggestion, and the list and Dashboard scopes. Pure and integer-only.
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.

import { essentialsCounts } from './essentials';
import { classifyStock, computeReadiness, petTypesOf, sortedLivePets, type ReadinessInput } from './readiness';
import type {
  BagPeople,
  BagType,
  Batch,
  Category,
  EssentialItem,
  EssentialStatus,
  Household,
  Id,
  LiveBag,
  LocalDate,
  Location,
  Pet,
  PetType,
  Product,
  Readiness,
  Settings,
} from './types';

/* ------------------------------------------------------------------ */
/* G 3.1 Which batches count where                                     */
/* ------------------------------------------------------------------ */

/** Live and flagged as a bag. */
export function isBagLocation(loc: Location | undefined): loc is LiveBag {
  return loc !== undefined && loc.deletedAt === null && loc.isBag;
}

/**
 * Home-counted (G 1): the location is not a bag, or is a bag whose `countsTowardHome` is on. A
 * batch of an unknown or deleted location counts at home (it cannot be in a bag).
 */
export function isHomeCounted(batch: Pick<Batch, 'locationId'>, locById: ReadonlyMap<Id, Location>): boolean {
  const loc = locById.get(batch.locationId);
  return !loc || !loc.isBag || loc.deletedAt !== null || loc.countsTowardHome;
}

function byId(locations: readonly Location[]): Map<Id, Location> {
  return new Map(locations.map((l) => [l.id, l]));
}

export function homeCountedBatches<B extends Pick<Batch, 'locationId'>>(batches: readonly B[], locations: readonly Location[]): B[] {
  const locById = byId(locations);
  return batches.filter((b) => isHomeCounted(b, locById));
}

export function batchesInBag<B extends Pick<Batch, 'locationId'>>(batches: readonly B[], bagId: Id): B[] {
  return batches.filter((b) => b.locationId === bagId);
}

/** The "At home" scope: batches whose location is not a live bag (whatever `countsTowardHome`). */
export function atHomeScope<B extends Pick<Batch, 'locationId'>>(batches: readonly B[], locations: readonly Location[]): B[] {
  const locById = byId(locations);
  return batches.filter((b) => !isBagLocation(locById.get(b.locationId)));
}

/** Home readiness (G 3.1): §8.1–8.3 over the home-counted batches. The UI's only way to get it. */
export function computeHomeReadiness(input: ReadinessInput & { locations: readonly Location[] }): Readiness {
  return computeReadiness({ ...input, batches: homeCountedBatches(input.batches, input.locations) });
}

/* ------------------------------------------------------------------ */
/* G 3.7 Scopes                                                        */
/* ------------------------------------------------------------------ */

export type DashboardScope = { kind: 'home' } | { kind: 'bag'; bagId: Id };
export type ListScope = { kind: 'all' } | { kind: 'home' } | { kind: 'bag'; bagId: Id };

export function scopeBatches<B extends Pick<Batch, 'locationId'>>(
  scope: ListScope,
  batches: readonly B[],
  locations: readonly Location[],
): B[] {
  if (scope.kind === 'all') return [...batches];
  if (scope.kind === 'home') return atHomeScope(batches, locations);
  return batchesInBag(batches, scope.bagId);
}

/** Live bags in `sortOrder`, then id. */
export function liveBags(locations: readonly Location[]): LiveBag[] {
  return locations
    .filter(isBagLocation)
    .sort((a, b) => a.sortOrder - b.sortOrder || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

/** `?scope=` values: `all`, `home`, `bag:<id>`. Unknown values give `null`. */
export function parseScope(value: string | null): ListScope | null {
  if (value === 'all') return { kind: 'all' };
  if (value === 'home') return { kind: 'home' };
  if (value?.startsWith('bag:') && value.length > 4) return { kind: 'bag', bagId: value.slice(4) };
  return null;
}

export function scopeParam(scope: ListScope): string {
  return scope.kind === 'bag' ? `bag:${scope.bagId}` : scope.kind;
}

/**
 * A scope that names a bag which is gone (deleted, or no longer a bag) falls back (G 2.2): the
 * Dashboard to At home, the lists to All. With no live bag at all the lists show everything.
 */
export function validListScope(scope: ListScope, locations: readonly Location[]): ListScope {
  const bags = liveBags(locations);
  if (bags.length === 0) return { kind: 'all' };
  if (scope.kind === 'bag' && !bags.some((b) => b.id === scope.bagId)) return { kind: 'all' };
  return scope;
}

export function validDashboardScope(scope: DashboardScope, locations: readonly Location[]): DashboardScope {
  if (scope.kind === 'bag' && !liveBags(locations).some((b) => b.id === scope.bagId)) return { kind: 'home' };
  return scope;
}

/* ------------------------------------------------------------------ */
/* G 3.2 Bag needs and bag readiness                                   */
/* ------------------------------------------------------------------ */

/** The bag's people: its own counts, else the whole household (following household changes). */
export function bagPeople(bag: Pick<Location, 'people'>, household: Pick<Household, 'adults' | 'children'>): BagPeople {
  return bag.people ?? { adults: household.adults, children: household.children };
}

/** `countsTowardHome` default of a bag type (owner decision Q22). */
export function countsTowardHomeDefault(type: BagType): boolean {
  return type === 'home';
}

export type BagUnit = 'hours' | 'days';

/** Days for targets of a week or more in whole days; hours otherwise (G 3.2). */
export function bagUnit(targetHours: number): BagUnit {
  return targetHours >= 168 && targetHours % 24 === 0 ? 'days' : 'hours';
}

/** `floor(stock × 24 / perDay)`: whole hours, never rounds up; `null` when `perDay` is 0. */
export function hoursOfCover(stock: number, perDay: number): number | null {
  return perDay === 0 ? null : Math.floor((stock * 24) / perDay);
}

/** `ceil(perDay × hours / 24)`. */
export function targetFor(perDay: number, targetHours: number): number {
  return Math.ceil((perDay * targetHours) / 24);
}

export interface HoursCover {
  perDay: number;
  target: number;
  stock: number;
  hours: number | null;
  short: number;
  met: boolean;
}

export function hoursCover(stock: number, perDay: number, targetHours: number): HoursCover {
  const target = targetFor(perDay, targetHours);
  return { perDay, target, stock, hours: hoursOfCover(stock, perDay), short: Math.max(0, target - stock), met: stock >= target };
}

/** Days with one decimal, rounded down, for a bag shown in days: `floor(stock × 10 / perDay) / 10`. */
export function bagDays(stock: number, perDay: number): number | null {
  return perDay === 0 ? null : Math.floor((stock * 10) / perDay) / 10;
}

export interface BagNeeds {
  people: BagPeople;
  /** Live pets the bag is for (none unless `includePets`), in card order. */
  pets: Pet[];
  waterPerDayMl: number;
  kcalPerDay: number;
  petFoodPerDayG: Partial<Record<PetType, number>>;
}

export function bagNeeds(
  bag: Pick<Location, 'people' | 'includePets'>,
  household: Pick<Household, 'adults' | 'children'>,
  pets: readonly Pet[],
  settings: Pick<Settings, 'waterMlPerPersonPerDay' | 'kcalPerAdultPerDay' | 'kcalPerChildPerDay'>,
): BagNeeds {
  const people = bagPeople(bag, household);
  const petsIn = bag.includePets ? sortedLivePets(pets) : [];
  const petFoodPerDayG: Partial<Record<PetType, number>> = {};
  for (const pet of petsIn) petFoodPerDayG[pet.type] = (petFoodPerDayG[pet.type] ?? 0) + pet.foodGPerDay;
  return {
    people,
    pets: petsIn,
    waterPerDayMl:
      (people.adults + people.children) * settings.waterMlPerPersonPerDay + petsIn.reduce((s, p) => s + p.waterMlPerDay, 0),
    kcalPerDay: people.adults * settings.kcalPerAdultPerDay + people.children * settings.kcalPerChildPerDay,
    petFoodPerDayG,
  };
}

export type BagLimiting = 'water' | 'food' | { petFood: PetType };

export interface BagWeight {
  /** Everything packed now whose mass is known, in grams (expired items included: they weigh). */
  packedG: number;
  /** The water part of `packedG`. */
  packedWaterG: number;
  /** `packedG` with the water topped up to the bag's water target. Always ≥ `packedG`. */
  fullG: number;
  /** Products in the bag with no usable mass: left out of the sum, never guessed (G 3.6 rule 1). */
  unknownProducts: Id[];
  /** Products in the bag whose mass is known. */
  knownProducts: Id[];
  /** Owner decision (26 Nov 2026): over 10 kg per adult the bag is for. */
  suggestSplit: boolean;
  /** `fullG / adults`; `null` with no adult. */
  perAdultG: number | null;
}

export interface BagReadiness {
  bagId: Id;
  people: BagPeople;
  targetHours: number;
  unit: BagUnit;
  water: HoursCover;
  food: HoursCover;
  petFood: Array<{ petType: PetType; cover: HoursCover }>;
  coverHours: number | null;
  limiting: BagLimiting[];
  notCounted: Readiness['notCounted'];
  /** `null` when the bag's checklist is `none`. */
  kit: { statuses: EssentialStatus[]; met: number; total: number } | null;
  weight: BagWeight;
  /** No live batch in the bag. */
  isEmpty: boolean;
}

export interface BagInput {
  household: Pick<Household, 'adults' | 'children'>;
  pets: readonly Pet[];
  settings: Pick<Settings, 'waterMlPerPersonPerDay' | 'kcalPerAdultPerDay' | 'kcalPerChildPerDay'>;
  categories: readonly Category[];
  products: readonly Product[];
  batches: readonly Batch[];
  /** The active country preset's kit list (`CountryPreset.kit`). */
  kit: readonly EssentialItem[];
  today: LocalDate;
}

/** The weight threshold of the split suggestion, per adult (owner decision, 26 Nov 2026). */
export const SPLIT_KG_PER_ADULT = 10;

export function computeBagReadiness(bag: Location, input: BagInput): BagReadiness {
  const needs = bagNeeds(bag, input.household, input.pets, input.settings);
  const inBag = batchesInBag(input.batches, bag.id).filter((b) => b.deletedAt === null && b.quantity >= 1);
  // Pet food is matched to the household's pet types, as at home (§8.2), but only counts when the
  // bag includes pets.
  const householdTypes = petTypesOf(input.pets);
  const totals = classifyStock({
    categories: input.categories,
    products: input.products,
    batches: inBag,
    petTypes: householdTypes,
    today: input.today,
  });

  const water = hoursCover(totals.waterMl, needs.waterPerDayMl, bag.targetHours);
  const food = hoursCover(totals.kcal, needs.kcalPerDay, bag.targetHours);
  const petFood = bag.includePets
    ? petTypesOf(needs.pets).map((petType) => ({
        petType,
        cover: hoursCover(totals.petFoodG[petType] ?? 0, needs.petFoodPerDayG[petType] ?? 0, bag.targetHours),
      }))
    : [];

  let coverHours: number | null = null;
  const limiting: BagLimiting[] = [];
  if (water.hours !== null && food.hours !== null) {
    const petHours = petFood.flatMap((p) => (p.cover.hours === null ? [] : [p.cover.hours]));
    coverHours = Math.min(water.hours, food.hours, ...petHours);
    if (water.hours === coverHours) limiting.push('water');
    if (food.hours === coverHours) limiting.push('food');
    for (const p of petFood) if (p.cover.hours === coverHours) limiting.push({ petFood: p.petType });
  }

  // A bag only counts its own pet food when pets are included; the rest is not listed as not counted.
  const notCounted = bag.includePets ? totals.notCounted : totals.notCounted.filter((n) => n.role !== 'petFood');

  return {
    bagId: bag.id,
    people: needs.people,
    targetHours: bag.targetHours,
    unit: bagUnit(bag.targetHours),
    water,
    food,
    petFood,
    coverHours,
    limiting,
    notCounted,
    kit: bagKitStatus(bag, input.kit, input.household, input.products, input.batches),
    weight: bagWeight(bag, input, water.target),
    isEmpty: inBag.length === 0,
  };
}

/* ------------------------------------------------------------------ */
/* G 3.3 What the bags add to home                                     */
/* ------------------------------------------------------------------ */

export interface BagContribution {
  bagId: Id;
  waterMl: number;
  kcal: number;
  petFoodG: Partial<Record<PetType, number>>;
}

/** The countable stock of each live bag whose `countsTowardHome` is on (same classification). */
export function homeContribution(
  locations: readonly Location[],
  input: Pick<BagInput, 'pets' | 'categories' | 'products' | 'batches' | 'today'>,
): BagContribution[] {
  const petTypes = petTypesOf(input.pets);
  return liveBags(locations)
    .filter((bag) => bag.countsTowardHome)
    .map((bag) => {
      const totals = classifyStock({
        categories: input.categories,
        products: input.products,
        batches: batchesInBag(input.batches, bag.id),
        petTypes,
        today: input.today,
      });
      return { bagId: bag.id, waterMl: totals.waterMl, kcal: totals.kcal, petFoodG: totals.petFoodG };
    });
}

export type MeterNote = { amount: number; bags: 1; bagId: Id } | { amount: number; bags: number; bagId: null };

/**
 * "Includes 3 L in the Go-bag" (one bag contributes) or "Includes 4.5 L in 2 bags" (several); `null`
 * when the bags contribute nothing to this resource.
 */
export function meterNote(
  contributions: readonly BagContribution[],
  resource: 'water' | 'food' | { petFood: PetType },
): MeterNote | null {
  const amounts = contributions
    .map((c) => ({
      bagId: c.bagId,
      amount: resource === 'water' ? c.waterMl : resource === 'food' ? c.kcal : (c.petFoodG[resource.petFood] ?? 0),
    }))
    .filter((a) => a.amount > 0);
  if (amounts.length === 0) return null;
  const amount = amounts.reduce((s, a) => s + a.amount, 0);
  const first = amounts[0] as { bagId: Id; amount: number };
  return amounts.length === 1 ? { amount, bags: 1, bagId: first.bagId } : { amount, bags: amounts.length, bagId: null };
}

/* ------------------------------------------------------------------ */
/* G 3.5 Bag kit checklist                                             */
/* ------------------------------------------------------------------ */

/**
 * Each kit line against this bag's batches only, in kit order. Expired batches still count (as
 * §8.11). `clothes` and any other `perPerson` line are counted per person of the bag.
 */
export function bagKitStatus(
  bag: Pick<Location, 'id' | 'checklist' | 'people'>,
  kit: readonly EssentialItem[],
  household: Pick<Household, 'adults' | 'children'>,
  products: readonly Product[],
  batches: readonly Batch[],
): { statuses: EssentialStatus[]; met: number; total: number } | null {
  if (bag.checklist === 'none') return null;
  const p = bagPeople(bag, household);
  const headcount = p.adults + p.children;
  const inBag = batches.filter((b) => b.deletedAt === null && b.locationId === bag.id);
  const statuses = kit.map((item) => {
    const needed = item.base + item.perPerson * headcount;
    const ids = new Set(products.filter((pr) => pr.deletedAt === null && pr.essentialId === item.id).map((pr) => pr.id));
    const have = inBag.filter((b) => ids.has(b.productId)).reduce((s, b) => s + b.quantity, 0);
    return { item, needed, have, met: have >= needed };
  });
  return { statuses, ...essentialsCounts(statuses) };
}

/* ------------------------------------------------------------------ */
/* G 3.6 Weight estimate and the split suggestion                      */
/* ------------------------------------------------------------------ */

/**
 * Mass of what is packed: water at 1 g per ml of its volume, everything else by `massG`. A product
 * with neither is counted in `unknownProducts` and left out: nothing is guessed, and a non-water
 * product's volume is never used as a mass.
 */
export function bagWeight(
  bag: Pick<Location, 'id' | 'people'>,
  input: Pick<BagInput, 'household' | 'categories' | 'products' | 'batches'>,
  waterTarget: number,
): BagWeight {
  const roleOf = new Map(input.categories.map((c) => [c.id, c.role]));
  const productById = new Map(input.products.filter((p) => p.deletedAt === null).map((p) => [p.id, p]));
  let packedG = 0;
  let packedWaterG = 0;
  const unknown: Id[] = [];
  const known: Id[] = [];
  for (const b of input.batches) {
    if (b.deletedAt !== null || b.quantity < 1 || b.locationId !== bag.id) continue;
    const product = productById.get(b.productId);
    if (!product) continue;
    const water = roleOf.get(product.categoryId) === 'water' && product.volumeMl !== null;
    const perUnit = water ? product.volumeMl : product.massG;
    if (perUnit === null) {
      if (!unknown.includes(product.id)) unknown.push(product.id);
      continue;
    }
    if (!known.includes(product.id)) known.push(product.id);
    packedG += b.quantity * perUnit;
    if (water) packedWaterG += b.quantity * perUnit;
  }
  const fullG = packedG - packedWaterG + Math.max(packedWaterG, waterTarget);
  const people = bagPeople(bag, input.household);
  const headcount = people.adults + people.children;
  // Owner decision (26 Nov 2026): only adults carry. Never for a one-person bag (G 3.6 rule 4).
  const suggestSplit = people.adults >= 1 && headcount >= 2 && fullG > SPLIT_KG_PER_ADULT * 1000 * people.adults;
  return {
    packedG,
    packedWaterG,
    fullG,
    unknownProducts: unknown.filter((id) => !known.includes(id)),
    knownProducts: known,
    suggestSplit,
    perAdultG: people.adults >= 1 ? fullG / people.adults : null,
  };
}

/**
 * The dismissal of a split suggestion holds while this stays the same: it comes back when the
 * bag's people (also through a household change when the bag is for everyone) or its target change
 * (owner answer 1, 26 Nov 2026).
 */
export function splitSignature(bag: Pick<Location, 'people' | 'targetHours'>, household: Pick<Household, 'adults' | 'children'>): string {
  const p = bagPeople(bag, household);
  return `${p.adults}+${p.children}@${bag.targetHours}`;
}
