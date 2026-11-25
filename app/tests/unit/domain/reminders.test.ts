// SPDX-License-Identifier: GPL-3.0-only
// The reminder planner (docs/architecture.md 10.3.1–10.3.3, 19 T17) with the worked examples as
// literal assertions: Água mineral Pantry → 2026-12-31, 2027-03-01, 2027-03-24 at 09:00; passed
// thresholds skipped; same-day grouping; a disabled threshold removed; refill reminders from §8.8;
// the kit review on 2027-03-14; the budget of 60 with the kit review pinned; stable FNV-1a ids.
import { describe, expect, it } from 'vitest';
import { nextReviewDate } from '../../../src/domain/kitReview';
import {
  assignIds,
  dueReminders,
  fnv1a32,
  notificationIdOf,
  planReminders,
  selectForBudget,
  thresholdPosition,
  type PlanInput,
} from '../../../src/domain/reminders';
import type { Batch } from '../../../src/domain/types';
import {
  makeBatch,
  sampleBatches,
  sampleLocations,
  sampleProducts,
  sampleSettings,
} from '../../fixtures/sample-household';

const TODAY = '2026-11-24';

function input(over: Partial<PlanInput> = {}): PlanInput {
  return {
    today: TODAY,
    nowLocal: `${TODAY}T10:00`,
    settings: sampleSettings,
    batches: sampleBatches,
    products: sampleProducts,
    locations: sampleLocations,
    nextKitReviewOn: null,
    ...over,
  };
}

const keysFor = (plan: ReturnType<typeof planReminders>, batchId: string) =>
  plan.filter((r) => r.batchIds.includes(batchId));

describe('planReminders: expiry thresholds (§10.3.1)', () => {
  it('Água mineral Pantry (due 2027-03-31) → 2026-12-31, 2027-03-01 and 2027-03-24 at 09:00', () => {
    const plan = keysFor(planReminders(input()), 'b_agua15_pantry');
    expect(plan.map((r) => r.fireAtLocal)).toEqual([
      '2026-12-31T09:00',
      '2027-03-01T09:00',
      '2027-03-24T09:00',
    ]);
    expect(plan.map((r) => r.key)).toEqual([
      'exp:2027-03-31:90',
      'exp:2027-03-31:30',
      'exp:2027-03-31:7',
    ]);
    expect(plan.every((r) => r.kind === 'expiry' && r.dueDate === '2027-03-31')).toBe(true);
  });

  it('skips thresholds that have already passed: Leite (4 days left) gets none', () => {
    const plan = planReminders(input());
    expect(keysFor(plan, 'b_leite_a')).toEqual([]);
    // Barras (due 15 Dec, 21 days): only the 7-day threshold is still to come.
    expect(keysFor(plan, 'b_barras').map((r) => r.key)).toEqual(['exp:2026-12-15:7']);
  });

  it('a threshold whose time today has passed is skipped; one later today is kept', () => {
    const batch = makeBatch('b_x', {
      productId: 'p_leite',
      locationId: 'loc_pantry',
      quantity: 1,
      expiryDate: '2026-12-01',
      expiryPrecision: 'day',
    });
    const at = (nowLocal: string) =>
      keysFor(planReminders(input({ batches: [batch], nowLocal })), 'b_x').map((r) => r.key);
    expect(at('2026-11-24T08:59')).toEqual(['exp:2026-12-01:7']);
    expect(at('2026-11-24T09:00')).toEqual([]);
  });

  it('every reminder fires at the chosen time of day', () => {
    const plan = planReminders(
      input({ settings: { ...sampleSettings, notificationTime: '18:30' } }),
    );
    expect(plan.length).toBeGreaterThan(0);
    expect(plan.every((r) => r.fireAtLocal.endsWith('T18:30'))).toBe(true);
  });

  it('groups batches that share a due date and threshold into one reminder', () => {
    const extra = makeBatch('b_bolachas_same', {
      productId: 'p_bolachas',
      locationId: 'loc_pantry',
      quantity: 2,
      expiryDate: '2027-03-31',
      expiryPrecision: 'month',
    });
    const plan = planReminders(input({ batches: [...sampleBatches, extra] }));
    const thirty = plan.filter((r) => r.key === 'exp:2027-03-31:30');
    expect(thirty).toHaveLength(1);
    expect(thirty[0]?.batchIds).toEqual(['b_agua15_pantry', 'b_bolachas_same']);
    expect(new Set(plan.map((r) => r.key)).size).toBe(plan.length);
  });

  it('a disabled threshold is removed', () => {
    const settings = {
      ...sampleSettings,
      alertThresholds: [
        { days: 90, enabled: true },
        { days: 30, enabled: false },
        { days: 7, enabled: true },
      ] as typeof sampleSettings.alertThresholds,
    };
    const plan = planReminders(input({ settings }));
    expect(plan.some((r) => r.thresholdDays === 30)).toBe(false);
    expect(keysFor(plan, 'b_agua15_pantry').map((r) => r.key)).toEqual([
      'exp:2027-03-31:90',
      'exp:2027-03-31:7',
    ]);
  });

  it('custom thresholds move the fire dates', () => {
    const settings = {
      ...sampleSettings,
      alertThresholds: [
        { days: 60, enabled: true },
        { days: 14, enabled: true },
        { days: 3, enabled: true },
      ] as typeof sampleSettings.alertThresholds,
    };
    const plan = keysFor(planReminders(input({ settings })), 'b_agua15_pantry');
    expect(plan.map((r) => r.fireAtLocal.slice(0, 10))).toEqual([
      '2027-01-30',
      '2027-03-17',
      '2027-03-28',
    ]);
  });

  it('ignores undated, used-up and deleted batches', () => {
    const plan = planReminders(input());
    expect(keysFor(plan, 'b_mel')).toEqual([]);
    const gone: Batch[] = [
      { ...(sampleBatches[1] as Batch), deletedAt: '2026-11-20T10:00:00.000Z' },
    ];
    expect(planReminders(input({ batches: gone }))).toEqual([]);
  });

  it('a batch snoozed past a fire date is left out of that reminder and gets its own', () => {
    const snoozed = { ...(sampleBatches[1] as Batch), snoozedUntil: '2027-01-05' };
    const plan = planReminders(input({ batches: [snoozed] }));
    expect(plan.map((r) => r.key)).toEqual([
      `snooze:${snoozed.id}:2027-01-05`,
      'exp:2027-03-31:30',
      'exp:2027-03-31:7',
    ]);
    expect(plan[0]?.kind).toBe('snooze');
    expect(plan[0]?.fireAtLocal).toBe('2027-01-05T09:00');
  });
});

describe('planReminders: refill reminders (§8.8, owner decision Q14)', () => {
  it('self-filled water uses the refill-by date and the same three thresholds', () => {
    // Jerrican filled 2026-06-12, 6 months → refill by 2026-12-12 (18 days): only 7 days is ahead.
    const plan = keysFor(planReminders(input()), 'b_jerrican');
    expect(plan.map((r) => [r.key, r.kind, r.fireAtLocal])).toEqual([
      ['refill:2026-12-12:7', 'refill', '2026-12-05T09:00'],
    ]);
  });

  it('a fresh fill (today) plans all three, and the rotation interval moves them', () => {
    const fresh = makeBatch('b_fill', {
      productId: 'p_jerrican',
      locationId: 'loc_garage',
      quantity: 2,
      filledOn: TODAY,
    });
    const six = keysFor(planReminders(input({ batches: [fresh] })), 'b_fill').map((r) => r.key);
    expect(six).toEqual(['refill:2027-05-24:90', 'refill:2027-05-24:30', 'refill:2027-05-24:7']);
    const two = planReminders(
      input({ batches: [fresh], settings: { ...sampleSettings, waterRotationMonths: 2 } }),
    ).map((r) => r.key);
    expect(two).toEqual(['refill:2027-01-24:30', 'refill:2027-01-24:7']);
  });
});

describe('planReminders: kit review', () => {
  it('fires on the next review date: last done 14 Sep 2026 → 14 Mar 2027 at 09:00', () => {
    const next = nextReviewDate([{ completedOn: '2026-09-14', deletedAt: null }], null, 6);
    expect(next).toBe('2027-03-14');
    const kit = planReminders(input({ nextKitReviewOn: next })).filter(
      (r) => r.kind === 'kitReview',
    );
    expect(kit).toEqual([
      {
        key: 'kit:2027-03-14',
        kind: 'kitReview',
        fireAtLocal: '2027-03-14T09:00',
        dueDate: '2027-03-14',
        thresholdDays: null,
        batchIds: [],
      },
    ]);
  });

  it('none when the kit review reminder is off or the date has passed', () => {
    const off = { ...sampleSettings, kitReviewEnabled: false };
    expect(
      planReminders(input({ settings: off, nextKitReviewOn: '2027-03-14' })).some(
        (r) => r.kind === 'kitReview',
      ),
    ).toBe(false);
    expect(
      planReminders(input({ nextKitReviewOn: '2026-11-01' })).some((r) => r.kind === 'kitReview'),
    ).toBe(false);
  });
});

describe('plan order, budget and ids (§10.3.2, §10.3.3)', () => {
  it('sorts by fire time, then threshold, then key', () => {
    const plan = planReminders(input({ nextKitReviewOn: '2027-03-14' }));
    const sorted = [...plan].sort((a, b) =>
      a.fireAtLocal < b.fireAtLocal ? -1 : a.fireAtLocal > b.fireAtLocal ? 1 : 0,
    );
    expect(plan.map((r) => r.fireAtLocal)).toEqual(sorted.map((r) => r.fireAtLocal));
  });

  it('keeps at most 60, the kit review always included, then the soonest', () => {
    const batches = Array.from({ length: 80 }, (_, i) =>
      makeBatch(`b_${String(i).padStart(2, '0')}`, {
        productId: 'p_atum',
        locationId: 'loc_pantry',
        quantity: 1,
        expiryDate: `2027-${String((i % 12) + 1).padStart(2, '0')}-${String((i % 28) + 1).padStart(2, '0')}`,
        expiryPrecision: 'day',
      }),
    );
    const plan = planReminders(input({ batches, nextKitReviewOn: '2028-11-24' }));
    expect(plan.length).toBeGreaterThan(60);
    const { selected, truncated } = selectForBudget(plan);
    expect(selected).toHaveLength(60);
    expect(truncated).toBe(true);
    expect(selected[0]?.key).toBe('kit:2028-11-24');
    const rest = plan.filter((r) => r.kind !== 'kitReview').slice(0, 59);
    expect(selected.slice(1)).toEqual(rest);
  });

  it('under the budget everything is kept and nothing is truncated', () => {
    const plan = planReminders(input({ nextKitReviewOn: '2027-03-14' }));
    expect(plan.length).toBeLessThanOrEqual(60);
    expect(selectForBudget(plan)).toEqual({
      selected: [
        plan.find((r) => r.kind === 'kitReview'),
        ...plan.filter((r) => r.kind !== 'kitReview'),
      ],
      truncated: false,
    });
  });

  it('ids are FNV-1a 32 of the key, 31 bits: the worked examples', () => {
    expect(fnv1a32('')).toBe(0x811c9dc5);
    expect(notificationIdOf('exp:2027-03-31:30')).toBe(1228675351);
    expect(notificationIdOf('kit:2027-03-14')).toBe(1509084362);
  });

  it('a collision gives the later key id + 1; a stored row keeps its id', () => {
    const a = 'exp:2027-03-31:30';
    const b = 'exp:2027-03-31:7';
    const forced = assignIds([a, b], new Map([[b, notificationIdOf(a)]]));
    // b keeps its stored id (equal to a's hash), so a, the new key, moves up by one.
    expect(forced.get(b)).toBe(1228675351);
    expect(forced.get(a)).toBe(1228675352);
    const fresh = assignIds([a, b], new Map());
    expect(fresh.get(a)).toBe(1228675351);
    expect(fresh.get(b)).toBe(notificationIdOf(b));
  });

  it('titles follow the threshold position', () => {
    expect(thresholdPosition(sampleSettings.alertThresholds, 90)).toBe('first');
    expect(thresholdPosition(sampleSettings.alertThresholds, 30)).toBe('second');
    expect(thresholdPosition(sampleSettings.alertThresholds, 7)).toBe('last');
  });
});

describe('dueReminders: the in-app list (§10.3.7)', () => {
  it('lists the latest passed threshold per due date, within 30 days of the due date', () => {
    const due = dueReminders(input());
    const keys = due.map((r) => r.key);
    // Leite (28 Nov) and Bolachas (30 Nov) are inside 7 days; Paracetamol expired 24 days ago.
    expect(keys).toContain('exp:2026-11-28:7');
    expect(keys).toContain('exp:2026-11-30:7');
    expect(keys).toContain('exp:2026-10-31:7');
    expect(keys).not.toContain('exp:2026-11-28:30');
    // Esparguete (31 Dec, 37 days): the 90-day threshold has passed, 30 has not.
    expect(keys).toContain('exp:2026-12-31:90');
    // Jerrican: refill by 12 Dec (18 days) → the 30-day threshold.
    expect(keys).toContain('refill:2026-12-12:30');
    expect(due.every((r) => r.fireAtLocal <= `${TODAY}T10:00`)).toBe(true);
  });

  it('drops a due date more than 30 days old', () => {
    const due = dueReminders(input({ today: '2026-12-01', nowLocal: '2026-12-01T10:00' }));
    expect(due.map((r) => r.key)).not.toContain('exp:2026-10-31:7');
  });

  it('includes the kit review once its date has come', () => {
    expect(dueReminders(input({ nextKitReviewOn: '2026-11-24' })).map((r) => r.key)).toContain(
      'kit:2026-11-24',
    );
    expect(dueReminders(input({ nextKitReviewOn: '2026-11-25' })).map((r) => r.key)).not.toContain(
      'kit:2026-11-25',
    );
  });
});
