// SPDX-License-Identifier: GPL-3.0-only
// Notification reconcile hook (docs/architecture.md 10.3.4). A review marked done moves the next
// review date; a reminder setting changes what is planned. Screens call this after such a write;
// calls in a burst are debounced into one reconcile (the scheduler also serialises them). The
// returned promise resolves once that reconcile has run.
import { useCallback } from 'react';
import type { ReconcileReason as SchedulerReason } from '../../services/notifications/types';
import { useServices } from './useServices';

export type ReconcileReason = 'kitReview' | 'settingsChange' | 'dataChange';

/** Short: the user is waiting on the screen that changed something. */
const DEBOUNCE_MS = 300;

const REASONS: Record<ReconcileReason, SchedulerReason> = {
  kitReview: 'dataChange',
  dataChange: 'dataChange',
  settingsChange: 'settingsChange',
};

export function useReconcile(): (reason: ReconcileReason) => Promise<void> {
  const { notifications } = useServices();
  return useCallback(
    (reason: ReconcileReason) => notifications.reconcileSoon(REASONS[reason], DEBOUNCE_MS),
    [notifications],
  );
}
