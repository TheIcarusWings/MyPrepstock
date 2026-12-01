// SPDX-License-Identifier: GPL-3.0-only
// A complete Services aggregate of fakes for unit and screen tests (docs/architecture.md 3.2 rule 4,
// 17): fake platform and scanner, in-memory snapshot files, an Open Food Facts transport that never
// touches the network, and the real repositories over the database the test configured
// (src/test/dataHarness.ts `setupData`, on fake-indexeddb).
import type { Clock } from '../data/clock';
import { createFakeSnapshotFiles, type FakeSnapshotFiles } from './backup/files.fake';
import { createBackupService } from './backup/snapshot';
import {
  createFakeNotificationBackend,
  type FakeNotificationBackend,
  type FakeNotificationOptions,
} from './notifications/backend.fake';
import { createNotificationScheduler, type LocalTime } from './notifications/scheduler';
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
import {
  createFakePurchases,
  type FakePurchases,
  type FakePurchasesOptions,
} from './purchases/purchases.fake';
import { REPOSITORIES } from './runtime';
import { createFakeLabelCamera } from './labelReader/labelCamera.fake';
import {
  createFakeLabelReader,
  type FakeLabelReader,
  type FakeLabelReaderOptions,
} from './labelReader/labelReader.fake';
import { createFakeScanner, type FakeScannerOptions } from './scanner/scanner.fake';
import type { Services } from './types';

export interface FakeServices extends Services {
  platform: FakePlatform;
  files: FakeSnapshotFiles;
  http: FakeHttp;
  notificationBackend: FakeNotificationBackend;
  purchases: FakePurchases;
  labelReader: FakeLabelReader;
}

export function createFakeServices(
  clock: Clock,
  options: {
    platform?: FakePlatformOptions;
    scanner?: FakeScannerOptions;
    notifications?: FakeNotificationOptions;
    purchases?: FakePurchasesOptions;
    labelReader?: FakeLabelReaderOptions;
    /** Local wall-clock time; default: the fake clock's instant read as local `YYYY-MM-DDTHH:mm` (UTC). */
    time?: LocalTime;
  } = {},
): FakeServices {
  const platform = createFakePlatform(options.platform);
  const notificationBackend = createFakeNotificationBackend({
    supportsSystemNotifications: platform.capabilities.systemNotifications,
    ...options.notifications,
  });
  const time: LocalTime = options.time ?? {
    nowLocal: () => clock.now().slice(0, 16),
    localDateOf: (instant) => instant.slice(0, 10),
    toDate: (local) => new Date(`${local}:00.000Z`),
  };
  const files = createFakeSnapshotFiles(() => clock.now());
  const http = createFakeHttp();
  const backup = createBackupService({
    files,
    clock,
    appVersion: platform.appVersion,
    storage: null,
  });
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
    notifications: createNotificationScheduler({ backend: notificationBackend, clock, time }),
    pdf: createPdfService({ clock }),
    purchases: createFakePurchases({
      available: platform.capabilities.tips,
      ...options.purchases,
    }),
    labelReader: createFakeLabelReader(options.labelReader),
    labelCamera: createFakeLabelCamera(),
    files,
    http,
    notificationBackend,
  };
}
