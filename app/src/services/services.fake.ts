// SPDX-License-Identifier: GPL-3.0-only
// A complete Services aggregate of fakes for unit and screen tests (docs/architecture.md 3.2 rule 4,
// 17): fake platform and scanner, in-memory snapshot files, an Open Food Facts transport that never
// touches the network, and the real repositories over the database the test configured
// (src/test/dataHarness.ts `setupData`, on fake-indexeddb).
import type { Clock } from '../data/clock';
import { createFakeSnapshotFiles, type FakeSnapshotFiles } from './backup/files.fake';
import { createBackupService } from './backup/snapshot';
import { createLazyExportImport } from './exportImport';
import { createLazyOff } from './off';
import { createFakeHttp, type FakeHttp } from './off/off.fake';
import { createOffDataPorts } from './offPorts';
import { createPdfService } from './pdf/service';
import {
  createFakePlatform,
  type FakePlatform,
  type FakePlatformOptions,
} from './platform/platform.fake';
import { REPOSITORIES } from './runtime';
import { createFakeScanner, type FakeScannerOptions } from './scanner/scanner.fake';
import type { Services } from './types';

export interface FakeServices extends Services {
  platform: FakePlatform;
  files: FakeSnapshotFiles;
  http: FakeHttp;
}

export function createFakeServices(
  clock: Clock,
  options: { platform?: FakePlatformOptions; scanner?: FakeScannerOptions } = {},
): FakeServices {
  const platform = createFakePlatform(options.platform);
  const files = createFakeSnapshotFiles(() => clock.now());
  const http = createFakeHttp();
  const backup = createBackupService({ files, clock, appVersion: platform.appVersion, storage: null });
  const { off, lookupQueue } = createLazyOff({
    platform: platform.platform,
    appVersion: platform.appVersion,
    isOnline: () => platform.isOnline(),
    http,
    ...createOffDataPorts(clock),
  });
  return {
    platform,
    scanner: createFakeScanner(options.scanner),
    clock,
    repositories: REPOSITORIES,
    backup,
    exportImport: createLazyExportImport({
      clock,
      appVersion: platform.appVersion,
      suspendBackup: (fn) => backup.suspendWhile(fn),
    }),
    off,
    lookupQueue,
    pdf: createPdfService({ clock }),
    files,
    http,
  };
}
