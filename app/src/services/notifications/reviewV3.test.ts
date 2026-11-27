// SPDX-License-Identifier: GPL-3.0-only
// Final review of schema versions 2 and 3: reminders follow a change to a location (go-bag G 7.1:
// the text names the place and the bags, and a tap opens Expiring on the bag), and batches that
// were merged or removed no longer have a pending reminder (docs/architecture.md 10.3.4).
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { addStock, editBatch, expiringAction, removeBatch, setBagFlag } from '../../data/operations';
import { locationsRepository, settingsRepository } from '../../data/repositories';
import { NOTIFICATION_BUDGET } from '../../domain/reminders';
import { initI18n } from '../../i18n';
import { type Harness, loadSample, setupData } from '../../test/dataHarness';
import { createFakeNotificationBackend, type FakeNotificationBackend } from './backend.fake';
import { createNotificationScheduler, type LocalTime } from './scheduler';
import { attachNotificationTriggers } from './triggers';
import type { NotificationScheduler, ReconcileReason } from './types';

let h: Harness;
let backend: FakeNotificationBackend;
let scheduler: NotificationScheduler;

const time: LocalTime = {
  nowLocal: () => '2026-11-24T10:00',
  localDateOf: (instant) => instant.slice(0, 10),
  toDate: (local) => new Date(`${local}:00.000Z`),
};

beforeAll(() => initI18n('en'));
beforeEach(async () => {
  h = await setupData();
  await loadSample();
  backend = createFakeNotificationBackend();
  scheduler = createNotificationScheduler({ backend, clock: h.clock, time, debounceMs: 10 });
  backend.setPermission('granted');
  await settingsRepository.update({ remindersEnabled: true });
});

const pendingFor = (batchId: string) =>
  [...backend.pending.values()].filter((p) => p.extra.key.includes(batchId) || p.extra.key.startsWith('snooze:'));

describe('a change to a location reaches the pending reminders', () => {
  it.each([
    ['renaming a place', () => locationsRepository.rename('loc_pantry', 'Larder')],
    ['turning a place into a bag', () => setBagFlag('loc_pantry', true)],
  ])('%s asks for a reconcile', async (_label, change) => {
    const calls: ReconcileReason[] = [];
    const spy: NotificationScheduler = {
      ...scheduler,
      reconcile: async (reason) => {
        calls.push(reason);
      },
      reconcileSoon: async (reason) => {
        calls.push(reason);
      },
    };
    const stop = attachNotificationTriggers({ onResume: () => () => undefined }, spy, time);
    await vi.waitFor(() => expect(calls).toContain('start'));
    // Let the first value of each live query arrive (the state at start is already planned).
    await new Promise((r) => setTimeout(r, 30));
    const before = calls.length;
    await change();
    await vi.waitFor(() => expect(calls.slice(before)).toContain('dataChange'));
    stop();
  });
});

describe('batches that are gone have no pending reminder', () => {
  it('a merged batch, a removed batch and a snoozed batch that was merged are cancelled; the cap holds', async () => {
    // Two dates of one product, both inside the reminder window.
    const added = await addStock({
      kind: 'known', productId: 'p_atum', expiry: { type: 'none' }, quantity: 1, locationId: 'loc_pantry',
      lines: [
        { expiry: { type: 'day', date: '2027-02-10' }, quantity: 2 },
        { expiry: { type: 'day', date: '2027-02-20' }, quantity: 3 },
      ],
    });
    const [first, second] = added.lines.map((l) => l.batchId) as [string, string];
    await expiringAction(first, 'snooze');
    await scheduler.reconcile('dataChange');
    const keys = () => [...backend.pending.values()].map((p) => p.extra.key);
    expect(keys().some((k) => k.startsWith('exp:2027-02-10:'))).toBe(true);
    expect(keys().some((k) => k.startsWith('exp:2027-02-20:'))).toBe(true);
    expect(pendingFor(first).some((p) => p.extra.key.startsWith(`snooze:${first}:`))).toBe(true);

    // The first date is corrected to the second: the batch is merged away.
    const merged = await editBatch(first, { expiry: { type: 'day', date: '2027-02-20' } });
    expect(merged.mergedInto).toBe(second);
    await scheduler.reconcile('dataChange');
    expect(keys().some((k) => k.startsWith('exp:2027-02-10:'))).toBe(false);
    expect(keys().some((k) => k.startsWith(`snooze:${first}:`))).toBe(false);
    expect(keys().some((k) => k.startsWith('exp:2027-02-20:'))).toBe(true);

    await removeBatch(second, 'discard');
    await scheduler.reconcile('dataChange');
    expect(keys().some((k) => k.startsWith('exp:2027-02-20:'))).toBe(false);
    expect(backend.pending.size).toBeLessThanOrEqual(NOTIFICATION_BUDGET);
  });
});
