// SPDX-License-Identifier: GPL-3.0-only
// Backup service factory (docs/architecture.md 3.2, 10.4): Filesystem snapshots on iOS and Android,
// none on the web. The native file implementation is loaded with a dynamic import.
import type { Platform } from '../platform/types';
import { webSnapshotFiles } from './files.web';
import { createBackupService, type BackupDeps } from './snapshot';
import type { BackupService, SnapshotFiles } from './types';

export async function createSnapshotFiles(platform: Platform): Promise<SnapshotFiles> {
  if (platform === 'web') return webSnapshotFiles;
  const { createNativeSnapshotFiles } = await import('./files.native');
  return createNativeSnapshotFiles();
}

export async function createPlatformBackupService(
  platform: Platform,
  deps: Omit<BackupDeps, 'files'>,
): Promise<BackupService> {
  return createBackupService({ ...deps, files: await createSnapshotFiles(platform) });
}

export { createBackupService, type BackupDeps } from './snapshot';
export type * from './types';
