// SPDX-License-Identifier: GPL-3.0-only
// The reminder pre-permission step of the add flow (docs/architecture.md 10.3.5 rule 1, 19 T16/T17):
// after `addStock` reports the first dated save, the scheduler decides whether the sheet is due
// (never shown before, permission not refused, a native build) and provides the example
// notification for the item just saved. The sheet itself is ui/pages/reminders/PrePermissionSheet.
import type { AddResult } from '../../../domain/types';
import type {
  NotificationPreview,
  NotificationScheduler,
} from '../../../services/notifications/types';

export interface PrePermissionAsk {
  preview: NotificationPreview | null;
  kind: 'expiry' | 'refill';
}

/** The sheet to open over Saved, or null. Never throws: a failure just skips the ask. */
export async function prePermissionFor(
  notifications: Pick<NotificationScheduler, 'shouldShowPrePermission' | 'previewFor'>,
  result: Pick<AddResult, 'firstDatedSave' | 'batchId'>,
  kind: 'expiry' | 'refill',
): Promise<PrePermissionAsk | null> {
  if (!result.firstDatedSave) return null;
  try {
    if (!(await notifications.shouldShowPrePermission())) return null;
    return { preview: await notifications.previewFor(result.batchId), kind };
  } catch {
    return null;
  }
}
