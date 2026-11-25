// SPDX-License-Identifier: GPL-3.0-only
// i18n setup: docs/architecture.md section 14.1 to 14.3. Every locale file is bundled; nothing is
// fetched. ICU MessageFormat (plurals, selects) through i18next-icu.
//
// Initial JS budget (section 18.1): only the namespaces the shell needs before its first paint are
// imported statically (EAGER). Each screen namespace is its own chunk, loaded in both languages by
// `loadNamespaces` together with the page chunk that uses it, so the page never paints raw keys.
import i18next from 'i18next';
import ICU from 'i18next-icu';
import { initReactI18next } from 'react-i18next';
import type { Language } from '../domain/types';
import enCategories from './locales/en/categories.json';
import enCommon from './locales/en/common.json';
import enIllustrations from './locales/en/illustrations.json';
import enLocations from './locales/en/locations.json';
import enPresets from './locales/en/presets.json';
import enStartup from './locales/en/startup.json';
import enUnits from './locales/en/units.json';
import ptCategories from './locales/pt-PT/categories.json';
import ptCommon from './locales/pt-PT/common.json';
import ptIllustrations from './locales/pt-PT/illustrations.json';
import ptLocations from './locales/pt-PT/locations.json';
import ptPresets from './locales/pt-PT/presets.json';
import ptStartup from './locales/pt-PT/startup.json';
import ptUnits from './locales/pt-PT/units.json';

export const LANGUAGES: readonly Language[] = ['en', 'pt-PT'];
export const DEFAULT_LANGUAGE: Language = 'en';
export const DEFAULT_NS = 'common';
export const LANGUAGE_KEY = 'mp.language';

/** Namespaces bundled with the shell: needed before the first paint, or by shared helpers. */
export const resources = {
  en: {
    common: enCommon,
    units: enUnits,
    categories: enCategories,
    locations: enLocations,
    illustrations: enIllustrations,
    presets: enPresets,
    startup: enStartup,
  },
  'pt-PT': {
    common: ptCommon,
    units: ptUnits,
    categories: ptCategories,
    locations: ptLocations,
    illustrations: ptIllustrations,
    presets: ptPresets,
    startup: ptStartup,
  },
} as const;

type Bundle = { default: Record<string, unknown> };

/** One namespace per file; later tasks add their screen namespaces here (section 14.2). */
const LAZY = {
  onboarding: {
    en: () => import('./locales/en/onboarding.json'),
    'pt-PT': () => import('./locales/pt-PT/onboarding.json'),
  },
  dashboard: {
    en: () => import('./locales/en/dashboard.json'),
    'pt-PT': () => import('./locales/pt-PT/dashboard.json'),
  },
  inventory: {
    en: () => import('./locales/en/inventory.json'),
    'pt-PT': () => import('./locales/pt-PT/inventory.json'),
  },
  item: {
    en: () => import('./locales/en/item.json'),
    'pt-PT': () => import('./locales/pt-PT/item.json'),
  },
  scan: {
    en: () => import('./locales/en/scan.json'),
    'pt-PT': () => import('./locales/pt-PT/scan.json'),
  },
  add: {
    en: () => import('./locales/en/add.json'),
    'pt-PT': () => import('./locales/pt-PT/add.json'),
  },
  kitReview: {
    en: () => import('./locales/en/kitReview.json'),
    'pt-PT': () => import('./locales/pt-PT/kitReview.json'),
  },
  settings: {
    en: () => import('./locales/en/settings.json'),
    'pt-PT': () => import('./locales/pt-PT/settings.json'),
  },
  expiring: {
    en: () => import('./locales/en/expiring.json'),
    'pt-PT': () => import('./locales/pt-PT/expiring.json'),
  },
  reminders: {
    en: () => import('./locales/en/reminders.json'),
    'pt-PT': () => import('./locales/pt-PT/reminders.json'),
  },
  notifications: {
    en: () => import('./locales/en/notifications.json'),
    'pt-PT': () => import('./locales/pt-PT/notifications.json'),
  },
  exportImport: {
    en: () => import('./locales/en/exportImport.json'),
    'pt-PT': () => import('./locales/pt-PT/exportImport.json'),
  },
  pdf: {
    en: () => import('./locales/en/pdf.json'),
    'pt-PT': () => import('./locales/pt-PT/pdf.json'),
  },
  support: {
    en: () => import('./locales/en/support.json'),
    'pt-PT': () => import('./locales/pt-PT/support.json'),
  },
} satisfies Record<string, Record<Language, () => Promise<Bundle>>>;

export type LazyNamespace = keyof typeof LAZY;
export const LAZY_NAMESPACES = Object.keys(LAZY) as LazyNamespace[];

// Typed keys: a missing key is a compile error (section 14.3 rule 7). The `en` files define the
// shape; the lazy ones are type-only imports, so they add nothing to the bundle.
type AllResources = (typeof resources)['en'] & {
  onboarding: typeof import('./locales/en/onboarding.json');
  dashboard: typeof import('./locales/en/dashboard.json');
  inventory: typeof import('./locales/en/inventory.json');
  item: typeof import('./locales/en/item.json');
  scan: typeof import('./locales/en/scan.json');
  add: typeof import('./locales/en/add.json');
  kitReview: typeof import('./locales/en/kitReview.json');
  settings: typeof import('./locales/en/settings.json');
  expiring: typeof import('./locales/en/expiring.json');
  reminders: typeof import('./locales/en/reminders.json');
  notifications: typeof import('./locales/en/notifications.json');
  exportImport: typeof import('./locales/en/exportImport.json');
  pdf: typeof import('./locales/en/pdf.json');
  support: typeof import('./locales/en/support.json');
};
declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: typeof DEFAULT_NS;
    resources: AllResources;
  }
}

/** Bundles that arrived before i18next was initialised; `initI18n` adds them. */
const pendingBundles: { language: Language; ns: LazyNamespace; data: Record<string, unknown> }[] =
  [];
const nsLoads = new Map<LazyNamespace, Promise<void>>();

function addBundle(language: Language, ns: LazyNamespace, data: Record<string, unknown>): void {
  if (i18next.isInitialized) i18next.addResourceBundle(language, ns, data, true, true);
  else pendingBundles.push({ language, ns, data });
}

/**
 * Loads screen namespaces in every language (so a language switch is immediate). Page chunks
 * await this together with their own import, so their first render already has the strings.
 * Bundled with the app and precached: works offline.
 */
export function loadNamespaces(namespaces: readonly LazyNamespace[]): Promise<void> {
  return Promise.all(
    namespaces.map((ns) => {
      let load = nsLoads.get(ns);
      if (!load) {
        load = Promise.all(
          LANGUAGES.map(async (language) =>
            addBundle(language, ns, (await LAZY[ns][language]()).default),
          ),
        ).then(() => undefined);
        load.catch(() => nsLoads.delete(ns));
        nsLoads.set(ns, load);
      }
      return load;
    }),
  ).then(() => undefined);
}

/** `loader` (a page chunk import) resolved once `namespaces` are loaded too: for `React.lazy`. */
export function withNamespaces<T>(
  namespaces: readonly LazyNamespace[],
  loader: () => Promise<T>,
): Promise<T> {
  return Promise.all([loader(), loadNamespaces(namespaces)]).then(([module]) => module);
}

export function isLanguage(value: unknown): value is Language {
  return value === 'en' || value === 'pt-PT';
}

/** `pt*` becomes pt-PT, anything else English (section 4.3). */
export function detectLanguage(deviceLanguages: readonly string[]): Language {
  const first = deviceLanguages[0] ?? '';
  return first.toLowerCase().startsWith('pt') ? 'pt-PT' : 'en';
}

export function readStoredLanguage(): Language | null {
  try {
    const value = window.localStorage.getItem(LANGUAGE_KEY);
    return isLanguage(value) ? value : null;
  } catch {
    return null;
  }
}

function storeLanguage(language: Language): void {
  try {
    window.localStorage.setItem(LANGUAGE_KEY, language);
  } catch {
    /* storage blocked: the database still holds the setting */
  }
}

function applyDocumentLanguage(language: string): void {
  if (typeof document !== 'undefined') document.documentElement.lang = language;
}

let initPromise: Promise<typeof i18next> | null = null;

/**
 * Initialises the shared i18next instance. `language` comes from settings once the database is
 * open (T4); until then the localStorage mirror, then the device language, is used.
 */
export function initI18n(language?: Language): Promise<typeof i18next> {
  initPromise ??= (async () => {
    const initial =
      language ??
      readStoredLanguage() ??
      detectLanguage(typeof navigator === 'undefined' ? [] : navigator.languages);
    await i18next
      .use(ICU)
      .use(initReactI18next)
      .init({
        resources,
        lng: initial,
        fallbackLng: DEFAULT_LANGUAGE,
        supportedLngs: [...LANGUAGES],
        defaultNS: DEFAULT_NS,
        ns: Object.keys(resources.en),
        partialBundledLanguages: true,
        interpolation: { escapeValue: false },
        react: { useSuspense: false },
      });
    for (const { language: lng, ns, data } of pendingBundles.splice(0))
      i18next.addResourceBundle(lng, ns, data, true, true);
    applyDocumentLanguage(initial);
    i18next.on('languageChanged', applyDocumentLanguage);
    return i18next;
  })();
  return initPromise;
}

/** Changes the app language, updates <html lang> and the first-paint mirror. */
export async function setLanguage(language: Language): Promise<void> {
  await initI18n(language);
  await i18next.changeLanguage(language);
  storeLanguage(language);
}

export default i18next;
