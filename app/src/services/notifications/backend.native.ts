// SPDX-License-Identifier: GPL-3.0-only
// The native backend (docs/architecture.md 10.3, 10.3.6): `@capacitor/local-notifications`, loaded
// with a dynamic import so the PWA bundle carries no native bridge code (§3.2 rule 3).
//   - Everything is scheduled on the device: AlarmManager on Android, UNUserNotificationCenter on
//     iOS. No FCM, no Play Services, no server.
//   - Android: inexact alarms only. The manifest removes SCHEDULE_EXACT_ALARM and USE_EXACT_ALARM
//     (T3) and nothing here asks for them (no `changeExactNotificationSetting`). Since plugin 8.3.0
//     `isExactNotification` defaults to true, and on API 31+ `schedule()` then opens the system
//     "Alarms & reminders" screen before scheduling. Every notification therefore sets
//     `isExactNotification: false`, which schedules an inexact alarm outright (with
//     `allowWhileIdle` it may still arrive late in Doze). `update()` is never called.
//   - Android 13+: POST_NOTIFICATIONS is requested only by `requestPermission()`, which the
//     pre-permission sheet and the Settings switch call; never at start or in onboarding.
//   - One channel, id `reminders`, default importance, created before the first schedule.
import type { PermissionState } from '@capacitor/core';
import type { NotificationPermission } from '../../domain/types';
import type { Platform } from '../platform/types';
import type { NotificationBackend, NotificationExtra, ScheduledItem } from './types';

export const CHANNEL_ID = 'reminders';

/** The plugin payload of one item (exported for the unit test of the no-exact-alarm rule). */
export function toNativeNotification(item: ScheduledItem, platform: Exclude<Platform, 'web'>) {
  return {
    id: item.id,
    title: item.title,
    body: item.body,
    schedule: { at: item.at, allowWhileIdle: true },
    // §10.3.6 rule 1: never an exact alarm, never the "Alarms & reminders" screen.
    isExactNotification: false,
    extra: item.extra,
    ...(platform === 'android' ? { channelId: CHANNEL_ID } : {}),
  };
}
/** Android `Importance` 3 = default. */
const IMPORTANCE_DEFAULT = 3;

function toPermission(state: PermissionState): NotificationPermission {
  if (state === 'granted') return 'granted';
  if (state === 'denied') return 'denied';
  return 'prompt';
}

function isExtra(value: unknown): value is NotificationExtra {
  const v = value as Partial<NotificationExtra> | null | undefined;
  return typeof v?.key === 'string' && typeof v.route === 'string';
}

export async function createNativeNotificationBackend(
  platform: Exclude<Platform, 'web'>,
  /** The translated channel name, read when the channel is created. */
  channelName: () => Promise<string>,
): Promise<NotificationBackend> {
  const { LocalNotifications } = await import('@capacitor/local-notifications');
  let channel: Promise<void> | null = null;
  const ensureChannel = (): Promise<void> => {
    if (platform !== 'android') return Promise.resolve();
    channel ??= (async () => {
      await LocalNotifications.createChannel({
        id: CHANNEL_ID,
        name: await channelName(),
        importance: IMPORTANCE_DEFAULT,
      });
    })().catch((error: unknown) => {
      channel = null;
      throw error;
    });
    return channel;
  };

  return {
    supportsSystemNotifications: true,
    async checkPermission() {
      return toPermission((await LocalNotifications.checkPermissions()).display);
    },
    async requestPermission() {
      return toPermission((await LocalNotifications.requestPermissions()).display);
    },
    async getPending() {
      return (await LocalNotifications.getPending()).notifications.map((n) => ({ id: n.id }));
    },
    async schedule(items) {
      if (items.length === 0) return;
      await ensureChannel();
      await LocalNotifications.schedule({
        notifications: items.map((item) => toNativeNotification(item, platform)),
      });
    },
    async cancel(ids) {
      if (ids.length === 0) return;
      await LocalNotifications.cancel({ notifications: ids.map((id) => ({ id })) });
    },
    async clearDelivered() {
      await LocalNotifications.removeAllDeliveredNotifications();
    },
    onAction(cb) {
      // The plugin keeps the tap that launched the app until the first listener is added.
      const handle = LocalNotifications.addListener(
        'localNotificationActionPerformed',
        (action) => {
          const extra: unknown = action.notification.extra;
          if (isExtra(extra)) cb(extra);
        },
      );
      return () => {
        void handle.then((h) => h.remove());
      };
    },
  };
}
