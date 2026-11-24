// SPDX-License-Identifier: GPL-3.0-only
// Property tests listed in architecture.md §17 (fast-check).
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { addDays, addMonths, daysBetween, daysInMonth, formatLocalDate, parseLocalDate } from '../../../src/domain/dates';
import { bucketOf } from '../../../src/domain/expiry';
import { computeReadiness, daysOfCover } from '../../../src/domain/readiness';
import { decideMerge, mergeKeysEqual, planUse } from '../../../src/domain/stock';
import type { Batch } from '../../../src/domain/types';
import { makeBatch, SAMPLE_TODAY, sampleBatches, sampleCategories, sampleHousehold, samplePets, sampleProducts, sampleSettings } from '../../fixtures/sample-household';

const dateArb = fc
  .record({ y: fc.integer({ min: 1900, max: 2200 }), m: fc.integer({ min: 1, max: 12 }), d: fc.integer({ min: 1, max: 31 }) })
  .map(({ y, m, d }) => formatLocalDate(y, m, Math.min(d, daysInMonth(y, m))));

describe('property: days never rounds up', () => {
  it('days ≤ stock/perDay < days + 0.1', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 10_000_000 }), fc.integer({ min: 1, max: 100_000 }), (stock, perDay) => {
        const days = daysOfCover(stock, perDay)!;
        const exact = stock / perDay;
        expect(days).toBeLessThanOrEqual(exact + 1e-9);
        expect(days + 0.1).toBeGreaterThan(exact - 1e-9);
      }),
    );
  });
  it('is monotonic in stock', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 1_000_000 }), fc.integer({ min: 0, max: 1_000_000 }), fc.integer({ min: 1, max: 100_000 }), (a, extra, perDay) => {
        expect(daysOfCover(a + extra, perDay)!).toBeGreaterThanOrEqual(daysOfCover(a, perDay)!);
      }),
    );
  });
  it('computeReadiness water and cover days never decrease when a batch is added', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 60 }), fc.constantFrom('p_agua15', 'p_atum', 'p_racao'), (qty, productId) => {
        const extra = makeBatch('b_prop', { productId, locationId: 'loc_pantry', quantity: qty, expiryDate: '2030-12-31', expiryPrecision: 'day' });
        const base = { household: sampleHousehold, pets: samplePets, settings: sampleSettings, categories: sampleCategories, products: sampleProducts, today: SAMPLE_TODAY };
        const before = computeReadiness({ ...base, batches: sampleBatches });
        const after = computeReadiness({ ...base, batches: [...sampleBatches, extra] });
        expect(after.water.days!).toBeGreaterThanOrEqual(before.water.days!);
        expect(after.food.days!).toBeGreaterThanOrEqual(before.food.days!);
        expect(after.coverDays!).toBeGreaterThanOrEqual(before.coverDays!);
        expect(after.water.short).toBeLessThanOrEqual(before.water.short);
      }),
    );
  });
  it('coverDays equals the minimum of the candidates and limiting names exactly those', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 40 }), fc.integer({ min: 0, max: 40 }), fc.integer({ min: 0, max: 40 }), (w, f, d) => {
        const products = [
          { ...sampleProducts.find((p) => p.id === 'p_agua5')! },
          { ...sampleProducts.find((p) => p.id === 'p_arroz')! },
          { ...sampleProducts.find((p) => p.id === 'p_racao')! },
        ];
        const batches: Batch[] = [
          makeBatch('x1', { productId: 'p_agua5', locationId: 'l', quantity: Math.max(w, 1) }),
          makeBatch('x2', { productId: 'p_arroz', locationId: 'l', quantity: Math.max(f, 1) }),
          makeBatch('x3', { productId: 'p_racao', locationId: 'l', quantity: Math.max(d, 1) }),
        ];
        const r = computeReadiness({ household: sampleHousehold, pets: samplePets, settings: sampleSettings, categories: sampleCategories, products, batches, today: SAMPLE_TODAY });
        const candidates = [r.water.days!, r.food.days!, r.petFood[0]!.cover.days!];
        expect(r.coverDays).toBe(Math.min(...candidates));
        expect(r.limiting).toHaveLength(candidates.filter((c) => c === r.coverDays).length);
      }),
    );
  });
});

describe('property: planUse', () => {
  const batchesArb = fc.array(fc.record({ quantity: fc.integer({ min: 1, max: 30 }), day: fc.integer({ min: 0, max: 400 }), noExpiry: fc.boolean() }), { minLength: 1, maxLength: 8 });
  const build = (rows: Array<{ quantity: number; day: number; noExpiry: boolean }>): Batch[] =>
    rows.map((r, i) =>
      makeBatch(`b${i}`, {
        productId: 'p',
        locationId: 'l',
        quantity: r.quantity,
        expiryDate: r.noExpiry ? null : addDays('2026-11-24', r.day),
        expiryPrecision: r.noExpiry ? 'none' : 'day',
        createdAt: `2026-01-0${(i % 9) + 1}T00:00:00.000Z`,
      }),
    );

  it('takes exactly n (never over-consumes, never below 0) and never more than a batch holds', () => {
    fc.assert(
      fc.property(batchesArb, fc.integer({ min: 1, max: 400 }), (rows, wanted) => {
        const batches = build(rows);
        const total = batches.reduce((s, b) => s + b.quantity, 0);
        const n = Math.min(wanted, total);
        const plan = planUse(batches, { kind: 'standard' }, sampleSettings, n);
        expect(plan.reduce((s, l) => s + l.take, 0)).toBe(n);
        for (const line of plan) {
          const b = batches.find((x) => x.id === line.batchId)!;
          expect(line.take).toBeGreaterThanOrEqual(1);
          expect(line.take).toBeLessThanOrEqual(b.quantity);
        }
        expect(new Set(plan.map((l) => l.batchId)).size).toBe(plan.length);
      }),
    );
  });
  it('drains older batches fully before touching a newer one', () => {
    fc.assert(
      fc.property(batchesArb, fc.integer({ min: 1, max: 400 }), (rows, wanted) => {
        const batches = build(rows);
        const total = batches.reduce((s, b) => s + b.quantity, 0);
        const plan = planUse(batches, { kind: 'standard' }, sampleSettings, Math.min(wanted, total));
        plan.slice(0, -1).forEach((line) => {
          expect(line.take).toBe(batches.find((b) => b.id === line.batchId)!.quantity);
        });
      }),
    );
  });
});

describe('property: decideMerge', () => {
  const keyArb = fc.record({
    productId: fc.constantFrom('a', 'b'),
    expiryDate: fc.constantFrom<string | null>(null, '2027-11-30', '2027-11-15'),
    locationId: fc.constantFrom('x', 'y'),
    filledOn: fc.constantFrom<string | null>(null, '2026-06-12'),
  });
  it('key equality is symmetric and reflexive', () => {
    fc.assert(
      fc.property(keyArb, keyArb, (a, b) => {
        expect(mergeKeysEqual(a, b)).toBe(mergeKeysEqual(b, a));
        expect(mergeKeysEqual(a, a)).toBe(true);
      }),
    );
  });
  it('merges exactly when the keys are equal, and the quantities add', () => {
    fc.assert(
      fc.property(keyArb, keyArb, fc.integer({ min: 1, max: 99 }), fc.integer({ min: 1, max: 99 }), (a, b, q1, q2) => {
        const existing = makeBatch('e', { ...a, quantity: q1 });
        const decision = decideMerge([existing], { ...b, quantity: q2 });
        if (mergeKeysEqual(a, b)) expect(decision).toEqual({ action: 'merge', batchId: 'e', quantityBefore: q1, quantityAfter: q1 + q2 });
        else expect(decision).toEqual({ action: 'create' });
        // symmetric: swapping roles gives the same action
        const swapped = decideMerge([makeBatch('f', { ...b, quantity: q2 })], { ...a, quantity: q1 });
        expect(swapped.action).toBe(decision.action);
      }),
    );
  });
});

describe('property: dates', () => {
  it('addMonths clamps to the last day and lands in the right month', () => {
    fc.assert(
      fc.property(dateArb, fc.integer({ min: -120, max: 120 }), (date, n) => {
        const result = addMonths(date, n);
        const p = parseLocalDate(date)!;
        const r = parseLocalDate(result)!;
        expect(r.y * 12 + r.m - (p.y * 12 + p.m)).toBe(n);
        expect(r.d).toBe(Math.min(p.d, daysInMonth(r.y, r.m)));
      }),
    );
  });
  it('addDays and daysBetween are inverse', () => {
    fc.assert(
      fc.property(dateArb, fc.integer({ min: -5000, max: 5000 }), (date, n) => {
        expect(daysBetween(date, addDays(date, n))).toBe(n);
        expect(parseLocalDate(addDays(date, n))).not.toBeNull();
      }),
    );
  });
  it('daysBetween is antisymmetric', () => {
    fc.assert(fc.property(dateArb, dateArb, (a, b) => { expect(daysBetween(a, b) + daysBetween(b, a)).toBe(0); }));
  });
  it('buckets never go backwards as days left grow', () => {
    const order = ['expired', 'd7', 'd30', 'd90', 'later'];
    fc.assert(
      fc.property(fc.integer({ min: -400, max: 2000 }), fc.integer({ min: 0, max: 500 }), (days, extra) => {
        const a = order.indexOf(bucketOf(days, sampleSettings.alertThresholds));
        const b = order.indexOf(bucketOf(days + extra, sampleSettings.alertThresholds));
        expect(b).toBeGreaterThanOrEqual(a);
      }),
    );
  });
});
