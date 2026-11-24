// SPDX-License-Identifier: GPL-3.0-only
import { describe, expect, it } from 'vitest';
import { bucketOf, compareDue, dueDateOf, dueInfo, earliestDue, expiringSummary, isSnoozed, nextAfter } from '../../../src/domain/expiry';
import { containerVolumeMl, refillBy } from '../../../src/domain/water';
import type { DueInfo } from '../../../src/domain/types';
import { SAMPLE_TODAY, sampleBatches, sampleProducts, sampleSettings } from '../../fixtures/sample-household';

const productOf = (id: string) => sampleProducts.find((p) => p.id === id)!;
const infos: DueInfo[] = sampleBatches.map((b) => dueInfo(b, productOf(b.productId), sampleSettings, SAMPLE_TODAY));
const info = (batchId: string) => infos.find((i) => i.batchId === batchId)!;

describe('§8.4 due dates and buckets (24 Nov 2026)', () => {
  it.each([
    ['Paracetamol 500 mg', 'b_paracetamol', '2026-10-31', 'expiry', -24, 'expired'],
    ['Leite UHT, 2 cartons', 'b_leite_a', '2026-11-28', 'expiry', 4, 'd7'],
    ['Bolachas Maria, 1 pack', 'b_bolachas_a', '2026-11-30', 'expiry', 6, 'd7'],
    ['Jerrican 10 L, filled 2026-06-12', 'b_jerrican', '2026-12-12', 'refill', 18, 'd30'],
    ['Barras de cereais', 'b_barras', '2026-12-15', 'expiry', 21, 'd30'],
    ['Esparguete, 2 packs', 'b_esparguete_a', '2026-12-31', 'expiry', 37, 'd90'],
    ['Pêssego em calda, 1 can', 'b_pessego_a', '2027-01-31', 'expiry', 68, 'd90'],
    ['Ração para cão', 'b_racao', '2027-02-15', 'expiry', 83, 'd90'],
    ['Kit de primeiros socorros', 'b_kit', '2027-02-28', 'expiry', 96, 'later'],
    ['Água mineral, Pantry', 'b_agua15_pantry', '2027-03-31', 'expiry', 127, 'later'],
    ['Água mineral, Garage', 'b_agua15_garage', '2027-11-30', 'expiry', 371, 'later'],
    ['Atum em azeite', 'b_atum', '2029-09-30', 'expiry', 1041, 'later'],
  ] as const)('%s: due %s', (_name, batchId, dueDate, kind, daysLeft, bucket) => {
    expect(info(batchId)).toMatchObject({ dueDate, kind, daysLeft, bucket, snoozed: false });
  });

  it('expiring header: 8 batches to act on in the next 90 days (1 + 2 + 2 + 3)', () => {
    const s = expiringSummary(infos);
    expect(s.toAct).toBe(8);
    expect([s.byBucket.expired, s.byBucket.d7, s.byBucket.d30, s.byBucket.d90]).toEqual([1, 2, 2, 3]);
  });
  it('tab badge = expired + d7 = 3', () => {
    expect(expiringSummary(infos).badge).toBe(3);
  });
  it('no-expiry batches are bucket none', () => {
    expect(info('b_mel')).toMatchObject({ dueDate: null, kind: 'none', daysLeft: null, bucket: 'none' });
    expect(expiringSummary(infos).byBucket.none).toBe(4);
  });
  it('"Next after that" shows the first 5 later batches by due date', () => {
    const next = nextAfter(infos);
    expect(next).toHaveLength(5);
    expect(next.map((n) => n.dueDate)).toEqual(['2027-02-28', '2027-02-28', '2027-03-31', '2027-06-30', '2027-06-30']);
    expect(nextAfter(infos, 2)).toHaveLength(2);
  });
  it('an expiry date itself is d7 with daysLeft 0; the next day is expired', () => {
    expect(bucketOf(0, sampleSettings.alertThresholds)).toBe('d7');
    expect(bucketOf(-1, sampleSettings.alertThresholds)).toBe('expired');
  });
  it.each([
    [7, 'd7'],
    [8, 'd30'],
    [30, 'd30'],
    [31, 'd90'],
    [90, 'd90'],
    [91, 'later'],
  ] as const)('threshold edge: %i days is %s', (days, bucket) => {
    expect(bucketOf(days, sampleSettings.alertThresholds)).toBe(bucket);
  });
  it('buckets are positional for custom thresholds and ignore the enabled switch', () => {
    const t = [
      { days: 60, enabled: false },
      { days: 14, enabled: false },
      { days: 3, enabled: false },
    ] as const;
    expect(bucketOf(3, t)).toBe('d7');
    expect(bucketOf(14, t)).toBe('d30');
    expect(bucketOf(60, t)).toBe('d90');
    expect(bucketOf(61, t)).toBe('later');
  });
  it('bucketOf(null) is none', () => {
    expect(bucketOf(null, sampleSettings.alertThresholds)).toBe('none');
  });
  it('snoozed batches leave the counts but keep their bucket', () => {
    const snoozed = { ...(sampleBatches.find((b) => b.id === 'b_leite_a')!), snoozedUntil: '2026-12-01' };
    const i = dueInfo(snoozed, productOf('p_leite'), sampleSettings, SAMPLE_TODAY);
    expect(i).toMatchObject({ bucket: 'd7', snoozed: true });
    const s = expiringSummary(infos.map((x) => (x.batchId === 'b_leite_a' ? i : x)));
    expect(s.toAct).toBe(7);
    expect(s.badge).toBe(2);
    expect(isSnoozed({ snoozedUntil: '2026-11-24' }, SAMPLE_TODAY)).toBe(false);
    expect(isSnoozed({ snoozedUntil: null }, SAMPLE_TODAY)).toBe(false);
  });
  it('a self-filled batch without a fill date falls back to its expiry', () => {
    expect(dueDateOf({ expiryDate: null, filledOn: null }, { kind: 'waterContainer' }, 6)).toEqual({ dueDate: null, kind: 'none' });
  });
  it('earliest due drives the inventory badge; undated sorts last', () => {
    expect(earliestDue(infos.filter((i) => i.batchId === 'b_agua15_pantry' || i.batchId === 'b_agua15_garage'))?.batchId).toBe('b_agua15_pantry');
    expect(earliestDue([])).toBeNull();
    const a: DueInfo = { ...info('b_mel') };
    const b: DueInfo = { ...info('b_atum') };
    expect(compareDue(a, b)).toBe(1);
    expect(compareDue(b, a)).toBe(-1);
    expect(compareDue(a, { ...a })).toBe(0);
    expect(compareDue({ ...b, batchId: 'a' }, { ...b, batchId: 'b' })).toBe(-1);
    expect(compareDue({ ...b, batchId: 'b' }, { ...b, batchId: 'a' })).toBe(1);
  });
});

describe('§8.8 self-filled water', () => {
  it.each([
    ['2026-06-12', '2026-12-12'],
    ['2026-11-24', '2027-05-24'],
    ['2026-11-23', '2027-05-23'],
    ['2026-11-17', '2027-05-17'],
  ])('filled %s with a 6 month interval: refill by %s', (filled, expected) => {
    expect(refillBy(filled, 6)).toBe(expected);
  });
  it('changing the interval moves the due date', () => {
    expect(refillBy('2026-06-12', 3)).toBe('2026-09-12');
  });
  it('2 × 10 L = 20 L', () => {
    expect(containerVolumeMl(2, 10000)).toBe(20000);
  });
});
