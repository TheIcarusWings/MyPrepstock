// SPDX-License-Identifier: GPL-3.0-only
// Backup snapshot and restore contract (docs/architecture.md 10.4).
import type { ExportFileV1, IsoInstant } from '../../domain/types';

export interface SnapshotFileInfo {
  name: string;
  size: number;
  modifiedAt: IsoInstant;
}

/** files.native.ts (Filesystem, Directory.Data, folder snapshots/) / files.web.ts (unsupported) / files.fake.ts. */
export interface SnapshotFiles {
  readonly supported: boolean;
  list(): Promise<SnapshotFileInfo[]>;
  read(name: string): Promise<string>;
  /** Write `<name>.tmp`, then rename over `<name>`. */
  writeAtomic(name: string, text: string): Promise<void>;
  remove(name: string): Promise<void>;
}

export interface RestorableSnapshot {
  file: string;
  exportedAt: IsoInstant;
  counts: ExportFileV1['counts'];
}

export interface BackupStatus {
  lastWrittenAt: IsoInstant | null;
  lastError: string | null;
  /** Consecutive failed attempts; 3 or more shows "Automatic safety copy failed" (E16). */
  consecutiveFailures: number;
}

export interface BackupService {
  /** Start listening for changes. Called once after the database opens and the restore check is done. */
  start(): void;
  /** Stop listening (tests, Delete all data). */
  stop(): void;
  /** Write now if anything changed (app going to background, before a schema upgrade). */
  flush(): Promise<void>;
  /** Start-up check: is the database empty while a usable snapshot exists? */
  findRestorable(): Promise<RestorableSnapshot | null>;
  restore(file: string): Promise<void>;
  /** Removes every snapshot file; rejects when one could not be removed (it lists again to check). */
  removeAll(): Promise<void>;
  /**
   * Delete all data (E19, M4): stops the writer, waits for a write in flight, removes every snapshot
   * file and checks none is left, and only then runs `clearDatabase`, with snapshot writes held back
   * throughout. Rejects, with the database untouched, when a file could not be removed.
   */
  wipe(clearDatabase: () => Promise<void>): Promise<void>;
  /** Copy the newest snapshot to `pre-upgrade-v<oldVersion>.json` (§6.2 rule 4); newest 2 kept. */
  preUpgradeCopy(oldVersion: number): Promise<void>;
  /** PWA: navigator.storage.persist(); result stored in meta.storagePersisted. */
  requestPersistentStorage(): Promise<boolean | null>;
  /** Runs `fn` with snapshot writes held back (import, restore). */
  suspendWhile<T>(fn: () => Promise<T>): Promise<T>;
  status(): Promise<BackupStatus>;
  /** Resolves when no snapshot write is queued or running. */
  whenIdle(): Promise<void>;
}
