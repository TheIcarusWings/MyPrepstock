// SPDX-License-Identifier: GPL-3.0-only
// The top-ups of docs/architecture.md 10.3.4: app start, resume, data change (debounced 2 s),
// settings change (immediately), local midnight and the reminder time while the app is open, and a
// time-zone change (checked on resume and every minute while the app is open; M1).
// Reboot needs no code: the plugin restores its alarms on Android and iOS keeps pending requests;
// the next app open reconciles. Returns a stop function.
import { observe } from '../../data/live';
import {
  batchesRepository,
  locationsRepository,
  kitReviewsRepository,
  productsRepository,
  settingsRepository,
} from '../../data/repositories';
import type { Settings } from '../../domain/types';
import type { PlatformService } from '../platform/types';
import { deviceLocalTime, type LocalTime } from './scheduler';
import type { NotificationScheduler } from './types';

/** The settings a reminder depends on (§10.3.4 "Settings change"). */
function reminderSettingsKey(s: Settings): string {
  return JSON.stringify([
    s.alertThresholds,
    s.notificationTime,
    s.remindersEnabled,
    s.kitReviewEnabled,
    s.kitReviewIntervalMonths,
    s.waterRotationMonths,
    s.language,
    s.onboardingCompletedAt,
  ]);
}

/** Milliseconds until the next local midnight or reminder time, whichever is first (+1 s). */
export function msUntilNextTick(
  nowLocal: string,
  notificationTime: string,
  time: LocalTime,
): number {
  const date = nowLocal.slice(0, 10);
  const now = time.toDate(nowLocal).getTime();
  const at = time.toDate(`${date}T${notificationTime}`).getTime();
  const midnight = time.toDate(`${date}T00:00`).getTime() + 24 * 3600 * 1000;
  const next = at > now ? Math.min(at, midnight) : midnight;
  return Math.max(1000, next - now + 1000);
}

/** How often the open app checks for a time-zone change. */
export const ZONE_CHECK_MS = 60_000;

export function attachNotificationTriggers(
  platform: Pick<PlatformService, 'onResume'>,
  scheduler: NotificationScheduler,
  time: LocalTime = deviceLocalTime,
): () => void {
  const stops: Array<() => void> = [];
  let zone = time.zone?.() ?? null;
  // A zone change also moves midnight and the reminder time: re-plan and re-arm the timer.
  const checkZone = (): boolean => {
    const now = time.zone?.() ?? null;
    if (now === zone) return false;
    zone = now;
    return true;
  };
  let timer: ReturnType<typeof setTimeout> | null = null;
  let notificationTime = '09:00';
  const arm = () => {
    if (timer) clearTimeout(timer);
    // A wall-clock timer: re-armed on resume, since timers stop while the app is suspended.
    timer = setTimeout(
      () => {
        timer = null;
        void scheduler.reconcile('midnight').finally(arm);
      },
      msUntilNextTick(time.nowLocal(), notificationTime, time),
    );
  };

  void scheduler.reconcile('start');
  arm();

  stops.push(
    platform.onResume(() => {
      // The permission may have changed in the system settings: the reconcile reads it again.
      // The scheduler itself compares the zone with the one it scheduled in.
      checkZone();
      void scheduler.reconcile('resume');
      arm();
    }),
  );

  if (time.zone) {
    const minute = setInterval(() => {
      if (!checkZone()) return;
      void scheduler.reconcile('zoneChange');
      arm();
    }, ZONE_CHECK_MS);
    stops.push(() => clearInterval(minute));
  }

  // Data: batches, products, kit reviews, locations. The first value is the state at start (already planned).
  let first = true;
  stops.push(
    observe(
      () =>
        Promise.all([
          batchesRepository.list(),
          productsRepository.list(),
          kitReviewsRepository.list(),
          // Go-bag G 7.1: the text names the place and the bags, and the tap route follows the bag.
          locationsRepository.list(),
        ]),
      () => {
        if (first) {
          first = false;
          return;
        }
        void scheduler.reconcileSoon('dataChange');
      },
    ),
  );

  let settingsKey: string | null = null;
  stops.push(
    observe(
      () => settingsRepository.get(),
      (settings) => {
        const key = reminderSettingsKey(settings);
        if (settings.notificationTime !== notificationTime) {
          notificationTime = settings.notificationTime;
          arm();
        }
        if (settingsKey !== null && key !== settingsKey) void scheduler.reconcile('settingsChange');
        settingsKey = key;
      },
    ),
  );

  return () => {
    if (timer) clearTimeout(timer);
    for (const stop of stops.splice(0)) stop();
    // No reconcile scheduled by these triggers may fire after they stop.
    scheduler.cancelPending();
  };
}
