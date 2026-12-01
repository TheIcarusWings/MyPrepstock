// SPDX-License-Identifier: GPL-3.0-only
// Delete all data against fake snapshot files and a fake notification backend (final review M4,
// E19, docs/architecture.md 10.4 rule 7): the files go before the database, a write in flight
// cannot bring them back, a file that cannot be removed fails the wipe with the data intact, and
// notifications pending or delivered and the share cache go too.
import { beforeEach, describe, expect, it } from 'vitest';
import { deleteAllData, useStock as takeStock } from '../../data/operations';
import { settingsRepository } from '../../data/repositories';
import { setLanguage } from '../../i18n';
import { type Harness, loadSample, setupData } from '../../test/dataHarness';
import { deleteEverything } from '../../ui/pages/settings/deleteEverything';
import { createFakeNotificationBackend } from '../notifications/backend.fake';
import { createNotificationScheduler } from '../notifications/scheduler';
import { createFakePlatform } from '../platform/platform.fake';
import { createFakeSnapshotFiles, type FakeSnapshotFiles } from './files.fake';
import { createBackupService } from './snapshot';
import type { BackupService } from './types';

let h: Harness;
let files: FakeSnapshotFiles;
let backup: BackupService;

const products = async () => (await h.db.products.toArray()).filter((p) => p.deletedAt === null).length;

beforeEach(async () => {
  h = await setupData();
  await loadSample();
  files = createFakeSnapshotFiles(() => h.clock.now());
  backup = createBackupService({ files, clock: h.clock, appVersion: '1.0.0', subscribe: () => () => undefined });
  await backup.flush();
  expect(files.files.has('latest.json')).toBe(true);
});

describe('backup.wipe (M4)', () => {
  it('removes the snapshot files before the database is cleared', async () => {
    const order: string[] = [];
    const remove = files.remove.bind(files);
    files.remove = async (name) => {
      order.push(`remove ${name}`);
      await remove(name);
    };
    await backup.wipe(async () => {
      order.push('clear database');
      expect(files.files.size).toBe(0);
      await deleteAllData({ language: 'en' });
    });
    expect(order.at(-1)).toBe('clear database');
    expect(order.filter((o) => o.startsWith('remove')).length).toBeGreaterThan(0);
    expect(files.files.size).toBe(0);
    expect(await backup.findRestorable()).toBeNull();
  });

  it('a file that cannot be removed fails the wipe and leaves the database as it was', async () => {
    files.failRemoves = 'EACCES';
    let cleared = false;
    await expect(
      backup.wipe(async () => {
        cleared = true;
      }),
    ).rejects.toThrow('EACCES');
    expect(cleared).toBe(false);
    expect(await products()).toBeGreaterThan(0);
  });

  it('a file still listed after its removal fails the wipe (nothing is assumed)', async () => {
    files.remove = async () => undefined; // claims success, removes nothing
    await expect(backup.wipe(() => deleteAllData({ language: 'en' }))).rejects.toThrow(/Snapshot files left/);
    expect(await products()).toBeGreaterThan(0);
  });

  it('a snapshot write already in flight finishes before the files go, and none follows', async () => {
    let release: () => void = () => undefined;
    const gate = new Promise<void>((r) => (release = r));
    const write = files.writeAtomic.bind(files);
    let gated = true;
    files.writeAtomic = async (name, text) => {
      if (gated) await gate;
      return write(name, text);
    };
    await takeStock((await h.db.products.toArray()).find((p) => p.deletedAt === null)!.id, 1);
    const inFlight = backup.flush(); // e.g. the resume listener of runtime.ts, during the wipe
    await new Promise((r) => setTimeout(r, 20));
    const wiping = backup.wipe(() => deleteAllData({ language: 'en' }));
    // A resume (runtime.ts keeps its flush listener) while the wipe waits: held back.
    const another = backup.flush();
    await new Promise((r) => setTimeout(r, 20));
    gated = false;
    release();
    await Promise.all([inFlight, wiping, another]);
    await backup.whenIdle();
    expect([...files.files.keys()]).toEqual([]);
    expect(await backup.findRestorable()).toBeNull();
  });
});

describe('deleteEverything (E19, M4)', () => {
  beforeEach(async () => {
    await setLanguage('en');
  });

  async function setup() {
    const notifications = createFakeNotificationBackend({ permission: 'granted' });
    const scheduler = createNotificationScheduler({ backend: notifications, clock: h.clock, debounceMs: 10 });
    await settingsRepository.update({ remindersEnabled: true });
    await scheduler.reconcile('start');
    expect(notifications.pending.size).toBeGreaterThan(1);
    // One reminder was already shown and sits in the tray.
    notifications.deliver([...notifications.pending.keys()][0]!);
    const platform = createFakePlatform();
    return { notifications, scheduler, platform };
  }

  it('removes snapshots, data, pending and delivered notifications and the share cache', async () => {
    const { notifications, scheduler, platform } = await setup();
    const labelReader = { cleared: 0, clearData: async () => void (labelReader.cleared += 1) };
    await deleteEverything({
      backup,
      notifications: scheduler,
      platform,
      labelReader,
      deleteData: () => deleteAllData({ language: 'en' }),
    });
    expect(labelReader.cleared).toBe(1);
    expect(files.files.size).toBe(0);
    expect(await products()).toBe(0);
    expect(notifications.pending.size).toBe(0);
    expect(notifications.delivered.size).toBe(0);
    expect(platform.calls.shareCacheCleared).toBe(1);
    await scheduler.reconcile('dataChange');
    expect(notifications.pending.size).toBe(0);
  });

  it('does not report success when the notifications could not be cancelled, and a retry finishes', async () => {
    const { notifications, scheduler, platform } = await setup();
    const cancel = notifications.cancel;
    notifications.cancel = async () => {
      throw new Error('plugin');
    };
    const deps = { backup, notifications: scheduler, platform, deleteData: () => deleteAllData({ language: 'en' }) };
    await expect(deleteEverything(deps)).rejects.toThrow('plugin');
    expect(platform.calls.shareCacheCleared).toBe(0);
    notifications.cancel = cancel;
    await deleteEverything(deps);
    expect(notifications.pending.size).toBe(0);
    expect(notifications.delivered.size).toBe(0);
    expect(platform.calls.shareCacheCleared).toBe(1);
  });

  it('the label reader data that cannot be removed is reported, and the rest of the wipe still finishes', async () => {
    const { notifications, scheduler, platform } = await setup();
    const labelReader = {
      clearData: async () => {
        throw new Error('folder in use');
      },
    };
    const result = await deleteEverything({
      backup,
      notifications: scheduler,
      platform,
      labelReader,
      deleteData: () => deleteAllData({ language: 'en' }),
    });
    expect(result).toEqual({ labelReader: 'failed' });
    expect(files.files.size).toBe(0);
    expect(await products()).toBe(0);
    expect(notifications.pending.size).toBe(0);
    expect(platform.calls.shareCacheCleared).toBe(1);
  });

  it('reports the label reader data as cleared when it was (or there was none)', async () => {
    const { scheduler, platform } = await setup();
    await expect(
      deleteEverything({ backup, notifications: scheduler, platform, labelReader: { clearData: async () => undefined }, deleteData: () => deleteAllData({ language: 'en' }) }),
    ).resolves.toEqual({ labelReader: 'cleared' });
  });

  it('a share cache that cannot be emptied fails it too', async () => {
    const { scheduler, platform } = await setup();
    platform.clearShareCache = async () => {
      throw new Error('cache');
    };
    await expect(
      deleteEverything({ backup, notifications: scheduler, platform, deleteData: () => deleteAllData({ language: 'en' }) }),
    ).rejects.toThrow('cache');
  });
});
