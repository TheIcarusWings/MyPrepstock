// SPDX-License-Identifier: GPL-3.0-only
// MyPrepstock — daily needs, stock, "covered for X days", limiting resource, not-counted list
// and the gap list (architecture.md §8.1, §8.2, §8.3, §8.12).
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.

import type { EssentialStatus } from './types';
import { unitKcal } from './product';
import type {
  Batch,
  Category,
  Household,
  Id,
  LocalDate,
  NotCountedReason,
  Pet,
  PetType,
  Product,
  Readiness,
  ResourceCover,
  Settings,
} from './types';

export interface ReadinessInput {
  household: Pick<Household, 'adults' | 'children'>;
  pets: readonly Pet[];
  settings: Pick<
    Settings,
    'targetDays' | 'waterMlPerPersonPerDay' | 'kcalPerAdultPerDay' | 'kcalPerChildPerDay'
  >;
  categories: readonly Category[];
  products: readonly Product[];
  batches: readonly Batch[];
  today: LocalDate;
}

export interface DailyNeeds {
  people: number;
  waterPerDayMl: number;
  kcalPerDay: number;
  petFoodPerDayG: Partial<Record<PetType, number>>;
}

/** §8.1. Pets are expected live; tombstoned pets are ignored. */
export function dailyNeeds(
  household: Pick<Household, 'adults' | 'children'>,
  pets: readonly Pet[],
  settings: Pick<Settings, 'waterMlPerPersonPerDay' | 'kcalPerAdultPerDay' | 'kcalPerChildPerDay'>,
): DailyNeeds {
  const live = pets.filter((p) => p.deletedAt === null);
  const people = household.adults + household.children;
  const petFoodPerDayG: Partial<Record<PetType, number>> = {};
  for (const pet of live) petFoodPerDayG[pet.type] = (petFoodPerDayG[pet.type] ?? 0) + pet.foodGPerDay;
  return {
    people,
    waterPerDayMl: people * settings.waterMlPerPersonPerDay + live.reduce((s, p) => s + p.waterMlPerDay, 0),
    kcalPerDay: household.adults * settings.kcalPerAdultPerDay + household.children * settings.kcalPerChildPerDay,
    petFoodPerDayG,
  };
}

/** `floor(stock × 10 / perDay) / 10`, one decimal, never rounds up; `null` when `perDay` is 0. */
export function daysOfCover(stock: number, perDay: number): number | null {
  return perDay === 0 ? null : Math.floor((stock * 10) / perDay) / 10;
}

export function shortOf(stock: number, target: number): number {
  return Math.max(0, target - stock);
}

export function makeCover(stock: number, perDay: number, targetDays: number): ResourceCover {
  const target = perDay * targetDays;
  return {
    perDay,
    target,
    stock,
    days: daysOfCover(stock, perDay),
    short: shortOf(stock, target),
    met: stock >= target,
  };
}

/** Live, `quantity ≥ 1` and not expired. Self-filled water has no expiry date so it always counts (§8.2). */
export function isCountable(batch: Pick<Batch, 'deletedAt' | 'quantity' | 'expiryDate'>, today: LocalDate): boolean {
  return batch.deletedAt === null && batch.quantity >= 1 && (batch.expiryDate === null || batch.expiryDate >= today);
}

export interface StockTotals {
  waterMl: number;
  kcal: number;
  /** Per pet type of `petTypes` only. */
  petFoodG: Partial<Record<PetType, number>>;
  notCounted: Readiness['notCounted'];
}

/**
 * The per-product classification of §8.2–8.3 over `batches`: countable water, food and pet-food
 * stock, and the not-counted list. Shared by home readiness and bag readiness (go-bag G 3.2), so
 * both count exactly the same way. `petTypes` are the household's pet types in card order.
 */
export function classifyStock(input: {
  categories: readonly Category[];
  products: readonly Product[];
  batches: readonly Batch[];
  petTypes: readonly PetType[];
  today: LocalDate;
}): StockTotals {
  const { petTypes, today } = input;
  const categoryById = new Map<Id, Category>(input.categories.map((c) => [c.id, c]));
  const batchesOf = new Map<Id, Batch[]>();
  for (const b of input.batches) {
    if (b.deletedAt !== null || b.quantity < 1) continue;
    const list = batchesOf.get(b.productId);
    if (list) list.push(b);
    else batchesOf.set(b.productId, [b]);
  }
  const singlePetType = petTypes.length === 1;

  let waterStock = 0;
  let foodStock = 0;
  const petStock: Partial<Record<PetType, number>> = {};
  const notCounted: Readiness['notCounted'] = [];

  for (const product of input.products) {
    if (product.deletedAt !== null) continue;
    const role = categoryById.get(product.categoryId)?.role ?? 'other';
    if (role === 'other') continue;
    const batches = batchesOf.get(product.id) ?? [];
    if (batches.length === 0) continue; // placeholder: counts nowhere and is not listed

    let perUnit: number | null;
    let missing: NotCountedReason;
    if (role === 'water') {
      perUnit = product.volumeMl;
      missing = 'noVolume';
    } else if (role === 'food') {
      perUnit = unitKcal(product);
      missing = 'noKcal';
    } else {
      perUnit = product.massG;
      missing = 'noMass';
    }

    if (perUnit === null) {
      notCounted.push({ productId: product.id, role, reason: missing });
      continue;
    }
    const countable = batches.filter((b) => isCountable(b, today));
    if (countable.length === 0) {
      notCounted.push({ productId: product.id, role, reason: 'expired' });
      continue;
    }
    const units = countable.reduce((s, b) => s + b.quantity, 0);
    if (role === 'water') waterStock += units * perUnit;
    else if (role === 'food') foodStock += units * perUnit;
    else {
      const type = product.petType ?? (singlePetType ? petTypes[0] : undefined);
      if (type !== undefined && petTypes.includes(type)) petStock[type] = (petStock[type] ?? 0) + units * perUnit;
    }
  }
  return { waterMl: waterStock, kcal: foodStock, petFoodG: petStock, notCounted };
}

/** Live pets in card order. */
export function sortedLivePets(pets: readonly Pet[]): Pet[] {
  return pets.filter((p) => p.deletedAt === null).sort((a, b) => a.sortOrder - b.sortOrder || (a.id < b.id ? -1 : 1));
}

/** Distinct pet types of the live pets, in card order. */
export function petTypesOf(pets: readonly Pet[]): PetType[] {
  const types: PetType[] = [];
  for (const pet of sortedLivePets(pets)) if (!types.includes(pet.type)) types.push(pet.type);
  return types;
}

export function computeReadiness(input: ReadinessInput): Readiness {
  const { household, settings, today } = input;
  const pets = sortedLivePets(input.pets);
  const needs = dailyNeeds(household, pets, settings);
  const petTypes = petTypesOf(pets);
  const totals = classifyStock({ categories: input.categories, products: input.products, batches: input.batches, petTypes, today });
  const waterStock = totals.waterMl;
  const foodStock = totals.kcal;
  const petStock = totals.petFoodG;
  const notCounted = totals.notCounted;

  const water = makeCover(waterStock, needs.waterPerDayMl, settings.targetDays);
  const food = makeCover(foodStock, needs.kcalPerDay, settings.targetDays);
  const petFood = petTypes.map((petType) => ({
    petType,
    cover: makeCover(petStock[petType] ?? 0, needs.petFoodPerDayG[petType] ?? 0, settings.targetDays),
  }));

  let coverDays: number | null = null;
  const limiting: Readiness['limiting'] = [];
  if (water.days !== null && food.days !== null) {
    const petDays = petFood.flatMap((p) => (p.cover.days === null ? [] : [p.cover.days]));
    coverDays = Math.min(water.days, food.days, ...petDays);
    if (water.days === coverDays) limiting.push('water');
    if (food.days === coverDays) limiting.push('food');
    for (const p of petFood) if (p.cover.days === coverDays) limiting.push({ petFood: p.petType });
  }

  return { water, food, petFood, coverDays, limiting, notCounted };
}

/** The big headline number: whole days, rounded down (Q1). */
export function headlineDays(coverDays: number | null): number | null {
  return coverDays === null ? null : Math.floor(coverDays);
}

/** The row of day cells: `min(targetDays, headlineDays)`. */
export function filledDayCells(coverDays: number | null, targetDays: number): number {
  const headline = headlineDays(coverDays);
  return headline === null ? 0 : Math.min(targetDays, headline);
}

/** Meter fill, `min(1, stock / target)`; 0 for an empty target. */
export function meterFill(cover: Pick<ResourceCover, 'stock' | 'target'>): number {
  return cover.target === 0 ? 0 : Math.min(1, cover.stock / cover.target);
}

/* ------------------------------------------------------------------ */
/* Gap list (§8.12)                                                    */
/* ------------------------------------------------------------------ */

export type GapRow =
  | {
      kind: 'water';
      short: number;
      /** `ceil(short / volumeMl)` of the standard water product with the largest countable stock, if any. */
      example: { productId: Id; volumeMl: number; count: number } | null;
    }
  | { kind: 'food'; short: number; extraDays: number }
  | { kind: 'petFood'; petType: PetType; short: number }
  | { kind: 'essentials'; missing: EssentialStatus[]; met: number; total: number }
  | { kind: 'notCounted'; items: Readiness['notCounted'] };

export interface GapInput {
  readiness: Readiness;
  essentials: readonly EssentialStatus[];
  categories: readonly Category[];
  products: readonly Product[];
  batches: readonly Batch[];
  today: LocalDate;
}

export function gapList(input: GapInput): GapRow[] {
  const { readiness, essentials } = input;
  const rows: GapRow[] = [];

  if (!readiness.water.met) {
    rows.push({ kind: 'water', short: readiness.water.short, example: waterExample(input, readiness.water.short) });
  }
  if (!readiness.food.met) {
    const extraDays = Math.max(1, Math.round(readiness.food.short / readiness.food.perDay));
    rows.push({ kind: 'food', short: readiness.food.short, extraDays });
  }
  for (const p of readiness.petFood) {
    if (!p.cover.met) rows.push({ kind: 'petFood', petType: p.petType, short: p.cover.short });
  }
  // Water and food checklist lines have their own coverage rows above, so they are never listed as
  // missing essentials; the "6 of 8" progress still counts the whole checklist (§8.11).
  const missing = essentials.filter((e) => !e.met && e.item.rule.kind === 'linkedProducts');
  if (missing.length > 0) {
    const met = essentials.filter((e) => e.met).length;
    rows.push({ kind: 'essentials', missing, met, total: essentials.length });
  }
  if (readiness.notCounted.length > 0) rows.push({ kind: 'notCounted', items: readiness.notCounted });
  return rows;
}

function waterExample(input: GapInput, short: number): { productId: Id; volumeMl: number; count: number } | null {
  const waterCategories = new Set(input.categories.filter((c) => c.role === 'water').map((c) => c.id));
  let best: { productId: Id; volumeMl: number; stock: number } | null = null;
  for (const product of input.products) {
    if (product.deletedAt !== null || product.kind !== 'standard' || product.volumeMl === null) continue;
    if (!waterCategories.has(product.categoryId)) continue;
    const units = input.batches
      .filter((b) => b.productId === product.id && isCountable(b, input.today))
      .reduce((s, b) => s + b.quantity, 0);
    const stock = units * product.volumeMl;
    if (stock > 0 && (best === null || stock > best.stock)) best = { productId: product.id, volumeMl: product.volumeMl, stock };
  }
  return best === null ? null : { productId: best.productId, volumeMl: best.volumeMl, count: Math.ceil(short / best.volumeMl) };
}
