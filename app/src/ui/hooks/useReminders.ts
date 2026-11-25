// SPDX-License-Identifier: GPL-3.0-only
// Reminder state for screens (docs/architecture.md 10.3.5, 10.3.7):
//   useInAppReminders()          the due in-app reminders (PWA, or notifications off), live
//   useNotificationPermission()  the system permission, read again on resume (Settings round trip)
import { useCallback, useEffect, useState } from 'react';
import type { NotificationPermission, PlannedReminder } from '../../domain/types';
import { useLive } from './useLive';
import { useServices } from './useServices';

export function useInAppReminders(): PlannedReminder[] | undefined {
  const { notifications } = useServices();
  return useLive(() => notifications.dueInApp(), [notifications]);
}

export function useNotificationPermission(): {
  permission: NotificationPermission | undefined;
  refresh: () => Promise<NotificationPermission>;
} {
  const { notifications, platform } = useServices();
  const [permission, setPermission] = useState<NotificationPermission>();
  const refresh = useCallback(async () => {
    const next = await notifications.getPermission();
    setPermission(next);
    return next;
  }, [notifications]);
  useEffect(() => {
    let live = true;
    const read = () =>
      void notifications.getPermission().then((p) => {
        if (live) setPermission(p);
      });
    read();
    const stop = platform.onResume(read);
    return () => {
      live = false;
      stop();
    };
  }, [notifications, platform]);
  return { permission, refresh };
}
