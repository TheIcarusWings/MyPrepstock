// SPDX-License-Identifier: GPL-3.0-only
// The native backend (docs/architecture.md 10.3, 10.3.6): `@capacitor/local-notifications`, loaded
// with a dynamic import so the PWA bundle carries no native bridge code (§3.2 rule 3).
//   - Everything is scheduled on the device: AlarmManager on Android, UNUserNotificationCenter on
//     iOS. No FCM, no Play Services, no server.
//   - Android: inexact alarms only. The manifest removes SCHEDULE_EXACT_ALARM and USE_EXACT_ALARM
//     (T3) and nothing here asks for them (no `changeExactNotificationSetting`). With
//     `allowWhileIdle` the plugin falls back to an inexact alarm, which may arrive late in Doze.
//   - Android 13+: POST_NOTIFICATIONS is requested only by `requestPermission()`, which the
//     pre-permission sheet and the Settings switch call; never at start or in onboarding.
//   - One channel, id `reminders`, default importance, created before the first schedule.
import type { PermissionState } from '@capacitor/core';
import type { NotificationPermission } from '../../domain/types';
import type { Platform } from '../platform/types';
import type { NotificationBackend, NotificationExtra } from './types';

export const CHANNEL_ID = 'reminders';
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
        notifications: items.map((item) => ({
          id: item.id,
          title: item.title,
          body: item.body,
          schedule: { at: item.at, allowWhileIdle: true },
          extra: item.extra,
          ...(platform === 'android' ? { channelId: CHANNEL_ID } : {}),
        })),
      });
    },
    async cancel(ids) {
      if (ids.length === 0) return;
      await LocalNotifications.cancel({ notifications: ids.map((id) => ({ id })) });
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
