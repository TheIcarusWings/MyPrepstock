// SPDX-License-Identifier: GPL-3.0-only
// Backup snapshot and restore against fake SnapshotFiles (docs/architecture.md 10.4, 17): debounce
// 5 s / max 60 s, 7 dailies, never overwrite with an empty database, restore detection, restore,
// failures, pre-upgrade copies and navigator.storage.persist().
import { beforeEach, describe, expect, it } from 'vitest';
import { readAll } from '../../data/dump';
// Aliased: the React hooks lint rule reads any `use…` call as a hook.
import { useStock as takeStock } from '../../data/operations';
import { metaRepository } from '../../data/repositories/local';
import { type Harness, loadSample, setupData } from '../../test/dataHarness';
import { createFakeSnapshotFiles, type FakeSnapshotFiles } from './files.fake';
import { webSnapshotFiles } from './files.web';
import { createBackupService, DEBOUNCE_MS, MAX_DELAY_MS } from './snapshot';
import type { BackupService } from './types';
import { parseBackupFile } from './validateFile';

/** Deterministic timers: nothing runs until advance(). */
function manualTimers() {
  let now = 0;
  let next = 1;
  const queue = new Map<number, { at: number; fn: () => void }>();
  return {
    setTimeout: ((fn: () => void, ms: number) => {
      queue.set(next, { at: now + ms, fn });
      return next++;
    }) as unknown as typeof setTimeout,
    clearTimeout: ((id: number) => void queue.delete(id)) as unknown as typeof clearTimeout,
    advance(ms: number) {
      const target = now + ms;
      for (;;) {
        const due = [...queue.entries()].filter(([, t]) => t.at <= target).sort((a, b) => a[1].at - b[1].at)[0];
        if (!due) break;
        queue.delete(due[0]);
        now = due[1].at;
        due[1].fn();
      }
      now = target;
    },
  };
}

let h: Harness;
let files: FakeSnapshotFiles;
let timers: ReturnType<typeof manualTimers>;
let change: () => void;
let service: BackupService;
let restored: number;

function makeService(extra: Partial<Parameters<typeof createBackupService>[0]> = {}) {
  return createBackupService({
    files,
    clock: h.clock,
    appVersion: '1.0.0',
    timers,
    subscribe: (cb) => {
      change = cb;
      return () => undefined;
    },
    onRestored: () => {
      restored += 1;
    },
    storage: null,
    ...extra,
  });
}

/** Lets queued snapshot writes finish without triggering one. */
const settle = () => service.whenIdle();

beforeEach(async () => {
  h = await setupData();
  files = createFakeSnapshotFiles(() => h.clock.now());
  timers = manualTimers();
  restored = 0;
  service = makeService();
});

describe('triggers (§10.4 rule 4)', () => {
  it('writes 5 s after the last change (debounce)', async () => {
    await loadSample();
    await metaRepository.set('snapshot', { lastWrittenAt: null, lastDailyOn: h.clock.today(), lastSeq: 0, lastError: null });
    service.start();
    await settle();
    files.writes.length = 0;
    change();
    timers.advance(DEBOUNCE_MS - 1);
    change(); // another write resets the debounce
    timers.advance(DEBOUNCE_MS - 1);
    await settle();
    expect(files.writes).toEqual([]);
    timers.advance(1);
    await settle();
    expect(files.writes).toEqual(['latest.json']);
    const meta = await metaRepository.get('snapshot');
    expect(meta?.lastSeq).toBe((await h.db.changeLog.orderBy(':id').last())?.seq);
  });

  it('writes at most 60 s after the first unwritten change, even with continuous writes', async () => {
    await loadSample();
    await metaRepository.set('snapshot', { lastWrittenAt: null, lastDailyOn: h.clock.today(), lastSeq: 0, lastError: null });
    service.start();
    await settle();
    files.writes.length = 0;
    for (let t = 0; t < MAX_DELAY_MS - 4000; t += 4000) {
      await takeStock('p_agua15', 1);
      change();
      timers.advance(4000); // never 5 s of quiet
    }
    await settle();
    expect(files.writes).toEqual([]);
    change();
    timers.advance(4000); // 60 s after the first change
    await settle();
    expect(files.writes).toEqual(['latest.json']);
  });

  it('nothing changed since the last snapshot → no write; going to the background flushes', async () => {
    let pause: () => void = () => undefined;
    service = makeService({ onPause: (cb) => ((pause = cb), () => undefined) });
    await loadSample();
    service.start();
    await settle();
    expect(files.writes).toEqual(['latest.json', 'daily-2026-11-24.json']); // app start, none today
    files.writes.length = 0;
    await service.flush();
    expect(files.writes).toEqual([]);
    await takeStock('p_atum', 1);
    pause();
    await settle();
    expect(files.writes).toEqual(['latest.json']);
  });

  it('the snapshot is the minified export file with kind snapshot, and it validates', async () => {
    await loadSample();
    await service.flush();
    const text = files.files.get('latest.json')!.text;
    expect(text).not.toContain('\n');
    const parsed = parseBackupFile(text);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.file.kind).toBe('snapshot');
      expect(parsed.file.data).toEqual(await readAll());
    }
  });

  it('is held back while an import or restore runs, then written', async () => {
    await loadSample();
    await metaRepository.set('snapshot', { lastWrittenAt: null, lastDailyOn: h.clock.today(), lastSeq: 0, lastError: null });
    service.start();
    await service.suspendWhile(async () => {
      await service.flush();
      expect(files.writes).toEqual([]);
    });
    timers.advance(DEBOUNCE_MS);
    await settle();
    expect(files.writes).toEqual(['latest.json']);
  });
});

describe('retention and safety (§10.4 rules 3 and 5)', () => {
  it('keeps the newest 7 daily copies', async () => {
    await loadSample();
    for (let day = 0; day < 10; day += 1) {
      await takeStock('p_atum', 1);
      await service.flush();
      h.clock.advance(24 * 3600 * 1000);
    }
    const dailies = [...files.files.keys()].filter((n) => n.startsWith('daily-')).sort();
    expect(dailies).toEqual([
      'daily-2026-11-27.json', 'daily-2026-11-28.json', 'daily-2026-11-29.json', 'daily-2026-11-30.json',
      'daily-2026-12-01.json', 'daily-2026-12-02.json', 'daily-2026-12-03.json',
    ]);
    expect(files.files.has('latest.json')).toBe(true);
  });

  it('an empty database never overwrites a snapshot', async () => {
    await loadSample();
    await service.flush();
    const good = files.files.get('latest.json')!.text;
    // The phone's data is lost: a fresh, seeded database (onboarding not done, no products).
    h = await setupData();
    service = makeService();
    service.start();
    change();
    timers.advance(MAX_DELAY_MS);
    await settle();
    await service.flush();
    expect(files.files.get('latest.json')!.text).toBe(good);
    expect([...files.files.keys()].filter((n) => n.startsWith('daily-'))).toHaveLength(1);
  });

  it('a failed write is recorded, retried at the next trigger, and counted', async () => {
    await loadSample();
    files.failWrites = 'disk full';
    for (let i = 0; i < 3; i += 1) {
      await takeStock('p_atum', 1);
      await service.flush();
    }
    expect(await service.status()).toMatchObject({ lastError: 'disk full', consecutiveFailures: 3, lastWrittenAt: null });
    files.failWrites = null;
    await service.flush();
    expect(await service.status()).toMatchObject({ lastError: null, consecutiveFailures: 0 });
    expect(files.files.has('latest.json')).toBe(true);
  });

  it('writes are atomic: no .tmp file is left behind', async () => {
    await loadSample();
    await service.flush();
    expect([...files.files.keys()].some((n) => n.endsWith('.tmp'))).toBe(false);
  });
});

describe('restore detection and restore (§10.4 rule 6)', () => {
  async function snapshotThenLoseData(): Promise<string> {
    await loadSample();
    await service.flush(); // latest + daily of 24 Nov
    const deviceId = (await h.db.meta.get('deviceId'))!.value as string;
    h = await setupData();
    service = makeService();
    return deviceId;
  }

  it('finds latest.json for an empty database', async () => {
    await snapshotThenLoseData();
    const found = await service.findRestorable();
    expect(found).toMatchObject({ file: 'latest.json', exportedAt: '2026-11-24T09:00:00.000Z' });
    expect(found?.counts).toMatchObject({ products: 20, batches: 25 });
  });

  it('returns null when the database is not empty, or nothing usable exists', async () => {
    expect(await service.findRestorable()).toBeNull();
    await loadSample();
    await service.flush();
    expect(await service.findRestorable()).toBeNull();
  });

  it('skips a corrupt latest.json and returns the newest valid daily', async () => {
    await loadSample();
    await service.flush();
    h.clock.advance(24 * 3600 * 1000);
    await takeStock('p_atum', 1);
    await service.flush(); // daily-2026-11-25
    h = await setupData();
    service = makeService();
    files.files.set('latest.json', { text: '{"format":"myprepstock-backup",', modifiedAt: h.clock.now() });
    expect(await service.findRestorable()).toMatchObject({ file: 'daily-2026-11-25.json' });
    files.files.set('daily-2026-11-25.json', { text: 'garbage', modifiedAt: h.clock.now() });
    expect(await service.findRestorable()).toMatchObject({ file: 'daily-2026-11-24.json' });
  });

  it('skips a file that parses but is invalid, or holds an empty database', async () => {
    await snapshotThenLoseData();
    const file = JSON.parse(files.files.get('latest.json')!.text);
    file.data.batches[0].quantity = -1;
    files.files.set('latest.json', { text: JSON.stringify(file), modifiedAt: h.clock.now() });
    expect(await service.findRestorable()).toMatchObject({ file: 'daily-2026-11-24.json' });
    file.data.batches[0].quantity = 1;
    file.data.products = [];
    file.data.batches = [];
    file.data.settings[0].onboardingCompletedAt = null;
    files.files.set('latest.json', { text: JSON.stringify(file), modifiedAt: h.clock.now() });
    expect(parseBackupFile(JSON.stringify(file)).ok).toBe(true);
    files.files.delete('daily-2026-11-24.json');
    expect(await service.findRestorable()).toBeNull();
  });

  it('restore replaces the data in one go, keeps this device id, and triggers the reconcile', async () => {
    await snapshotThenLoseData();
    const here = (await h.db.meta.get('deviceId'))!.value;
    const before = files.files.get('latest.json')!.text;
    await service.restore('latest.json');
    expect(JSON.parse(before).data).toEqual(await readAll());
    expect((await h.db.meta.get('deviceId'))!.value).toBe(here);
    expect(restored).toBe(1);
    expect(await service.findRestorable()).toBeNull();
  });

  it('a newer schema version is not restorable', async () => {
    await snapshotThenLoseData();
    for (const name of [...files.files.keys()]) {
      const file = JSON.parse(files.files.get(name)!.text);
      file.schemaVersion = 99;
      files.files.set(name, { text: JSON.stringify(file), modifiedAt: h.clock.now() });
    }
    expect(await service.findRestorable()).toBeNull();
  });
});

describe('other duties', () => {
  it('removeAll deletes every snapshot file (Delete all data)', async () => {
    await loadSample();
    await service.flush();
    await service.preUpgradeCopy(1);
    await service.removeAll();
    expect(files.files.size).toBe(0);
  });

  it('pre-upgrade copies: newest 2 kept', async () => {
    await loadSample();
    await service.flush();
    for (const v of [1, 2, 3]) await service.preUpgradeCopy(v);
    expect([...files.files.keys()].filter((n) => n.startsWith('pre-upgrade')).sort()).toEqual([
      'pre-upgrade-v2.json',
      'pre-upgrade-v3.json',
    ]);
    expect(files.files.get('pre-upgrade-v3.json')!.text).toBe(files.files.get('latest.json')!.text);
  });

  it('navigator.storage.persist() is requested on the web and the result stored', async () => {
    let calls = 0;
    service = makeService({ files: webSnapshotFiles, storage: { persisted: async () => false, persist: async () => ((calls += 1), true) } });
    expect(await service.requestPersistentStorage()).toBe(true);
    expect(calls).toBe(1);
    expect(await metaRepository.get('storagePersisted')).toBe(true);
    service = makeService({ files: webSnapshotFiles, storage: null });
    expect(await service.requestPersistentStorage()).toBeNull();
    expect(await metaRepository.get('storagePersisted')).toBeNull();
  });

  it('on the web nothing is written and nothing is restorable', async () => {
    service = makeService({ files: webSnapshotFiles });
    await loadSample();
    service.start();
    await service.flush();
    expect(await service.findRestorable()).toBeNull();
  });
});
