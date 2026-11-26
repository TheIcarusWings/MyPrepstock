// SPDX-License-Identifier: GPL-3.0-only
// B1 (final review rc1): the plugin defaults `isExactNotification` to true, which on Android 12+
// opens the system "Alarms & reminders" screen on every schedule() call. §10.3.6 rule 1: inexact only.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ScheduledItem } from './types';

const plugin = vi.hoisted(() => ({
  schedule: vi.fn(async () => ({ notifications: [] })),
  update: vi.fn(async () => ({ notifications: [] })),
  createChannel: vi.fn(async () => undefined),
  cancel: vi.fn(async () => undefined),
  removeAllDeliveredNotifications: vi.fn(async () => undefined),
  getPending: vi.fn(async () => ({ notifications: [] })),
  checkPermissions: vi.fn(async () => ({ display: 'granted' })),
  requestPermissions: vi.fn(async () => ({ display: 'granted' })),
  addListener: vi.fn(async () => ({ remove: async () => undefined })),
}));
vi.mock('@capacitor/local-notifications', () => ({ LocalNotifications: plugin }));

import { createNativeNotificationBackend, toNativeNotification } from './backend.native';

const item = (id: number): ScheduledItem => ({
  id,
  title: `t${id}`,
  body: `b${id}`,
  at: new Date(Date.UTC(2027, 2, 1, 9, 0)),
  extra: { key: `exp:2027-03-31:${id}`, route: '/expiring' },
});

beforeEach(() => {
  vi.clearAllMocks();
});

describe('native notification backend: no exact alarms (B1, §10.3.6)', () => {
  it.each(['android', 'ios'] as const)(
    'every scheduled notification on %s sets isExactNotification to false',
    async (platform) => {
      const backend = await createNativeNotificationBackend(platform, async () => 'Reminders');
      await backend.schedule([item(1), item(2), item(3)]);
      expect(plugin.schedule).toHaveBeenCalledTimes(1);
      const [options] = plugin.schedule.mock.calls[0] as unknown as [
        { notifications: Array<Record<string, unknown>> },
      ];
      expect(options.notifications).toHaveLength(3);
      for (const n of options.notifications) {
        expect(n.isExactNotification).toBe(false);
        expect(n).not.toHaveProperty('isExactMandatory');
      }
      // update() never runs: it could not carry the flag through a schedule() prompt either way.
      expect(plugin.update).not.toHaveBeenCalled();
    },
  );

  it('the mapped payload keeps the inexact, idle-allowed schedule and the channel', () => {
    const n = toNativeNotification(item(7), 'android');
    expect(n).toMatchObject({
      id: 7,
      isExactNotification: false,
      schedule: { allowWhileIdle: true },
      channelId: 'reminders',
    });
    expect(toNativeNotification(item(7), 'ios')).not.toHaveProperty('channelId');
  });

  it('clearDelivered removes the delivered notifications from the tray', async () => {
    const backend = await createNativeNotificationBackend('android', async () => 'Reminders');
    await backend.clearDelivered();
    expect(plugin.removeAllDeliveredNotifications).toHaveBeenCalledTimes(1);
  });
});
