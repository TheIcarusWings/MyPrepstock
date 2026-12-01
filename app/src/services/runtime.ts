// SPDX-License-Identifier: GPL-3.0-only
// The data-dependent half of the composition root (docs/architecture.md 3.2, 10.2, 10.4, 11.4).
// Loaded with a dynamic import by services/index.ts `startServices`, so the data layer (Dexie, the
// repositories, the backup writer) is not part of the initial JS (§18.1).
//
// `startServices` runs start-up step 2 (open the database, seed if new) and builds the services
// that need it. `begin()` is step 7: it starts the backup writer, the lookup-queue triggers, the
// settings watchers and the notification reconcile triggers once the first screen is up.
import { systemClock, type Clock } from '../data/clock';
import type { PrepDb } from '../data/db';
import type { IdGenerator } from '../data/ids';
import { observe } from '../data/live';
import { readRecoveryExport } from '../data/recovery';
import {
  batchesRepository,
  categoriesRepository,
  householdRepository,
  kitReviewsRepository,
  labelCorrectionsRepository,
  locationsRepository,
  petsRepository,
  productsRepository,
  settingsRepository,
  stockEventsRepository,
} from '../data/repositories';
import { startData } from '../data/startup';
import { ENABLED_LANGUAGES } from '../i18n/languages';
import { createSnapshotFiles } from './backup';
import { createLazyExportImport } from './exportImport';
import { createBackupService, type StorageManagerLike } from './backup/snapshot';
import type { SnapshotFiles } from './backup/types';
import {
  attachNotificationTriggers,
  createNotificationBackend,
  createNotificationScheduler,
} from './notifications';
import type { LocalTime } from './notifications/scheduler';
import type { NotificationBackend } from './notifications/types';
import { attachQueueTriggers, createLazyOff } from './off';
import type { OffHttp } from './off/types';
import { createOffDataPorts } from './offPorts';
import { createPdfService } from './pdf/service';
import { createPurchasesService } from './purchases';
import { createLabelCameraService, createLabelReader } from './labelReader';
import type { LabelReaderService } from './labelReader/types';
import type { PurchasesService } from './purchases/types';
import type { ShareResult } from './platform/types';
import type { BaseServices, Repositories, Services } from './types';

export interface StartServicesOptions {
  /** Names from the `?fake=` dev flag: `off` (no network), `backup` (in-memory snapshot files). */
  fake?: ReadonlySet<string>;
  /** Tests: a fake-indexeddb database, a fake clock and ids. */
  db?: PrepDb;
  clock?: Clock;
  newId?: IdGenerator;
  idb?: IDBFactory;
  /** Tests: snapshot files and the OFF transport. */
  files?: SnapshotFiles;
  offHttp?: OffHttp;
  /** Tests: the notification backend and the local wall clock the scheduler reads. */
  notificationBackend?: NotificationBackend;
  localTime?: LocalTime;
  /** Tests: the tip-jar service (the fake). */
  purchases?: PurchasesService;
  /** Tests: the label reader (the fake). */
  labelReader?: LabelReaderService;
  storage?: StorageManagerLike | null;
  /** Another tab opened a newer version of the database (this connection is closed). */
  onVersionChange?: () => void;
}

export type StartServicesResult =
  | {
      status: 'ok';
      services: Services;
      /** Step 7: backup writer, lookup-queue triggers, settings watchers. Returns a stop function. */
      begin(): () => void;
    }
  /** E13 */
  | { status: 'newerVersion'; storedVersion: number }
  /** E12: `exportReadable` shares what the old database still holds. */
  | { status: 'upgradeFailed'; storedVersion: number; exportReadable(): Promise<ShareResult> }
  /** E15 */
  | { status: 'unavailable' };

export const REPOSITORIES: Repositories = {
  household: householdRepository,
  settings: settingsRepository,
  pets: petsRepository,
  categories: categoriesRepository,
  locations: locationsRepository,
  products: productsRepository,
  batches: batchesRepository,
  stockEvents: stockEventsRepository,
  kitReviews: kitReviewsRepository,
  labelCorrections: labelCorrectionsRepository,
};

/** The snapshot files of this target (exported for tests). */
export async function snapshotFiles(
  base: BaseServices,
  options: StartServicesOptions,
  clock: Clock,
): Promise<SnapshotFiles> {
  if (options.files) return options.files;
  if (options.fake?.has('backup')) {
    const { createFakeSnapshotFiles } = await import('./backup/files.fake');
    // File times come from the injected clock, like every other time the services record.
    return createFakeSnapshotFiles(() => clock.now());
  }
  return createSnapshotFiles(base.platform.platform);
}

async function offHttp(options: StartServicesOptions): Promise<OffHttp | undefined> {
  if (options.offHttp) return options.offHttp;
  if (options.fake?.has('off')) {
    // Every lookup answers "not found" without touching the network, except, in a test-flag
    // build, the label-check fixtures (services/off/fixtures.fake.ts; kept out of production).
    if (import.meta.env.DEV || import.meta.env.VITE_TEST_FLAGS === '1') {
      const { createFixtureHttp } = await import('./off/fixtures.fake');
      return createFixtureHttp();
    }
    const { createFakeHttp } = await import('./off/off.fake');
    return createFakeHttp();
  }
  return undefined;
}

export async function startServices(
  base: BaseServices,
  options: StartServicesOptions = {},
): Promise<StartServicesResult> {
  const clock = options.clock ?? systemClock;
  const { platform } = base;
  const files = await snapshotFiles(base, options, clock);
  const backup = createBackupService({
    files,
    clock,
    appVersion: platform.appVersion,
    onPause: (cb) => platform.onPause(cb),
    storage: options.storage,
  });

  const opened = await startData({
    db: options.db,
    clock,
    newId: options.newId,
    idb: options.idb,
    // First run: the nearest language this build offers (architecture 4.3, 14.1).
    seed: { languages: ENABLED_LANGUAGES },
    // §6.2 rule 4: copy the newest snapshot before the schema changes (files only, no data context).
    onBeforeUpgrade: (oldVersion) => backup.preUpgradeCopy(oldVersion),
    onVersionChange: options.onVersionChange,
  });
  if (opened.status === 'newerVersion')
    return { status: 'newerVersion', storedVersion: opened.storedVersion };
  if (opened.status === 'unavailable') return { status: 'unavailable' };
  if (opened.status === 'upgradeFailed') {
    const name = options.db?.name;
    return {
      status: 'upgradeFailed',
      storedVersion: opened.storedVersion,
      async exportReadable() {
        try {
          const file = await readRecoveryExport({
            appVersion: platform.appVersion,
            now: clock.now(),
            name,
            idb: options.idb,
          });
          return await platform.shareFile(
            `myprepstock-recovery-${clock.today()}.json`,
            JSON.stringify(file, null, 2),
            'application/json',
          );
        } catch {
          return 'failed';
        }
      },
    };
  }

  const ports = createOffDataPorts(clock);
  const { off, lookupQueue } = createLazyOff({
    platform: platform.platform,
    appVersion: platform.appVersion,
    isOnline: () => platform.isOnline(),
    http: await offHttp(options),
    ...ports,
  });

  const notifications = createNotificationScheduler({
    backend:
      options.notificationBackend ?? (await createNotificationBackend(platform, options.fake)),
    clock,
    time: options.localTime,
  });

  const services: Services = {
    ...base,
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
    notifications,
    pdf: createPdfService({ clock }),
    purchases: options.purchases ?? createPurchasesService(platform, options.fake),
    labelReader: options.labelReader ?? createLabelReader(platform.platform, options.fake),
    labelCamera: createLabelCameraService(options.fake),
  };

  return {
    status: 'ok',
    services,
    begin() {
      const stops: Array<() => void> = [];
      // §10.4 rule 4: committed writes (debounced), app start, app going to the background.
      backup.start();
      stops.push(() => backup.stop());
      // A new day may have started while the app was in the background: flush writes the daily copy.
      stops.push(platform.onResume(() => void backup.flush()));
      // §10.2 rule 5: drain now, on resume and on reconnect.
      stops.push(attachQueueTriggers(platform, lookupQueue));
      stops.push(watchSettings(services));
      // §10.3.4: reconcile now, on resume, on data and settings changes, at midnight.
      stops.push(attachNotificationTriggers(platform, notifications, options.localTime));
      return () => {
        for (const stop of stops.splice(0)) stop();
      };
    },
  };
}

/**
 * Reacts to two settings, whoever changes them:
 *   - `lookupEnabled` turned off → `lookupQueue.clear()` (§10.2 rules 4 and 6); also when it is
 *     already off at start, so nothing queued can outlive the switch;
 *   - onboarding completed (or already completed at start) → `navigator.storage.persist()` once
 *     (§10.4 rule 2).
 */
export function watchSettings(services: Pick<Services, 'backup' | 'lookupQueue'>): () => void {
  let lookupEnabled: boolean | null = null;
  let persistRequested = false;
  return observe(
    () => settingsRepository.get(),
    (settings) => {
      if (lookupEnabled !== false && !settings.lookupEnabled) void services.lookupQueue.clear();
      lookupEnabled = settings.lookupEnabled;
      if (!persistRequested && settings.onboardingCompletedAt !== null) {
        persistRequested = true;
        void services.backup.requestPersistentStorage();
      }
    },
  );
}
