// SPDX-License-Identifier: GPL-3.0-only
// i18n setup: docs/architecture.md section 14.1 to 14.3. ICU MessageFormat (plurals, selects)
// through i18next-icu. The locale model is domain/languages.ts; the languages a build offers are
// i18n/languages.ts (`VITE_LANGS`).
//
// en and pt-PT are bundled and precached. Initial JS budget (section 18.1): only the namespaces the
// shell needs before its first paint are imported statically (EAGER). Each screen namespace is its
// own chunk, loaded in en and pt-PT by `loadNamespaces` together with the page chunk that uses it, so
// the page never paints raw keys. Every other language is a language pack (i18n/packs.ts): its files
// are fetched only while it is the app language, and a missing key falls back to en.
import i18next from 'i18next';
import ICU from 'i18next-icu';
import { initReactI18next } from 'react-i18next';
import {
  LANGUAGE_CODES,
  LANGUAGE_INFO,
  BUNDLED_LANGUAGES,
  type Language,
} from '../domain/languages';
import { applyScriptFonts, scriptFontUrls } from './fonts';
import { detectLanguage, isEnabledLanguage, uiLanguage } from './languages';
import { cacheLanguageFiles, loadPack } from './packs';
import { pseudoLocaleEnabled, pseudoLocalize } from './pseudo';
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

export {
  detectLanguage,
  ENABLED_LANGUAGES,
  languageChoices,
  uiLanguage,
  type LanguageChoice,
} from './languages';
export { PSEUDO_LOCALE, pseudoLocalize, setPseudoLocale } from './pseudo';

/** The languages with bundled, precached files; the others are language packs (i18n/packs.ts). */
type ShippedLanguage = 'en' | 'pt-PT';
const isShipped = (language: string): language is ShippedLanguage =>
  (BUNDLED_LANGUAGES as readonly string[]).includes(language);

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
  // "Read from label" (ADR-0009): loaded with the reader's lazy chunk, which the PWA caches with the
  // reading data instead of precaching it (vite.config.ts).
  labelReader: {
    en: () => import('./locales/en/labelReader.json'),
    'pt-PT': () => import('./locales/pt-PT/labelReader.json'),
  },
  // The desktop web layout (docs/design/desktop-web.md §9 rule 5): loaded with the desktop chunk.
  desktop: {
    en: () => import('./locales/en/desktop.json'),
    'pt-PT': () => import('./locales/pt-PT/desktop.json'),
  },
  // The essentials picker (docs/design/add-essentials.md E 10): loaded with its page or dialog.
  essentials: {
    en: () => import('./locales/en/essentials.json'),
    'pt-PT': () => import('./locales/pt-PT/essentials.json'),
  },
  // The shopping list (docs/design/shopping-list.md SL 13): loaded with its page.
  shopping: {
    en: () => import('./locales/en/shopping.json'),
    'pt-PT': () => import('./locales/pt-PT/shopping.json'),
  },
} satisfies Record<string, Record<ShippedLanguage, () => Promise<Bundle>>>;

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
  desktop: typeof import('./locales/en/desktop.json');
  essentials: typeof import('./locales/en/essentials.json');
  shopping: typeof import('./locales/en/shopping.json');
  labelReader: typeof import('./locales/en/labelReader.json');
};
declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: typeof DEFAULT_NS;
    resources: AllResources;
  }
}

/** Bundles that arrived before i18next was initialised; `initI18n` adds them. */
const pendingBundles: { language: Language; ns: string; data: Record<string, unknown> }[] = [];
/** One load per language and namespace (`de/dashboard`). */
const loads = new Map<string, Promise<void>>();
/** Screen namespaces asked for so far: a language chosen later loads these too. */
const requested = new Set<LazyNamespace>();
const EAGER_NAMESPACES = Object.keys(resources.en);
/** The language shown (or about to be): a pack language's files load with every namespace. */
let active: Language = DEFAULT_LANGUAGE;

function addBundle(language: Language, ns: string, data: Record<string, unknown>): void {
  if (i18next.isInitialized) i18next.addResourceBundle(language, ns, data, true, true);
  else pendingBundles.push({ language, ns, data });
}

const LAZY_BY_NAME: Partial<Record<string, Record<ShippedLanguage, () => Promise<Bundle>>>> = LAZY;

function loadOne(language: Language, ns: string): Promise<void> {
  const key = `${language}/${ns}`;
  let load = loads.get(key);
  if (!load) {
    load = (async () => {
      if (isShipped(language)) {
        const importer = LAZY_BY_NAME[ns]?.[language];
        if (importer) addBundle(language, ns, (await importer()).default);
        return;
      }
      const data = await loadPack(language, ns);
      if (data) addBundle(language, ns, data);
    })();
    load.catch(() => loads.delete(key));
    loads.set(key, load);
  }
  return load;
}

/** A pack language's files. Never blocks the UI: a failure leaves its strings to the en fallback. */
function loadPackNamespaces(language: Language, namespaces: readonly string[]): Promise<void> {
  if (isShipped(language)) return Promise.resolve();
  return Promise.all(
    namespaces.map((ns) =>
      loadOne(language, ns).catch((error: unknown) => {
        if (import.meta.env.DEV) console.warn(`[i18n] ${language}/${ns} not loaded`, error);
      }),
    ),
  ).then(() => undefined);
}

/** The shell and every requested screen namespace of a pack language. */
function ensureLanguage(language: Language): Promise<void> {
  return loadPackNamespaces(language, [...EAGER_NAMESPACES, ...requested]);
}

/**
 * Loads screen namespaces in en and pt-PT (bundled and precached: works offline, and a switch
 * between the two is immediate) and in the active language when that is a pack. Page chunks await
 * this together with their own import, so their first render already has the strings.
 */
export function loadNamespaces(namespaces: readonly LazyNamespace[]): Promise<void> {
  for (const ns of namespaces) requested.add(ns);
  return Promise.all([
    ...namespaces.flatMap((ns) => BUNDLED_LANGUAGES.map((language) => loadOne(language, ns))),
    loadPackNamespaces(active, namespaces),
  ]).then(() => undefined);
}

/** `loader` (a page chunk import) resolved once `namespaces` are loaded too: for `React.lazy`. */
export function withNamespaces<T>(
  namespaces: readonly LazyNamespace[],
  loader: () => Promise<T>,
): Promise<T> {
  return Promise.all([loader(), loadNamespaces(namespaces)]).then(([module]) => module);
}

/** A language this build offers (i18n/languages.ts). */
export function isLanguage(value: unknown): value is Language {
  return isEnabledLanguage(value);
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

const INFO: Partial<Record<string, (typeof LANGUAGE_INFO)[Language]>> = LANGUAGE_INFO;

/** <html lang> and dir, and the script's font (the Cyrillic Inter cut only for ru). */
function applyDocumentLanguage(language: string): void {
  if (typeof document === 'undefined') return;
  const info = INFO[language];
  document.documentElement.lang = language;
  document.documentElement.dir = info?.dir ?? 'ltr';
  if (info) applyScriptFonts(info.code);
}

/** Keeps a pack language's files and its script's font in the offline cache. Best effort. */
function cacheForOffline(language: Language): void {
  if (isShipped(language)) return;
  void cacheLanguageFiles(language, scriptFontUrls(language)).catch(() => undefined);
}

/** Keys already warned about (dev builds only). */
const warned = new Set<string>();

/** Dev builds: a key missing in the shown language (answered by the en fallback) is logged once. */
function warnMissing(key: unknown, options: Record<string, unknown> | undefined): void {
  const language = (options?.['lng'] as string | undefined) ?? i18next.language;
  if (!language || language === 'en' || language === 'cimode') return;
  const raw: unknown = Array.isArray(key) ? (key as unknown[])[0] : key;
  if (typeof raw !== 'string') return;
  const split = raw.indexOf(':');
  const optionNs = options?.['ns'];
  const namespaces =
    split > 0
      ? [raw.slice(0, split)]
      : Array.isArray(optionNs)
        ? (optionNs as string[])
        : [typeof optionNs === 'string' ? optionNs : DEFAULT_NS];
  const path = split > 0 ? raw.slice(split + 1) : raw;
  const loaded = namespaces.filter((ns) => i18next.hasResourceBundle(language, ns));
  if (loaded.length === 0) return;
  if (loaded.some((ns) => i18next.getResource(language, ns, path) !== undefined)) return;
  const id = `${language}:${loaded[0] ?? ''}:${path}`;
  if (warned.has(id)) return;
  warned.add(id);
  console.warn(`[i18n] missing ${id}; showing en`);
}

/** Runs on every message: the en-XA pseudo-locale, and the dev-only missing-key warning. */
const postProcessor = {
  type: 'postProcessor' as const,
  name: 'mp',
  process(value: unknown, key: unknown, options: Record<string, unknown> | undefined): unknown {
    if (import.meta.env.DEV) warnMissing(key, options);
    return pseudoLocaleEnabled() && typeof value === 'string' ? pseudoLocalize(value) : value;
  },
};

let initPromise: Promise<typeof i18next> | null = null;

/**
 * Initialises the shared i18next instance. `language` comes from settings once the database is
 * open (T4); until then the localStorage mirror, then the device language, is used. A pack
 * language's shell files are loaded first, so the first paint is in that language.
 */
export function initI18n(language?: Language): Promise<typeof i18next> {
  initPromise ??= (async () => {
    const initial = uiLanguage(
      language ??
        readStoredLanguage() ??
        detectLanguage(typeof navigator === 'undefined' ? [] : navigator.languages),
    );
    active = initial;
    await ensureLanguage(initial);
    await i18next
      .use(ICU)
      .use(initReactI18next)
      .use(postProcessor)
      .init({
        resources,
        lng: initial,
        fallbackLng: DEFAULT_LANGUAGE,
        supportedLngs: [...LANGUAGE_CODES],
        defaultNS: DEFAULT_NS,
        ns: Object.keys(resources.en),
        partialBundledLanguages: true,
        interpolation: { escapeValue: false },
        postProcess: ['mp'],
        react: { useSuspense: false },
      });
    for (const { language: lng, ns, data } of pendingBundles.splice(0))
      i18next.addResourceBundle(lng, ns, data, true, true);
    applyDocumentLanguage(initial);
    i18next.on('languageChanged', applyDocumentLanguage);
    cacheForOffline(initial);
    return i18next;
  })();
  return initPromise;
}

/**
 * Changes the app language, updates <html lang> and the first-paint mirror. A pack language's
 * files load first (local or cached, so the switch still applies at once) and are then kept for
 * offline use. A language this build does not offer shows English.
 */
export async function setLanguage(language: Language): Promise<void> {
  const shown = uiLanguage(language);
  await initI18n(shown);
  active = shown;
  await ensureLanguage(shown);
  await i18next.changeLanguage(shown);
  storeLanguage(shown);
  cacheForOffline(shown);
}

export default i18next;
