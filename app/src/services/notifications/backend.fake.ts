// SPDX-License-Identifier: GPL-3.0-only
// Deterministic in-memory NotificationBackend for tests and for `?fake=notifications`
// (docs/architecture.md 3.2 rule 4, 17): records every call, keeps a pending list, and lets a test
// change the permission or tap a notification.
import type { NotificationPermission } from '../../domain/types';
import type { NotificationBackend, NotificationExtra, ScheduledItem } from './types';

export interface FakeNotificationOptions {
  /** Default true (a native target). */
  supportsSystemNotifications?: boolean;
  /** The permission before any request. Default 'prompt'. */
  permission?: NotificationPermission;
  /** What the system prompt answers. Default 'granted'. */
  requestResult?: NotificationPermission;
}

export interface FakeNotificationBackend extends NotificationBackend {
  /** Pending notifications by id. */
  readonly pending: Map<number, ScheduledItem>;
  /** Notifications shown in the tray (a test moves pending ones here with `deliver`). */
  readonly delivered: Map<number, ScheduledItem>;
  readonly calls: {
    scheduled: number[][];
    cancelled: number[][];
    requests: number;
    clearedDelivered: number;
  };
  setPermission(permission: NotificationPermission): void;
  /** Simulates the OS showing a pending notification. */
  deliver(id: number): void;
  /** Simulates the user tapping a notification. */
  tap(extra: NotificationExtra): void;
}

export function createFakeNotificationBackend(
  options: FakeNotificationOptions = {},
): FakeNotificationBackend {
  const supports = options.supportsSystemNotifications ?? true;
  let permission: NotificationPermission = supports
    ? (options.permission ?? 'prompt')
    : 'unsupported';
  const pending = new Map<number, ScheduledItem>();
  const listeners = new Set<(extra: NotificationExtra) => void>();
  const delivered = new Map<number, ScheduledItem>();
  const calls: FakeNotificationBackend['calls'] = {
    scheduled: [],
    cancelled: [],
    requests: 0,
    clearedDelivered: 0,
  };
  return {
    supportsSystemNotifications: supports,
    pending,
    delivered,
    calls,
    async checkPermission() {
      return permission;
    },
    async requestPermission() {
      calls.requests += 1;
      if (!supports) return 'unsupported';
      // The system asks once; after that the stored answer is returned.
      if (permission === 'prompt') permission = options.requestResult ?? 'granted';
      return permission;
    },
    async getPending() {
      return [...pending.keys()].map((id) => ({ id }));
    },
    async schedule(items) {
      if (!supports || permission !== 'granted') throw new Error('Notifications are not allowed');
      calls.scheduled.push(items.map((i) => i.id));
      for (const item of items) pending.set(item.id, item);
    },
    async cancel(ids) {
      calls.cancelled.push([...ids]);
      for (const id of ids) pending.delete(id);
    },
    async clearDelivered() {
      calls.clearedDelivered += 1;
      delivered.clear();
    },
    deliver(id) {
      const item = pending.get(id);
      if (!item) return;
      pending.delete(id);
      delivered.set(id, item);
    },
    onAction(cb) {
      listeners.add(cb);
      return () => {
        listeners.delete(cb);
      };
    },
    setPermission(next) {
      permission = next;
    },
    tap(extra) {
      listeners.forEach((cb) => cb(extra));
    },
  };
}
