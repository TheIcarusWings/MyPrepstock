// SPDX-License-Identifier: GPL-3.0-only
// Notification scheduler contract: docs/architecture.md 10.3, ADR-0006. ui/ may import this file.
import type { Id, NotificationPermission, PlannedReminder } from '../../domain/types';

export type { NotificationPermission, PlannedReminder } from '../../domain/types';

/** What travels with a notification and comes back when it is tapped. */
export interface NotificationExtra {
  key: string;
  /** The app route the tap opens: Expiring, an item, or the Kit review. */
  route: string;
}

export interface ScheduledItem {
  id: number;
  title: string;
  body: string;
  /** Local wall-clock time of `fireAtLocal`. */
  at: Date;
  extra: NotificationExtra;
}

/** The OS side (§10.3): native local notifications, nothing on the PWA, or an in-memory fake. */
export interface NotificationBackend {
  /** False on the PWA: reminders are in-app only. */
  readonly supportsSystemNotifications: boolean;
  checkPermission(): Promise<NotificationPermission>;
  requestPermission(): Promise<NotificationPermission>;
  getPending(): Promise<Array<{ id: number }>>;
  schedule(items: ScheduledItem[]): Promise<void>;
  cancel(ids: number[]): Promise<void>;
  /** Removes every notification already shown in the system tray (Delete all data). */
  clearDelivered(): Promise<void>;
  onAction(cb: (extra: NotificationExtra) => void): () => void;
}

export type ReconcileReason =
  | 'start'
  | 'resume'
  | 'dataChange'
  | 'settingsChange'
  | 'permissionChange'
  | 'midnight'
  | 'zoneChange';

/** The example notification the pre-permission sheet shows for the item just saved. */
export interface NotificationPreview {
  title: string;
  body: string;
}

export interface NotificationScheduler {
  /** Recomputes the plan and makes the OS match it. Idempotent; calls are serialised and coalesced. */
  reconcile(reason: ReconcileReason): Promise<void>;
  /** `reconcile` after a quiet period (data changes come in bursts). Resolves when it has run. */
  reconcileSoon(reason: ReconcileReason, delayMs?: number): Promise<void>;
  getPermission(): Promise<NotificationPermission>;
  /** Called by the pre-permission sheet and by the Settings switch. */
  enableReminders(): Promise<NotificationPermission>;
  disableReminders(): Promise<void>;
  /** Reminders that are due and not dismissed, for the in-app list (rows in state `inApp`). */
  dueInApp(): Promise<PlannedReminder[]>;
  dismissInApp(key: string): Promise<void>;
  /** True once: after the first dated save, if the sheet was never shown and permission is 'prompt' or 'granted'. */
  shouldShowPrePermission(): Promise<boolean>;
  markPrePermissionShown(answer: 'allow' | 'notNow'): Promise<void>;
  /** The text of a real reminder for this batch (the pre-permission sheet's example). */
  previewFor(batchId: Id): Promise<NotificationPreview | null>;
  /**
   * Delete all data: every pending notification is cancelled, every delivered one is removed from
   * the tray and the plan cache emptied. Rejects when the OS could not be cleared.
   */
  cancelAll(): Promise<void>;
  /** A tapped notification's route. A tap that arrived before anyone listened is delivered on subscribe. */
  onOpen(cb: (route: string) => void): () => void;
  /**
   * The app is closing (its triggers stop): a reconcile still waiting for its quiet period is
   * dropped, so no timer outlives the app; one already running ends on its own.
   */
  cancelPending(): void;
  /** Resolves once no reconcile is running or waiting. */
  whenIdle(): Promise<void>;
}
