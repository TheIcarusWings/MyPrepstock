// SPDX-License-Identifier: GPL-3.0-only
// Start-up for App-level tests: the real gate (boot.ts, services/runtime.ts) on a fresh
// fake-indexeddb database, a fake clock, in-memory snapshot files and an OFF transport that never
// touches the network. `onboarded: true` completes onboarding so `/` goes to the tabs.
import type { Boot } from '../App';
import type { Language } from '../domain/types';
import { bootApp } from '../boot';
import { createFakeSnapshotFiles, type FakeSnapshotFiles } from '../services/backup/files.fake';
import {
  createFakeNotificationBackend,
  type FakeNotificationBackend,
  type FakeNotificationOptions,
} from '../services/notifications/backend.fake';
import type { LocalTime } from '../services/notifications/scheduler';
import { createFakeHttp } from '../services/off/off.fake';
import type { PurchasesService } from '../services/purchases/types';
import type { LabelReaderService } from '../services/labelReader/types';
import { trackTestApp } from './liveApps';
import { startServices } from '../services/runtime';
import { countingIds } from './dataHarness';
import { createFakeClock, type FakeClock } from './fakeClock';
import { makeDb } from './makeDb';

export interface TestBoot {
  boot: Boot;
  clock: FakeClock;
  files: FakeSnapshotFiles;
  /** The fake notification backend, once the app has started. */
  notifications(): FakeNotificationBackend;
}

/** The fake clock's instant read as the local wall clock (the test zone is UTC). */
export function fakeLocalTime(clock: FakeClock): LocalTime {
  return {
    nowLocal: () => clock.now().slice(0, 16),
    localDateOf: (instant) => instant.slice(0, 10),
    toDate: (local) => new Date(`${local}:00.000Z`),
  };
}

export function testBoot(
  options: {
    onboarded?: boolean;
    seed?: 'sample' | 'bag';
    language?: Language;
    notifications?: FakeNotificationOptions;
    /** The tip-jar service; default: the composition root's choice for the platform. */
    purchases?: PurchasesService;
    /** The label reader; default: the composition root's choice for the platform. */
    labelReader?: LabelReaderService;
  } = {},
): TestBoot {
  let backend: FakeNotificationBackend | undefined;
  const clock = createFakeClock();
  const files = createFakeSnapshotFiles(() => clock.now());
  const db = makeDb();
  const boot: Boot = (base) =>
    bootApp(base, {
      seed: options.seed,
      start: async (b) => {
        const started = await startServices(b, {
          db,
          clock,
          newId: countingIds(),
          files,
          offHttp: createFakeHttp(),
          storage: null,
          notificationBackend: (backend = createFakeNotificationBackend({
            supportsSystemNotifications: b.platform.capabilities.systemNotifications,
            ...options.notifications,
          })),
          localTime: fakeLocalTime(clock),
          purchases: options.purchases,
          labelReader: options.labelReader,
        });
        if (started.status === 'ok') {
          trackTestApp(started.services);
          const { settings } = started.services.repositories;
          if (options.onboarded) await settings.update({ onboardingCompletedAt: clock.now() });
          if (options.language) await settings.update({ language: options.language });
        }
        return started;
      },
    });
  return {
    boot,
    clock,
    files,
    notifications: () => {
      if (!backend) throw new Error('the app has not started');
      return backend;
    },
  };
}
