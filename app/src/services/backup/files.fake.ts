// SPDX-License-Identifier: GPL-3.0-only
// In-memory SnapshotFiles for tests and Playwright (docs/architecture.md 3.2 rule 4). Deterministic;
// failures can be injected to exercise the retry and E16 paths.
import type { SnapshotFileInfo, SnapshotFiles } from './types';

export interface FakeSnapshotFiles extends SnapshotFiles {
  readonly files: Map<string, { text: string; modifiedAt: string }>;
  /** When set, writeAtomic rejects with this message. */
  failWrites: string | null;
  /** When set, remove rejects with this message (and the file stays). */
  failRemoves: string | null;
  writes: string[];
}

export function createFakeSnapshotFiles(now: () => string = () => new Date(0).toISOString()): FakeSnapshotFiles {
  const files = new Map<string, { text: string; modifiedAt: string }>();
  const fake: FakeSnapshotFiles = {
    supported: true,
    files,
    failWrites: null,
    failRemoves: null,
    writes: [],
    async list(): Promise<SnapshotFileInfo[]> {
      return [...files.entries()].map(([name, f]) => ({ name, size: f.text.length, modifiedAt: f.modifiedAt }));
    },
    async read(name) {
      const f = files.get(name);
      if (!f) throw new Error(`No such file: ${name}`);
      return f.text;
    },
    async writeAtomic(name, text) {
      if (fake.failWrites) throw new Error(fake.failWrites);
      files.set(`${name}.tmp`, { text, modifiedAt: now() });
      files.delete(`${name}.tmp`);
      files.set(name, { text, modifiedAt: now() });
      fake.writes.push(name);
    },
    async remove(name) {
      if (fake.failRemoves) throw new Error(fake.failRemoves);
      files.delete(name);
    },
  };
  return fake;
}
