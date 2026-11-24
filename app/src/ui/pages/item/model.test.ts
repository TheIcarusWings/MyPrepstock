// SPDX-License-Identifier: GPL-3.0-only
// The numbers of item detail on the sample household (docs/architecture.md 8.2, 8.5, Appendix A).
import { describe, expect, it } from 'vitest';
import {
  makeBatch,
  makeProduct,
  sampleBatches,
  sampleCategories,
  sampleHousehold,
  samplePets,
  sampleProducts,
  sampleSettings,
} from '../../../../tests/fixtures/sample-household';
import { useOrder as oldestFirst } from '../../../domain/stock';
import type { Batch } from '../../../domain/types';
import { buildItemModel, planUseOf } from './model';

const today = '2026-11-24';
const product = (id: string) => sampleProducts.find((p) => p.id === id)!;
const category = (id: string) => sampleCategories.find((c) => c.id === id)!;

function modelOf(productId: string, batches: Batch[] = sampleBatches) {
  const p = product(productId);
  const own = batches.filter((b) => b.productId === productId);
  return buildItemModel({
    product: p,
    order: oldestFirst(own, p, sampleSettings),
    category: category(p.categoryId),
    settings: sampleSettings,
    household: sampleHousehold,
    pets: samplePets,
    today,
  });
}

describe('buildItemModel', () => {
  it('Água mineral alone: 18 bottles, 27 L, 2.7 days (§8.2)', () => {
    const m = modelOf('p_agua15');
    expect(m.total).toBe(18);
    expect(m.counted).toBe(27_000);
    expect(m.days).toBe(2.7);
    expect(m.rows.map((r) => r.batch.id)).toEqual(['b_agua15_pantry', 'b_agua15_garage']);
    expect(m.rows.map((r) => r.due.daysLeft)).toEqual([127, 371]);
    expect(m.earliest).toEqual({ date: '2027-03-31', kind: 'expiry', precision: 'month' });
  });

  it('Atum: 10 cans, 2,300 kcal', () => {
    const m = modelOf('p_atum');
    expect([m.total, m.counted]).toEqual([10, 2300]);
    expect(m.days).toBe(0.4);
  });

  it('the jerrican counts as water and is due on its refill-by date', () => {
    const m = modelOf('p_jerrican');
    expect(m.counted).toBe(20_000);
    expect(m.days).toBe(2.0);
    expect(m.earliest).toEqual({ date: '2026-12-12', kind: 'refill', precision: 'none' });
    expect(m.rows[0]?.due.daysLeft).toBe(18);
  });

  it('expired stock is not counted (§8.2) but is still stock', () => {
    const m = modelOf('p_paracetamol');
    expect(m.total).toBe(20);
    expect(m.role).toBe('other');
    expect(m.counted).toBeNull();
    const milk = modelOf('p_leite', [
      makeBatch('x', { productId: 'p_leite', locationId: 'loc_pantry', quantity: 3, expiryDate: '2026-11-01', expiryPrecision: 'day' }),
    ]);
    expect(milk.total).toBe(3);
    expect(milk.counted).toBe(0);
  });

  it('a product without kcal has no counted amount; dog food days use the dog', () => {
    expect(modelOf('p_mel').counted).toBeNull();
    const dog = modelOf('p_racao');
    expect(dog.counted).toBe(3000);
    expect(dog.days).toBe(12.0);
  });

  it('a placeholder has total 0 and no earliest date', () => {
    const p = makeProduct('p_x', { name: 'Rádio', categoryId: 'cat_light_power' });
    const m = buildItemModel({
      product: p,
      order: [],
      category: category('cat_light_power'),
      settings: sampleSettings,
      household: sampleHousehold,
      pets: samplePets,
      today,
    });
    expect(m.total).toBe(0);
    expect(m.earliest).toBeNull();
  });
});

describe('planUseOf (§8.5)', () => {
  const m = modelOf('p_agua15');
  const plan = (n: number) => planUseOf(m, sampleSettings, n).map((l) => [l.row.batch.id, l.take]);

  it('1 takes the Pantry batch; 6 empties it; 8 reaches into the Garage', () => {
    expect(plan(1)).toEqual([['b_agua15_pantry', 1]]);
    expect(plan(6)).toEqual([['b_agua15_pantry', 6]]);
    expect(plan(8)).toEqual([
      ['b_agua15_pantry', 6],
      ['b_agua15_garage', 2],
    ]);
  });
});
