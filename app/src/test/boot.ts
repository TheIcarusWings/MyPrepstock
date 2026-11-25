// SPDX-License-Identifier: GPL-3.0-only
// Start-up for App-level tests: the real gate (boot.ts, services/runtime.ts) on a fresh
// fake-indexeddb database, a fake clock, in-memory snapshot files and an OFF transport that never
// touches the network. `onboarded: true` completes onboarding so `/` goes to the tabs.
import type { Boot } from '../App';
import type { Language } from '../domain/types';
import { bootApp } from '../boot';
import { createFakeSnapshotFiles, type FakeSnapshotFiles } from '../services/backup/files.fake';
import { createFakeHttp } from '../services/off/off.fake';
import { startServices } from '../services/runtime';
import { countingIds } from './dataHarness';
import { createFakeClock, type FakeClock } from './fakeClock';
import { makeDb } from './makeDb';

export interface TestBoot {
  boot: Boot;
  clock: FakeClock;
  files: FakeSnapshotFiles;
}

export function testBoot(
  options: { onboarded?: boolean; seed?: 'sample'; language?: Language } = {},
): TestBoot {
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
        });
        if (started.status === 'ok') {
          const { settings } = started.services.repositories;
          if (options.onboarded) await settings.update({ onboardingCompletedAt: clock.now() });
          if (options.language) await settings.update({ language: options.language });
        }
        return started;
      },
    });
  return { boot, clock, files };
}
