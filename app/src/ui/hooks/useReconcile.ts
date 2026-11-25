// SPDX-License-Identifier: GPL-3.0-only
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.
// Notification reconcile hook (docs/architecture.md 10.3). A review marked done moves the next review
// date, so the planned reminders must be reconciled.
// TODO(T17): the notification scheduler does not exist yet. When it lands, call
// `scheduler.reconcile(reason)` from `useServices()` here; callers do not change.
import { useCallback } from 'react';

export type ReconcileReason = 'kitReview';

export function useReconcile(): (reason: ReconcileReason) => Promise<void> {
  return useCallback(() => Promise.resolve(), []);
}
