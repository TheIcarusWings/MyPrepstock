// SPDX-License-Identifier: GPL-3.0-only
// PWA: no snapshot files (docs/architecture.md 10.4 rule 2). Export is the PWA's backup path and
// navigator.storage.persist() guards against eviction.
import type { SnapshotFiles } from './types';

export const webSnapshotFiles: SnapshotFiles = {
  supported: false,
  list: async () => [],
  read: async (name) => {
    throw new Error(`Snapshot files are not supported on the web (${name})`);
  },
  writeAtomic: async () => undefined,
  remove: async () => undefined,
};
