// SPDX-License-Identifier: GPL-3.0-only
// The start-up gate's steps (docs/architecture.md 11.4, 10.4.6): onboarding-or-tabs routing, the
// dev seed, restore detection, Restore and Start fresh, and the start-up errors.
import { describe, expect, it } from 'vitest';
import { bootApp, finishBoot } from './boot';
import { ROUTES } from './routes';
import { createFakeSnapshotFiles } from './services/backup/files.fake';
import { createFakeHttp } from './services/off/off.fake';
import { createFakePlatform } from './services/platform/platform.fake';
import { startServices } from './services/runtime';
import { createFakeScanner } from './services/scanner/scanner.fake';
import { countingIds } from './test/dataHarness';
import { createFakeClock } from './test/fakeClock';
import { makeDb } from './test/makeDb';

const base = () => ({ platform: createFakePlatform(), scanner: createFakeScanner() });

function opts(files = createFakeSnapshotFiles(() => '2026-11-24T09:00:00.000Z')) {
  return {
    db: makeDb(),
    clock: createFakeClock(),
    newId: countingIds(),
    files,
    offHttp: createFakeHttp(),
    storage: null,
  };
}

describe('bootApp', () => {
  it('an empty database goes to Welcome (onboarding)', async () => {
    const state = await bootApp(base(), opts());
    expect(state).toMatchObject({ kind: 'ready', home: ROUTES.welcome });
  });

  it('?seed=sample (dev and test builds) loads the sample household and goes to the tabs', async () => {
    const state = await bootApp(base(), { ...opts(), seed: 'sample' });
    expect(state).toMatchObject({ kind: 'ready', home: ROUTES.home });
    if (state.kind !== 'ready') return;
    expect(await state.services.repositories.products.list()).toHaveLength(20);
  });

  it('maps the start-up errors to E12 / E13 / E15', async () => {
    const start = (status: 'newerVersion' | 'unavailable') => async () =>
      status === 'newerVersion' ? { status, storedVersion: 2 } : { status };
    expect(await bootApp(base(), { start: start('unavailable') })).toEqual({
      kind: 'error',
      error: 'unavailable',
    });
    expect(await bootApp(base(), { start: start('newerVersion') })).toEqual({
      kind: 'error',
      error: 'newerVersion',
    });
    const failed = await bootApp(base(), {
      start: async () => ({
        status: 'upgradeFailed',
        storedVersion: 1,
        exportReadable: async () => 'shared',
      }),
    });
    expect(failed).toMatchObject({ kind: 'error', error: 'upgradeFailed' });
  });

  describe('restore detection (§10.4.6)', () => {
    /** A phone whose database was evicted: the snapshot files survive, the database is new. */
    async function evictedPhone() {
      const files = createFakeSnapshotFiles(() => '2026-11-24T09:00:00.000Z');
      const first = await bootApp(base(), { ...opts(files), seed: 'sample' });
      if (first.kind !== 'ready') throw new Error(first.kind);
      await first.services.backup.flush();
      expect(files.files.has('latest.json')).toBe(true);
      return bootApp(base(), opts(files));
    }

    it('an empty database with a usable snapshot shows the Restore screen', async () => {
      const state = await evictedPhone();
      expect(state).toMatchObject({
        kind: 'restore',
        snapshot: { file: 'latest.json', counts: { products: 20, batches: 25 } },
      });
    });

    it('Restore brings the data back and goes to the tabs', async () => {
      const state = await evictedPhone();
      if (state.kind !== 'restore') throw new Error(state.kind);
      await state.started.services.backup.restore(state.snapshot.file);
      const ready = await finishBoot(state.started);
      expect(ready.home).toBe(ROUTES.home);
      expect(await ready.services.repositories.products.list()).toHaveLength(20);
    });

    it('Start fresh goes to onboarding and keeps the files', async () => {
      const state = await evictedPhone();
      if (state.kind !== 'restore') throw new Error(state.kind);
      const ready = await finishBoot(state.started);
      expect(ready.home).toBe(ROUTES.welcome);
      expect(await state.started.services.backup.findRestorable()).not.toBeNull();
    });

    it('a database with data is never offered a restore', async () => {
      const files = createFakeSnapshotFiles(() => '2026-11-24T09:00:00.000Z');
      const started = await startServices(base(), opts(files));
      if (started.status !== 'ok') throw new Error(started.status);
      await started.services.repositories.settings.update({
        onboardingCompletedAt: '2026-11-24T09:00:00.000Z',
      });
      expect(await started.services.backup.findRestorable()).toBeNull();
    });
  });
});
