// SPDX-License-Identifier: GPL-3.0-only
// The numbers of the item detail screen, computed from live rows with `domain/` (docs/architecture.md
// 8.2, 8.4, 8.5). No React, no formatting: the components turn these into text.
import { distinctDueDates, dueInfo } from '../../../domain/expiry';
import { missingPiece, unitKcal, type MissingDetail } from '../../../domain/product';
import { dailyNeeds, daysOfCover, isCountable } from '../../../domain/readiness';
import { planUse } from '../../../domain/stock';
import type {
  Batch,
  Category,
  CategoryRole,
  DueInfo,
  ExpiryPrecision,
  Household,
  LocalDate,
  Pet,
  PetType,
  Product,
  Settings,
  UsePlanLine,
} from '../../../domain/types';

export interface BatchRow {
  batch: Batch;
  due: DueInfo;
  /** Units × per-unit amount of the role (ml, kcal or g); `null` when the role has none. */
  amount: number | null;
}

export interface Earliest {
  date: LocalDate;
  kind: 'expiry' | 'refill';
  precision: ExpiryPrecision;
}

export interface ItemModel {
  product: Product;
  category: Category;
  role: CategoryRole;
  /** Live batches, oldest first (`useOrder`, §8.5). */
  rows: BatchRow[];
  /** Units in stock, every live batch. */
  total: number;
  /** ml, kcal or g of one unit for the role; `null` for `other` or when the product lacks it. */
  perUnit: number | null;
  /** Amount that counts toward cover (§8.2: not expired); `null` when `perUnit` is `null`. */
  counted: number | null;
  /** Days of cover of this product alone; `null` when the daily need is 0 or there is no amount. */
  days: number | null;
  earliest: Earliest | null;
  /** What to add so the product counts (§8.10): the size when only kcal per 100 g/ml is known. */
  missing: MissingDetail | null;
  /** Distinct due dates of the live batches (label-check.md §6.4): "first of 3 dates". */
  dates: number;
}

export interface ItemModelInput {
  product: Product;
  /** Live batches of the product, oldest first. */
  order: readonly Batch[];
  category: Category;
  settings: Settings;
  household: Household;
  pets: readonly Pet[];
  today: LocalDate;
}

/** ml, kcal or g of one unit, by the category role (§8.2). */
export function perUnitOf(product: Product, role: CategoryRole): number | null {
  switch (role) {
    case 'water':
      return product.volumeMl;
    case 'food':
      return unitKcal(product);
    case 'petFood':
      return product.massG;
    case 'other':
      return null;
  }
}

function petTypeOf(product: Product, pets: readonly Pet[]): PetType | null {
  if (product.petType !== null) return product.petType;
  const types = [...new Set(pets.filter((p) => p.deletedAt === null).map((p) => p.type))];
  return types.length === 1 ? (types[0] as PetType) : null;
}

export function buildItemModel(input: ItemModelInput): ItemModel {
  const { product, order, category, settings, household, pets, today } = input;
  const role = category.role;
  const perUnit = perUnitOf(product, role);
  const rows: BatchRow[] = order.map((batch) => ({
    batch,
    due: dueInfo(batch, product, settings, today),
    amount: perUnit === null ? null : batch.quantity * perUnit,
  }));
  const total = order.reduce((sum, b) => sum + b.quantity, 0);

  const counted =
    perUnit === null
      ? null
      : order.filter((b) => isCountable(b, today)).reduce((sum, b) => sum + b.quantity, 0) * perUnit;

  let days: number | null = null;
  if (counted !== null) {
    const needs = dailyNeeds(household, pets, settings);
    if (role === 'water') days = daysOfCover(counted, needs.waterPerDayMl);
    else if (role === 'food') days = daysOfCover(counted, needs.kcalPerDay);
    else if (role === 'petFood') {
      const type = petTypeOf(product, pets);
      const perDay = type === null ? undefined : needs.petFoodPerDayG[type];
      days = perDay === undefined ? null : daysOfCover(counted, perDay);
    }
  }

  // `order` is sorted by due date with undated last, so the first dated row is the earliest.
  const first = rows.find((r) => r.due.dueDate !== null);
  const earliest: Earliest | null =
    first && first.due.dueDate !== null && first.due.kind !== 'none'
      ? { date: first.due.dueDate, kind: first.due.kind, precision: first.batch.expiryPrecision }
      : null;

  const missing = role === 'other' ? null : missingPiece(product, category);
  const dates = distinctDueDates(rows.map((r) => r.due));
  return { product, category, role, rows, total, perUnit, counted, days, earliest, missing, dates };
}

/** The batches a "Use n" takes from, oldest first (§8.5), with the units taken from each. */
export function planUseOf(
  model: ItemModel,
  settings: Pick<Settings, 'waterRotationMonths'>,
  n: number,
): { row: BatchRow; take: number }[] {
  const plan: UsePlanLine[] = planUse(
    model.rows.map((r) => r.batch),
    model.product,
    settings,
    n,
  );
  return plan.flatMap((line) => {
    const row = model.rows.find((r) => r.batch.id === line.batchId);
    return row ? [{ row, take: line.take }] : [];
  });
}
