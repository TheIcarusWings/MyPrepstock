// SPDX-License-Identifier: GPL-3.0-only
// The automatic safety copy (docs/architecture.md 10.4, ADR-0002):
//   - format: the export file with kind 'snapshot', minified (rule 1);
//   - files: latest.json on every snapshot, daily-YYYY-MM-DD.json with the first snapshot of each
//     local day (newest 7 kept), pre-upgrade-v<n>.json (newest 2 kept) (rule 3);
//   - triggers: a committed synced write, debounced 5 s and at most 60 s after the first unwritten
//     change; app start without a snapshot today; app going to the background; never during an
//     import or restore (rule 4);
//   - safety: never written for an empty database; atomic writes; failures retried at the next
//     trigger and surfaced after three in a row (rule 5);
//   - restore detection and restore (rule 6); Delete all data removes the files first, then the
//     database, with writes held back and a write in flight awaited (rule 7, `wipe`).
import { latestChangeSeq } from '../../data/changeLog';
import type { Clock } from '../../data/clock';
import { buildExportFile, replaceAll } from '../../data/dump';
import { observe } from '../../data/live';
import { isDatabaseEmpty } from '../../data/queries';
import { metaRepository } from '../../data/repositories/local';
import { DEFAULT_SNAPSHOT_META } from '../../data/seed';
import type { ExportFileV1, SnapshotMeta } from '../../domain/types';
import type { BackupService, BackupStatus, RestorableSnapshot, SnapshotFiles } from './types';
import { parseBackupFile } from './validateFile';

export const LATEST = 'latest.json';
export const DAILY_KEEP = 7;
export const PRE_UPGRADE_KEEP = 2;
export const DEBOUNCE_MS = 5_000;
export const MAX_DELAY_MS = 60_000;
export const FAILURES_BEFORE_NOTICE = 3;

const DAILY_RE = /^daily-(\d{4}-\d{2}-\d{2})\.json$/;
const PRE_UPGRADE_RE = /^pre-upgrade-v(\d+)\.json$/;

export interface StorageManagerLike {
  persist?: () => Promise<boolean>;
  persisted?: () => Promise<boolean>;
}

export interface BackupDeps {
  files: SnapshotFiles;
  clock: Clock;
  appVersion: string;
  /** Calls `onChange` after committed writes. Default: observes the change log's newest seq. */
  subscribe?: (onChange: () => void) => () => void;
  /** platform.onPause. */
  onPause?: (cb: () => void) => () => void;
  /** After a restore: e.g. notifications.reconcile('restore'). */
  onRestored?: () => Promise<void> | void;
  /** navigator.storage (default), or null when there is none. */
  storage?: StorageManagerLike | null;
  timers?: { setTimeout: typeof setTimeout; clearTimeout: typeof clearTimeout };
}

function defaultStorage(): StorageManagerLike | null {
  const nav = (globalThis as { navigator?: { storage?: StorageManagerLike } }).navigator;
  return nav?.storage ?? null;
}

export function createBackupService(deps: BackupDeps): BackupService {
  const { files, clock } = deps;
  const timers = deps.timers ?? { setTimeout: globalThis.setTimeout.bind(globalThis), clearTimeout: globalThis.clearTimeout.bind(globalThis) };
  let debounceTimer: ReturnType<typeof setTimeout> | null = null;
  let maxTimer: ReturnType<typeof setTimeout> | null = null;
  let unsubscribe: Array<() => void> = [];
  let suspended = 0;
  let missedWhileSuspended = false;
  let failures = 0;
  let chain: Promise<void> = Promise.resolve();

  const readMeta = async (): Promise<SnapshotMeta> => (await metaRepository.get('snapshot')) ?? { ...DEFAULT_SNAPSHOT_META };

  function clearTimers() {
    if (debounceTimer) timers.clearTimeout(debounceTimer);
    if (maxTimer) timers.clearTimeout(maxTimer);
    debounceTimer = maxTimer = null;
  }

  function fire() {
    clearTimers();
    void service.flush();
  }

  /** A committed write: debounce 5 s, but never more than 60 s after the first unwritten change. */
  function onChange() {
    if (debounceTimer) timers.clearTimeout(debounceTimer);
    debounceTimer = timers.setTimeout(fire, DEBOUNCE_MS);
    if (!maxTimer) maxTimer = timers.setTimeout(fire, MAX_DELAY_MS);
  }

  async function prune(re: RegExp, keep: number, order: (m: RegExpExecArray) => string | number) {
    const matched = (await files.list())
      .map((f) => ({ name: f.name, m: re.exec(f.name) }))
      .filter((x): x is { name: string; m: RegExpExecArray } => x.m !== null)
      .sort((a, b) => (order(a.m) < order(b.m) ? 1 : -1));
    for (const old of matched.slice(keep)) await files.remove(old.name);
  }

  async function writeSnapshot(force: boolean): Promise<void> {
    if (!files.supported) return;
    if (suspended > 0) {
      missedWhileSuspended = true;
      return;
    }
    const meta = await readMeta();
    const today = clock.today();
    const seq = await latestChangeSeq();
    const needDaily = meta.lastDailyOn !== today;
    if (!force && seq <= meta.lastSeq && !needDaily) return;
    if (await isDatabaseEmpty()) return; // never overwrite a good file with an empty database
    try {
      const { file, seq: covered } = await buildExportFile('snapshot', deps.appVersion);
      const text = JSON.stringify(file);
      await files.writeAtomic(LATEST, text);
      if (needDaily) {
        await files.writeAtomic(`daily-${today}.json`, text);
        await prune(DAILY_RE, DAILY_KEEP, (m) => m[1] as string);
      }
      failures = 0;
      await metaRepository.set('snapshot', {
        lastWrittenAt: file.exportedAt,
        lastDailyOn: needDaily ? today : meta.lastDailyOn,
        lastSeq: covered,
        lastError: null,
      });
    } catch (e) {
      failures += 1;
      await metaRepository.set('snapshot', { ...meta, lastError: e instanceof Error ? e.message : String(e) });
    }
  }

  function enqueue(force: boolean): Promise<void> {
    chain = chain.then(() => writeSnapshot(force)).catch(() => undefined);
    return chain;
  }

  async function readValid(name: string): Promise<ExportFileV1 | null> {
    try {
      const parsed = parseBackupFile(await files.read(name));
      return parsed.ok ? parsed.file : null;
    } catch {
      return null;
    }
  }

  const usable = (f: ExportFileV1) =>
    f.data.products.some((p) => p.deletedAt === null) || f.data.settings.some((s) => s.onboardingCompletedAt !== null);

  const service: BackupService = {
    start() {
      if (unsubscribe.length > 0 || !files.supported) return;
      const subscribe =
        deps.subscribe ?? ((cb: () => void) => observe(() => latestChangeSeq(), () => cb()));
      unsubscribe.push(subscribe(onChange));
      if (deps.onPause) unsubscribe.push(deps.onPause(() => void service.flush()));
      // App start: write today's copy if there is none yet (the writer skips an empty database).
      chain = chain
        .then(async () => {
          if ((await readMeta()).lastDailyOn !== clock.today()) await writeSnapshot(false);
        })
        .catch(() => undefined);
    },
    stop() {
      clearTimers();
      for (const u of unsubscribe) u();
      unsubscribe = [];
    },
    flush() {
      clearTimers();
      return enqueue(false);
    },

    async findRestorable(): Promise<RestorableSnapshot | null> {
      if (!files.supported || !(await isDatabaseEmpty())) return null;
      let names: string[];
      try {
        names = (await files.list()).map((f) => f.name);
      } catch {
        return null;
      }
      const dailies = names.filter((n) => DAILY_RE.test(n)).sort().reverse();
      // latest.json first; if it is missing or corrupt, a completed .tmp of it, then the dailies.
      const candidates = [LATEST, `${LATEST}.tmp`, ...dailies].filter((n) => names.includes(n));
      for (const name of candidates) {
        const file = await readValid(name);
        if (file && usable(file)) return { file: name, exportedAt: file.exportedAt, counts: file.counts };
      }
      return null;
    },

    async restore(name: string): Promise<void> {
      const file = await readValid(name);
      if (!file) throw new Error(`Snapshot ${name} is not valid`);
      await service.suspendWhile(async () => {
        await replaceAll(file.data); // keeps this device's deviceId (meta is untouched)
        const meta = await readMeta();
        await metaRepository.set('snapshot', { ...meta, lastSeq: await latestChangeSeq(), lastError: null });
      });
      await deps.onRestored?.();
    },

    async removeAll(): Promise<void> {
      if (!files.supported) return;
      clearTimers();
      for (const f of await files.list()) await files.remove(f.name);
      const left = await files.list();
      if (left.length > 0) throw new Error(`Snapshot files left: ${left.map((f) => f.name).join(', ')}`);
    },

    async wipe(clearDatabase: () => Promise<void>): Promise<void> {
      // §10.4 rule 7, E19. No snapshot may be written while the data goes or after it, and no
      // snapshot may outlive the data: the files go first, then the database.
      const wasRunning = unsubscribe.length > 0;
      service.stop();
      try {
        await service.suspendWhile(async () => {
          await service.removeAll();
          await clearDatabase();
          await service.removeAll(); // nothing was written in between; checked, not assumed
        });
      } finally {
        if (wasRunning) service.start();
      }
    },

    async preUpgradeCopy(oldVersion: number): Promise<void> {
      if (!files.supported) return;
      const names = (await files.list()).map((f) => f.name);
      const source = names.includes(LATEST) ? LATEST : names.filter((n) => DAILY_RE.test(n)).sort().reverse()[0];
      if (!source) return;
      await files.writeAtomic(`pre-upgrade-v${oldVersion}.json`, await files.read(source));
      await prune(PRE_UPGRADE_RE, PRE_UPGRADE_KEEP, (m) => Number(m[1]));
    },

    async requestPersistentStorage(): Promise<boolean | null> {
      const storage = deps.storage === undefined ? defaultStorage() : deps.storage;
      let result: boolean | null = null;
      if (storage?.persist) {
        try {
          result = (await storage.persisted?.()) ? true : await storage.persist();
        } catch {
          result = null;
        }
      }
      await metaRepository.set('storagePersisted', result);
      return result;
    },

    async suspendWhile<T>(fn: () => Promise<T>): Promise<T> {
      // Held back first, so no write can start; then a write already running finishes.
      suspended += 1;
      try {
        await chain;
        return await fn();
      } finally {
        suspended -= 1;
        if (suspended === 0 && missedWhileSuspended) {
          missedWhileSuspended = false;
          onChange();
        }
      }
    },

    whenIdle: () => chain,

    async status(): Promise<BackupStatus> {
      const meta = await readMeta();
      return { lastWrittenAt: meta.lastWrittenAt, lastError: meta.lastError, consecutiveFailures: failures };
    },
  };
  return service;
}
