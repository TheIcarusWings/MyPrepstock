// SPDX-License-Identifier: GPL-3.0-only
// The start-up gate's steps (docs/architecture.md 11.4), kept apart from the React component so
// they can be tested without rendering:
//   1. appearance from the localStorage mirror           main.tsx, before first paint
//   2. open db, seed if new                              startServices (lazy chunk), E12 / E13 / E15
//      (dev and test builds: `?seed=sample` loads the sample household here)
//   3. restore check (§10.4.6)                           backup.findRestorable → Restore screen
//   4. i18n with settings.language                       finishBoot
//   5. hide splash                                       App, once a screen is decided
//   6. route: onboarding if not completed, else tabs     finishBoot → `home`
//   7. after first paint: backup.start(), lookup-queue triggers, settings watchers, `begin()`
//      and the notification reconcile triggers (T17; the scanner preloads when Scan opens, T14)
import i18next from 'i18next';
import type { Language } from './domain/languages';
import { setLanguage } from './i18n';
import { ROUTES } from './routes';
import { startServices, type StartServicesOptions, type StartServicesResult } from './services';
import type { RestorableSnapshot } from './services/backup/types';
import type { ShareResult } from './services/platform/types';
import type { BaseServices, Services } from './services/types';

type Started = Extract<StartServicesResult, { status: 'ok' }>;

export type BootState =
  | { kind: 'error'; error: 'newerVersion' | 'unavailable' }
  | { kind: 'error'; error: 'upgradeFailed'; exportReadable(): Promise<ShareResult> }
  | { kind: 'restore'; snapshot: RestorableSnapshot; started: Started }
  | ReadyState;

export interface ReadyState {
  kind: 'ready';
  services: Services;
  /** Where `/` goes: Welcome while onboarding is not completed, else the Dashboard. */
  home: string;
  begin(): () => void;
}

export interface BootOptions extends StartServicesOptions {
  /** `?seed=sample` or `?seed=bag` (development and test builds only). */
  seed?: 'sample' | 'bag';
  /** `?lang=de` (development and test builds only): stored as settings.language at start-up. */
  lang?: Language;
  /** Tests replace phase 2. */
  start?: (base: BaseServices) => Promise<StartServicesResult>;
}

export async function bootApp(base: BaseServices, options: BootOptions = {}): Promise<BootState> {
  const { seed, lang, start, ...startOptions } = options;
  const started = await (start ? start(base) : startServices(base, startOptions));
  if (started.status === 'upgradeFailed') {
    return { kind: 'error', error: 'upgradeFailed', exportReadable: started.exportReadable };
  }
  if (started.status !== 'ok') return { kind: 'error', error: started.status };

  // Written out (not flagsEnabled()) so a production build drops the import and the fixture.
  if ((import.meta.env.DEV || import.meta.env.VITE_TEST_FLAGS === '1') && (seed === 'sample' || seed === 'bag')) {
    const { loadSampleHousehold } = await import('./devSeed');
    await loadSampleHousehold(seed);
  }
  if ((import.meta.env.DEV || import.meta.env.VITE_TEST_FLAGS === '1') && lang) {
    await started.services.repositories.settings.update({ language: lang });
  }

  const snapshot = await started.services.backup.findRestorable();
  if (snapshot) return { kind: 'restore', snapshot, started };
  return finishBoot(started);
}

/** Steps 4 and 6, after the restore check (or after Restore / Start fresh). */
export async function finishBoot(started: Started): Promise<ReadyState> {
  const settings = await started.services.repositories.settings.get();
  if (i18next.language !== settings.language) await setLanguage(settings.language);
  return {
    kind: 'ready',
    services: started.services,
    home: settings.onboardingCompletedAt === null ? ROUTES.welcome : ROUTES.home,
    begin: started.begin,
  };
}
