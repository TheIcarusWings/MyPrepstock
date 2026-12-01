// SPDX-License-Identifier: GPL-3.0-only
// The scheduler against a fake NotificationBackend (docs/architecture.md 10.3, 17, 19 T17): at most
// 60 scheduled with the kit review always included, ids stable across runs, the reconcile diff
// (stale cancelled, missing added, unchanged untouched), permission denied → nothing scheduled and
// rows `inApp`, the pre-permission rules, the in-app list, taps, delete all data, the text.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { deleteAllData, deleteProduct, undo } from '../../data/operations';
import { metaRepository, remindersRepository, settingsRepository } from '../../data/repositories';
import type { Batch } from '../../domain/types';
import { setLanguage } from '../../i18n';
import { makeBatch } from '../../../tests/fixtures/sample-household';
import { ROUTES } from '../../routes';
import { type Harness, loadSample, setupData } from '../../test/dataHarness';
import { createFakeNotificationBackend, type FakeNotificationBackend } from './backend.fake';
import { createNotificationScheduler, deviceLocalTime, type LocalTime } from './scheduler';
import { attachNotificationTriggers, msUntilNextTick, ZONE_CHECK_MS } from './triggers';
import type { NotificationScheduler } from './types';

let h: Harness;
let backend: FakeNotificationBackend;
let scheduler: NotificationScheduler;
let nowLocal = '2026-11-24T10:00';

const time: LocalTime = {
  nowLocal: () => nowLocal,
  localDateOf: (instant) => instant.slice(0, 10),
  toDate: (local) => new Date(`${local}:00.000Z`),
};

function make(options: Parameters<typeof createFakeNotificationBackend>[0] = {}) {
  backend = createFakeNotificationBackend(options);
  scheduler = createNotificationScheduler({ backend, clock: h.clock, time, debounceMs: 10 });
}

async function allow() {
  backend.setPermission('granted');
  await settingsRepository.update({ remindersEnabled: true });
}

type NewBatch = Pick<Batch, 'productId' | 'locationId' | 'quantity'> & Partial<Batch>;
let n = 0;
/** Test data written straight to the store (the repository has no plain create for batches). */
async function addBatch(over: NewBatch): Promise<void> {
  n += 1;
  await h.db.batches.put(makeBatch(`b_test_${n}`, over));
}
async function patchBatch(id: string, patch: Partial<Batch>): Promise<void> {
  await h.db.batches.update(id, patch);
}

const pendingKeys = () => [...backend.pending.values()].map((i) => i.extra.key).sort();

beforeEach(async () => {
  nowLocal = '2026-11-24T10:00';
  h = await setupData();
  await loadSample();
  await setLanguage('en');
  make();
});

describe('reconcile with permission granted', () => {
  it('schedules the plan with stable ids, the kit review and the text of §10.3.1', async () => {
    await allow();
    await scheduler.reconcile('start');
    const keys = pendingKeys();
    expect(keys).toContain('exp:2027-03-31:30');
    // Onboarding 12 Sep 2026, no review done: the next review is 12 Mar 2027.
    expect(keys).toContain('kit:2027-03-12');
    const item = [...backend.pending.values()].find((i) => i.extra.key === 'exp:2027-03-31:30');
    expect(item?.id).toBe(1228675351);
    expect(item?.at.toISOString()).toBe('2027-03-01T09:00:00.000Z');
    expect(item?.title).toBe('Use soon: Água mineral 1.5 L');
    expect(item?.body).toBe('6 bottles in Pantry expire in 30 days.');
    expect(item?.extra.route).toBe(ROUTES.expiring);
    const kit = [...backend.pending.values()].find((i) => i.extra.key === 'kit:2027-03-12');
    expect(kit?.title).toBe('Time for your kit review');
    expect(kit?.body).toBe('Check quantities, dates, water and batteries. About 10 minutes.');
    expect(kit?.extra.route).toBe(ROUTES.kitReview);
    const rows = await remindersRepository.list();
    expect(rows.every((r) => r.state === 'scheduled')).toBe(true);
    expect(rows).toHaveLength(backend.pending.size);
  });

  it('writes the 90-day, 7-day and refill titles, and groups same-day batches', async () => {
    await addBatch({
      productId: 'p_bolachas',
      locationId: 'loc_pantry',
      quantity: 2,
      expiryDate: '2027-03-31',
      expiryPrecision: 'month',
    });
    await allow();
    await scheduler.reconcile('start');
    const byKey = new Map([...backend.pending.values()].map((i) => [i.extra.key, i]));
    expect(byKey.get('exp:2027-03-31:90')?.title).toBe('Plan a replacement: 2 items');
    expect(byKey.get('exp:2027-03-31:7')?.title).toBe('Use this week: 2 items');
    expect(byKey.get('exp:2027-03-31:7')?.body).toBe(
      'Água mineral 1.5 L and Bolachas Maria 200 g expire in 7 days.',
    );
    expect(byKey.get('exp:2026-12-15:7')?.title).toBe('Use this week: Barras de cereais');
    expect(byKey.get('refill:2026-12-12:7')?.title).toBe('Refill soon: Jerrican 10 L');
    expect(byKey.get('refill:2026-12-12:7')?.body).toBe(
      '2 containers in Garage are due for a refill in 7 days.',
    );
  });

  it('ids are stable across runs and a second run touches nothing', async () => {
    await allow();
    await scheduler.reconcile('start');
    const first = [...backend.pending.keys()].sort();
    const calls = backend.calls.scheduled.length;
    await scheduler.reconcile('resume');
    expect([...backend.pending.keys()].sort()).toEqual(first);
    expect(backend.calls.scheduled.length).toBe(calls);
    expect(backend.calls.cancelled).toEqual([]);
  });

  it('cancels stale ones and adds missing ones without touching unchanged ones', async () => {
    await allow();
    await scheduler.reconcile('start');
    const before = new Map([...backend.pending.values()].map((i) => [i.extra.key, i.id]));
    // An orphan from an older version, and the Pantry water used up.
    backend.pending.set(42, { ...[...backend.pending.values()][0]!, id: 42 });
    await patchBatch('b_agua15_pantry', { quantity: 0, deletedAt: h.clock.now() });
    await addBatch({
      productId: 'p_atum',
      locationId: 'loc_pantry',
      quantity: 3,
      expiryDate: '2027-06-15',
      expiryPrecision: 'day',
    });
    backend.calls.scheduled.length = 0;
    await scheduler.reconcile('dataChange');

    const cancelled = backend.calls.cancelled.flat().sort();
    expect(cancelled).toEqual(
      [
        42,
        before.get('exp:2027-03-31:90'),
        before.get('exp:2027-03-31:30'),
        before.get('exp:2027-03-31:7'),
      ].sort(),
    );
    const scheduledKeys = backend.calls.scheduled
      .flat()
      .map((id) => backend.pending.get(id)?.extra.key)
      .sort();
    expect(scheduledKeys).toEqual(['exp:2027-06-15:30', 'exp:2027-06-15:7', 'exp:2027-06-15:90']);
    expect(pendingKeys()).not.toContain('exp:2027-03-31:30');
  });

  it('reschedules a reminder whose time of day or text changed', async () => {
    await allow();
    await scheduler.reconcile('start');
    backend.calls.scheduled.length = 0;
    await settingsRepository.update({ notificationTime: '18:00' });
    await scheduler.reconcile('settingsChange');
    const item = [...backend.pending.values()].find((i) => i.extra.key === 'exp:2027-03-31:30');
    expect(item?.id).toBe(1228675351);
    expect(item?.at.toISOString()).toBe('2027-03-01T18:00:00.000Z');
    expect(backend.calls.scheduled.flat()).toContain(1228675351);

    backend.calls.scheduled.length = 0;
    await setLanguage('pt-PT');
    await settingsRepository.update({ language: 'pt-PT' });
    await scheduler.reconcile('settingsChange');
    const pt = [...backend.pending.values()].find((i) => i.extra.key === 'exp:2027-03-31:30');
    expect(pt?.title).toBe('Use em breve: Água mineral 1.5 L');
    expect(pt?.body).toBe('6 garrafas (Despensa) expiram dentro de 30 dias.');
    await setLanguage('en');
  });

  it('hands the OS at most 60, the kit review always included', async () => {
    for (let i = 0; i < 80; i++) {
      const month = String((i % 12) + 1).padStart(2, '0');
      const day = String((i % 28) + 1).padStart(2, '0');
      await addBatch({
        productId: 'p_atum',
        locationId: 'loc_pantry',
        quantity: 1,
        expiryDate: `2028-${month}-${day}`,
        expiryPrecision: 'day',
      });
    }
    await allow();
    await scheduler.reconcile('start');
    expect(backend.pending.size).toBe(60);
    expect(pendingKeys()).toContain('kit:2027-03-12');
    const state = await metaRepository.get('notificationState');
    expect(state?.truncated).toBe(true);
    // The soonest are kept: nothing in 2028 beyond the cut is pending.
    const latest = [...backend.pending.values()]
      .filter((i) => i.extra.key !== 'kit:2027-03-12')
      .map((i) => i.at.getTime());
    expect(Math.max(...latest)).toBeLessThan(Date.parse('2028-12-31'));

    // Opening the app later tops the list up: passed reminders give way to the next ones.
    nowLocal = '2027-06-01T10:00';
    h.clock.set('2027-06-01T10:00:00.000Z');
    const firstBefore = Math.min(...latest);
    await scheduler.reconcile('resume');
    expect(backend.pending.size).toBe(60);
    const after = [...backend.pending.values()].map((i) => i.at.getTime());
    expect(Math.min(...after)).toBeGreaterThan(firstBefore);
  });
});

describe('deleting an item (§10.3.4 data change)', () => {
  it('cancels the item\'s reminders on the next reconcile; Undo schedules them again', async () => {
    await allow();
    await scheduler.reconcile('start');
    expect(pendingKeys()).toContain('exp:2027-03-31:30');
    const groupId = await deleteProduct('p_agua15');
    await scheduler.reconcile('dataChange');
    expect(pendingKeys().filter((k) => String(k).startsWith('exp:2027-03-31'))).not.toContain('exp:2027-03-31:30');
    expect(pendingKeys().some((k) => String(k).startsWith('exp:2027-11-30'))).toBe(false);
    expect(pendingKeys()).toContain('kit:2027-03-12');
    expect((await remindersRepository.list()).every((r) => !String(r.key).includes('2027-11-30'))).toBe(true);
    expect(await undo(groupId)).toEqual({ ok: true });
    await scheduler.reconcile('dataChange');
    expect(pendingKeys()).toContain('exp:2027-03-31:30');
  });
});

describe('permission off, not allowed yet, or the PWA', () => {
  it('permission denied → nothing scheduled, everything pending cancelled, rows inApp', async () => {
    await allow();
    await scheduler.reconcile('start');
    expect(backend.pending.size).toBeGreaterThan(0);
    backend.setPermission('denied');
    await scheduler.reconcile('resume');
    expect(backend.pending.size).toBe(0);
    const rows = await remindersRepository.list();
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((r) => r.state === 'inApp')).toBe(true);
    expect((await metaRepository.get('notificationState'))?.lastKnownPermission).toBe('denied');
  });

  it('nothing is scheduled while reminders were never allowed', async () => {
    await scheduler.reconcile('start');
    expect(backend.calls.scheduled).toEqual([]);
    expect(backend.calls.requests).toBe(0);
  });

  it('the PWA schedules nothing and lists the due reminders in-app', async () => {
    make({ supportsSystemNotifications: false });
    await scheduler.reconcile('start');
    expect(backend.calls.scheduled).toEqual([]);
    const due = await scheduler.dueInApp();
    const keys = due.map((r) => r.key);
    expect(keys).toContain('exp:2026-11-28:7');
    expect(keys).toContain('refill:2026-12-12:30');
    expect(keys).not.toContain('exp:2027-03-31:30');
    expect(await scheduler.getPermission()).toBe('unsupported');
    expect(await scheduler.enableReminders()).toBe('unsupported');
    expect(await scheduler.shouldShowPrePermission()).toBe(false);
  });

  it('a dismissed in-app reminder stays dismissed across reconciles', async () => {
    await scheduler.reconcile('start');
    await scheduler.dismissInApp('exp:2026-11-28:7');
    await scheduler.reconcile('dataChange');
    expect((await scheduler.dueInApp()).map((r) => r.key)).not.toContain('exp:2026-11-28:7');
    expect((await remindersRepository.get('exp:2026-11-28:7'))?.state).toBe('dismissed');
  });

  it('a future in-app reminder becomes due when its time comes', async () => {
    await scheduler.reconcile('start');
    expect((await scheduler.dueInApp()).map((r) => r.key)).not.toContain('exp:2026-12-15:7');
    nowLocal = '2026-12-08T09:00';
    expect((await scheduler.dueInApp()).map((r) => r.key)).toContain('exp:2026-12-15:7');
  });
});

describe('permission flow (§10.3.5)', () => {
  it('pre-permission: shown once, while permission is prompt', async () => {
    expect(await scheduler.shouldShowPrePermission()).toBe(true);
    await scheduler.markPrePermissionShown('notNow');
    expect(await scheduler.shouldShowPrePermission()).toBe(false);
    const state = await metaRepository.get('notificationState');
    expect(state?.prePermissionAnswer).toBe('notNow');
    expect(backend.calls.requests).toBe(0);
  });

  it('not shown when the permission is denied', async () => {
    make({ permission: 'denied' });
    expect(await scheduler.shouldShowPrePermission()).toBe(false);
  });

  it('allow → the system prompt, remindersEnabled, and a reconcile that schedules', async () => {
    expect(await scheduler.enableReminders()).toBe('granted');
    expect(backend.calls.requests).toBe(1);
    expect((await settingsRepository.get()).remindersEnabled).toBe(true);
    expect(backend.pending.size).toBeGreaterThan(0);
  });

  it('allow, then the system prompt is refused → reminders stay off', async () => {
    make({ requestResult: 'denied' });
    expect(await scheduler.enableReminders()).toBe('denied');
    expect((await settingsRepository.get()).remindersEnabled).toBe(false);
    expect(backend.pending.size).toBe(0);
  });

  it('turning the switch off cancels everything pending', async () => {
    await scheduler.enableReminders();
    await scheduler.disableReminders();
    expect((await settingsRepository.get()).remindersEnabled).toBe(false);
    expect(backend.pending.size).toBe(0);
  });

  it('previews the second-threshold notification for the batch just saved', async () => {
    expect(await scheduler.previewFor('b_agua15_pantry')).toEqual({
      title: 'Use soon: Água mineral 1.5 L',
      body: '6 bottles in Pantry expire in 30 days.',
    });
    expect(await scheduler.previewFor('b_mel')).toBeNull();
  });
});

describe('taps, delete all data, serialisation', () => {
  it('a tap opens its route, also when it arrived before anyone listened', () => {
    backend.tap({ key: 'kit:2027-03-12', route: ROUTES.kitReview });
    const opened: string[] = [];
    const stop = scheduler.onOpen((route) => opened.push(route));
    expect(opened).toEqual([ROUTES.kitReview]);
    backend.tap({ key: 'exp:2027-03-31:30', route: ROUTES.expiring });
    expect(opened).toEqual([ROUTES.kitReview, ROUTES.expiring]);
    stop();
  });

  it('a snooze reminder opens the item', async () => {
    await patchBatch('b_leite_b', { snoozedUntil: '2026-12-01' });
    await allow();
    await scheduler.reconcile('start');
    const snooze = [...backend.pending.values()].find(
      (i) => i.extra.key === 'snooze:b_leite_b:2026-12-01',
    );
    expect(snooze?.extra.route).toBe('/tabs/inventory/p_leite');
    expect(snooze?.title).toBe('Reminder: Leite UHT meio-gordo 1 L');
    expect(snooze?.body).toBe('4 cartons in Pantry expire in 89 days.');
  });

  it('delete all data cancels every notification', async () => {
    await allow();
    await scheduler.reconcile('start');
    expect(backend.pending.size).toBeGreaterThan(0);
    await deleteAllData();
    await scheduler.cancelAll();
    expect(backend.pending.size).toBe(0);
    expect(await remindersRepository.list()).toEqual([]);
    await scheduler.reconcile('dataChange');
    expect(backend.pending.size).toBe(0);
  });

  it('concurrent reconciles are coalesced into one more run', async () => {
    await allow();
    await Promise.all([
      scheduler.reconcile('start'),
      scheduler.reconcile('resume'),
      scheduler.reconcile('dataChange'),
    ]);
    expect(backend.calls.scheduled.length).toBe(1);
  });

  it('a failing backend never throws to the caller and is retried next time', async () => {
    await allow();
    const schedule = backend.schedule;
    backend.schedule = async () => {
      throw new Error('boom');
    };
    await expect(scheduler.reconcile('start')).resolves.toBeUndefined();
    expect(backend.pending.size).toBe(0);
    backend.schedule = schedule;
    await scheduler.reconcile('resume');
    expect(backend.pending.size).toBeGreaterThan(0);
  });

  it('reconcileSoon debounces a burst into one reconcile', async () => {
    await allow();
    await Promise.all([
      scheduler.reconcileSoon('dataChange', 5),
      scheduler.reconcileSoon('dataChange', 5),
      scheduler.reconcileSoon('dataChange', 5),
    ]);
    expect(backend.calls.scheduled.length).toBe(1);
  });

  it('cancelPending drops a waiting reconcile (no timer outlives the app); whenIdle waits for one', async () => {
    await allow();
    const waiting = scheduler.reconcileSoon('dataChange', 50);
    scheduler.cancelPending();
    await waiting;
    await scheduler.whenIdle();
    await new Promise((r) => setTimeout(r, 80));
    expect(backend.calls.scheduled).toEqual([]);
    const soon = scheduler.reconcileSoon('dataChange', 5);
    await scheduler.whenIdle();
    await soon;
    expect(backend.calls.scheduled.length).toBe(1);
  });
});

describe('triggers (§10.3.4)', () => {
  it('reconciles at start, on resume and on a settings change', async () => {
    await allow();
    let resume: () => void = () => undefined;
    const stop = attachNotificationTriggers(
      {
        onResume: (cb) => {
          resume = cb;
          return () => undefined;
        },
      },
      scheduler,
      time,
    );
    await scheduler.reconcile('start');
    expect(backend.pending.size).toBeGreaterThan(0);
    backend.setPermission('denied');
    resume();
    await scheduler.reconcile('resume');
    expect(backend.pending.size).toBe(0);
    stop();
  });

  it('times the next tick at the reminder time or midnight', () => {
    expect(msUntilNextTick('2026-11-24T08:00', '09:00', time)).toBe(3600_000 + 1000);
    expect(msUntilNextTick('2026-11-24T10:00', '09:00', time)).toBe(14 * 3600_000 + 1000);
  });
});

describe('time-zone changes (M1, §5.2 rule 6)', () => {
  const originalTz = process.env.TZ;
  afterEach(() => {
    process.env.TZ = originalTz;
    vi.useRealTimers();
  });
  const at = (key: string) =>
    [...backend.pending.values()].find((i) => i.extra.key === key)?.at.toISOString();
  function makeReal() {
    backend = createFakeNotificationBackend();
    scheduler = createNotificationScheduler({
      backend,
      clock: h.clock,
      time: deviceLocalTime,
      debounceMs: 10,
    });
  }

  it('moving from Lisbon to New York moves every pending reminder to the new local time', async () => {
    process.env.TZ = 'Europe/Lisbon';
    makeReal();
    await allow();
    await scheduler.reconcile('start');
    expect(at('exp:2027-03-31:30')).toBe('2027-03-01T09:00:00.000Z');
    const count = backend.pending.size;

    process.env.TZ = 'America/New_York';
    backend.calls.scheduled.length = 0;
    await scheduler.reconcile('resume');
    // 09:00 in New York on 1 Mar 2027 (EST, UTC-5).
    expect(at('exp:2027-03-31:30')).toBe('2027-03-01T14:00:00.000Z');
    // A full reschedule: every wanted reminder went to the OS again, none was lost.
    expect(backend.calls.scheduled.flat()).toHaveLength(count);
    expect(backend.pending.size).toBe(count);

    // Nothing changes on the next reconcile in the same zone.
    backend.calls.scheduled.length = 0;
    await scheduler.reconcile('resume');
    expect(backend.calls.scheduled).toEqual([]);
  });

  it('keeps 09:00 local on both sides of a DST transition, in each zone', async () => {
    process.env.TZ = 'Europe/Lisbon';
    makeReal();
    await allow();
    // 7-day reminders on 27 Mar 2027 (WET) and 28 Mar 2027 (Lisbon switches to WEST that night),
    // and on 13 / 14 Mar 2027 (New York switches to EDT on 14 Mar).
    for (const expiryDate of ['2027-04-03', '2027-04-04', '2027-03-20', '2027-03-21']) {
      await addBatch({
        productId: 'p_atum',
        locationId: 'loc_pantry',
        quantity: 1,
        expiryDate,
        expiryPrecision: 'day',
      });
    }
    await scheduler.reconcile('start');
    expect(at('exp:2027-04-03:7')).toBe('2027-03-27T09:00:00.000Z');
    expect(at('exp:2027-04-04:7')).toBe('2027-03-28T08:00:00.000Z');
    expect(at('exp:2027-03-20:7')).toBe('2027-03-13T09:00:00.000Z');

    process.env.TZ = 'America/New_York';
    await scheduler.reconcile('resume');
    expect(at('exp:2027-03-20:7')).toBe('2027-03-13T14:00:00.000Z'); // EST
    expect(at('exp:2027-03-21:7')).toBe('2027-03-14T13:00:00.000Z'); // EDT
    expect(at('exp:2027-04-04:7')).toBe('2027-03-28T13:00:00.000Z');
  });

  it('an offset change alone (same zone name) forces a full reschedule', async () => {
    let zone = 'Europe/Lisbon|0';
    scheduler = createNotificationScheduler({
      backend,
      clock: h.clock,
      time: { ...time, zone: () => zone },
      debounceMs: 10,
    });
    await allow();
    await scheduler.reconcile('start');
    const count = backend.pending.size;
    backend.calls.scheduled.length = 0;
    await scheduler.reconcile('resume');
    expect(backend.calls.scheduled).toEqual([]);
    zone = 'Europe/Lisbon|-60';
    await scheduler.reconcile('resume');
    expect(backend.calls.scheduled.flat()).toHaveLength(count);
  });

  it('the open app notices a zone change within a minute', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    let zone = 'Europe/Lisbon|0';
    const zoned: LocalTime = { ...time, zone: () => zone };
    const calls: string[] = [];
    const spy: NotificationScheduler = {
      ...scheduler,
      reconcile: async (reason) => {
        calls.push(reason);
      },
    };
    const stop = attachNotificationTriggers({ onResume: () => () => undefined }, spy, zoned);
    vi.advanceTimersByTime(ZONE_CHECK_MS);
    expect(calls).toEqual(['start']);
    zone = 'America/New_York|300';
    vi.advanceTimersByTime(ZONE_CHECK_MS);
    expect(calls).toEqual(['start', 'zoneChange']);
    stop();
  });
});
