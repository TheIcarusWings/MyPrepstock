// SPDX-License-Identifier: GPL-3.0-only
// Picks the NotificationBackend for the platform (docs/architecture.md 3.2): native local
// notifications on iOS and Android (a dynamic import), in-app only on the PWA, the fake with
// `?fake=notifications`.
import type { PlatformService } from '../platform/types';
import { createWebNotificationBackend } from './backend.web';
import type { FakeNotificationOptions } from './backend.fake';
import { channelName } from './text';
import type { NotificationBackend } from './types';

export { createNotificationScheduler, deviceLocalTime, type LocalTime } from './scheduler';
export { attachNotificationTriggers } from './triggers';
export type { NotificationBackend, NotificationScheduler } from './types';

/** Test hooks of the fake backend on `window` (only reachable when the `?fake=` flag is enabled). */
interface FakeNotificationsWindow {
  __mpFakeNotificationsOptions?: FakeNotificationOptions;
  __mpFakeNotifications?: NotificationBackend;
}

export async function createNotificationBackend(
  platform: Pick<PlatformService, 'platform' | 'capabilities'>,
  fake: ReadonlySet<string> = new Set(),
): Promise<NotificationBackend> {
  // A faked native platform runs in a browser, where the native plugin cannot: the fake goes with it.
  if (fake.has('notifications') || (fake.has('platform') && platform.platform !== 'web')) {
    const { createFakeNotificationBackend } = await import('./backend.fake');
    const hooks = (typeof window === 'undefined' ? {} : window) as FakeNotificationsWindow;
    const backend = createFakeNotificationBackend({
      supportsSystemNotifications: platform.capabilities.systemNotifications,
      ...hooks.__mpFakeNotificationsOptions,
    });
    hooks.__mpFakeNotifications = backend;
    return backend;
  }
  if (platform.platform === 'web' || !platform.capabilities.systemNotifications) {
    return createWebNotificationBackend();
  }
  const { createNativeNotificationBackend } = await import('./backend.native');
  return createNativeNotificationBackend(platform.platform, channelName);
}
