// SPDX-License-Identifier: GPL-3.0-only
// The PWA backend (docs/architecture.md 3.2, 10.3.7): schedules nothing. The browser offers no
// reliable offline notifications without a push server, so reminders are shown inside the app
// (the Dashboard card); neither the Notification API nor web push is used.
import type { NotificationBackend } from './types';

export function createWebNotificationBackend(): NotificationBackend {
  return {
    supportsSystemNotifications: false,
    checkPermission: async () => 'unsupported',
    requestPermission: async () => 'unsupported',
    getPending: async () => [],
    schedule: async () => undefined,
    cancel: async () => undefined,
    clearDelivered: async () => undefined,
    onAction: () => () => undefined,
  };
}
