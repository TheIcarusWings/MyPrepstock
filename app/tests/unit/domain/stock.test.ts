// SPDX-License-Identifier: GPL-3.0-only
import { describe, expect, it } from 'vitest';
import { decideMerge, mergeKey, mergedPrecision, planUse, shouldAskUsualPlace, useOrder } from '../../../src/domain/stock';
import { makeBatch, sampleBatches, sampleProducts, sampleSettings } from '../../fixtures/sample-household';

const agua = sampleProducts.find((p) => p.id === 'p_agua15')!;
const aguaBatches = sampleBatches.filter((b) => b.productId === 'p_agua15');
const pantry = 'b_agua15_pantry';
const garage = 'b_agua15_garage';

describe('§8.5 use plans (Água mineral: Pantry 6 due 2027-03-31, Garage 12 due 2027-11-30)', () => {
  it('use 1: Pantry −1', () => {
    expect(planUse(aguaBatches, agua, sampleSettings, 1)).toEqual([{ batchId: pantry, take: 1 }]);
  });
  it('use 6: Pantry −6', () => {
    expect(planUse(aguaBatches, agua, sampleSettings, 6)).toEqual([{ batchId: pantry, take: 6 }]);
  });
  it('use 8: Pantry −6, Garage −2', () => {
    expect(planUse(aguaBatches, agua, sampleSettings, 8)).toEqual([
      { batchId: pantry, take: 6 },
      { batchId: garage, take: 2 },
    ]);
  });
  it('is the same whatever the input order', () => {
    expect(planUse([...aguaBatches].reverse(), agua, sampleSettings, 8)).toHaveLength(2);
    expect(useOrder([...aguaBatches].reverse(), agua, sampleSettings)[0]?.id).toBe(pantry);
  });
  it('taking more than exists takes everything; n < 1 plans nothing', () => {
    expect(planUse(aguaBatches, agua, sampleSettings, 99).reduce((s, l) => s + l.take, 0)).toBe(18);
    expect(planUse(aguaBatches, agua, sampleSettings, 0)).toEqual([]);
    expect(planUse(aguaBatches, agua, sampleSettings, -3)).toEqual([]);
  });
  it('skips tombstoned and empty batches', () => {
    const bs = [
      { ...aguaBatches[0]!, deletedAt: 'x' },
      { ...aguaBatches[1]!, quantity: 0 },
      makeBatch('b_ok', { productId: 'p_agua15', locationId: 'loc_pantry', quantity: 2, expiryDate: '2028-01-31', expiryPrecision: 'month' }),
    ];
    expect(planUse(bs, agua, sampleSettings, 5)).toEqual([{ batchId: 'b_ok', take: 2 }]);
  });
  it('useOrder: undated last, then createdAt, then id', () => {
    const mk = (id: string, expiryDate: string | null, createdAt: string) =>
      makeBatch(id, { productId: 'p', locationId: 'l', quantity: 1, expiryDate, expiryPrecision: expiryDate ? 'day' : 'none', createdAt });
    const list = [
      mk('c', null, '2026-01-01T00:00:00.000Z'),
      mk('b', '2027-01-01', '2026-02-01T00:00:00.000Z'),
      mk('a', '2027-01-01', '2026-02-01T00:00:00.000Z'),
      mk('d', '2027-01-01', '2026-01-01T00:00:00.000Z'),
      mk('e', '2026-06-01', '2026-03-01T00:00:00.000Z'),
      mk('z', null, '2026-01-01T00:00:00.000Z'),
    ];
    expect(useOrder(list, { kind: 'standard' }, sampleSettings).map((b) => b.id)).toEqual(['e', 'd', 'a', 'b', 'c', 'z']);
  });
  it('self-filled water is ordered by refill-by date', () => {
    const jerricans = [
      makeBatch('late', { productId: 'j', locationId: 'l', quantity: 1, filledOn: '2026-11-01' }),
      makeBatch('early', { productId: 'j', locationId: 'l', quantity: 1, filledOn: '2026-06-12' }),
    ];
    expect(useOrder(jerricans, { kind: 'waterContainer' }, sampleSettings).map((b) => b.id)).toEqual(['early', 'late']);
  });
});

describe('§8.6 merge rule: existing Garage 2027-11-30, 12 bottles', () => {
  const existing = aguaBatches.filter((b) => b.id === garage);
  const incoming = (expiryDate: string | null, locationId: string) => ({ productId: 'p_agua15', expiryDate, locationId, filledOn: null, quantity: 12 });

  it('case 1: Nov 2027 (month), Garage → merge 12 → 24', () => {
    expect(decideMerge(existing, incoming('2027-11-30', 'loc_garage'))).toEqual({ action: 'merge', batchId: garage, quantityBefore: 12, quantityAfter: 24 });
  });
  it('case 2: 30 Nov 2027 (exact), Garage → merge 12 → 24, precision becomes day', () => {
    expect(decideMerge(existing, incoming('2027-11-30', 'loc_garage'))).toMatchObject({ action: 'merge', quantityAfter: 24 });
    expect(mergedPrecision('month', 'day')).toBe('day');
  });
  it('case 3: 15 Nov 2027 (exact), Garage → new batch', () => {
    expect(decideMerge(existing, incoming('2027-11-15', 'loc_garage'))).toEqual({ action: 'create' });
  });
  it('case 4: Nov 2027 (month), Pantry → new batch', () => {
    expect(decideMerge(existing, incoming('2027-11-30', 'loc_pantry'))).toEqual({ action: 'create' });
  });
  it('case 5: Dec 2027 (month), Garage → new batch', () => {
    expect(decideMerge(existing, incoming('2027-12-31', 'loc_garage'))).toEqual({ action: 'create' });
  });
  it('case 6: No expiry, Garage → new batch', () => {
    expect(decideMerge(existing, incoming(null, 'loc_garage'))).toEqual({ action: 'create' });
  });
  it('no expiry merges with no expiry in the same place', () => {
    const noExp = [makeBatch('n', { productId: 'p_agua15', locationId: 'loc_garage', quantity: 3 })];
    expect(decideMerge(noExp, incoming(null, 'loc_garage'))).toMatchObject({ action: 'merge', batchId: 'n', quantityAfter: 15 });
  });
  it('self-filled water merges only on the same fill date and location', () => {
    const j = [makeBatch('j1', { productId: 'p_jerrican', locationId: 'loc_garage', quantity: 2, filledOn: '2026-06-12' })];
    const key = { productId: 'p_jerrican', expiryDate: null, locationId: 'loc_garage', quantity: 1 };
    expect(decideMerge(j, { ...key, filledOn: '2026-06-12' })).toMatchObject({ action: 'merge', quantityAfter: 3 });
    expect(decideMerge(j, { ...key, filledOn: '2026-06-13' })).toEqual({ action: 'create' });
  });
  it('tombstoned batches never match', () => {
    expect(decideMerge([{ ...existing[0]!, deletedAt: 'x' }], incoming('2027-11-30', 'loc_garage'))).toEqual({ action: 'create' });
  });
  it('mergeKey extracts the four key fields only', () => {
    expect(mergeKey(existing[0]!)).toEqual({ productId: 'p_agua15', expiryDate: '2027-11-30', locationId: 'loc_garage', filledOn: null });
  });
  it('precision: unchanged when neither side is day', () => {
    expect(mergedPrecision('month', 'month')).toBe('month');
    expect(mergedPrecision('none', 'none')).toBe('none');
    expect(mergedPrecision('day', 'month')).toBe('day');
  });
});

describe('§8.7 usual place question', () => {
  it('asks for a known product whose chosen place differs from the usual one', () => {
    expect(shouldAskUsualPlace({ kind: 'known', usualLocationId: 'loc_garage', locationId: 'loc_pantry' })).toBe(true);
  });
  it('does not ask when the place is the usual one', () => {
    expect(shouldAskUsualPlace({ kind: 'known', usualLocationId: 'loc_garage', locationId: 'loc_garage' })).toBe(false);
  });
  it('does not ask when the product has no usual place', () => {
    expect(shouldAskUsualPlace({ kind: 'known', usualLocationId: null, locationId: 'loc_garage' })).toBe(false);
  });
  it.each(['foundNew', 'offline', 'online', 'manual', 'water'] as const)('does not ask for kind %s', (kind) => {
    expect(shouldAskUsualPlace({ kind, usualLocationId: 'loc_garage', locationId: 'loc_pantry' })).toBe(false);
  });
});
