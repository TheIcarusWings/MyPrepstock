// SPDX-License-Identifier: GPL-3.0-only
// i18n setup: docs/architecture.md section 14.1 to 14.3. All locale files are imported statically
// and bundled; nothing is fetched. ICU MessageFormat (plurals, selects) through i18next-icu.
import i18next from 'i18next';
import ICU from 'i18next-icu';
import { initReactI18next } from 'react-i18next';
import type { Language } from '../domain/types';
import enCategories from './locales/en/categories.json';
import enCommon from './locales/en/common.json';
import enIllustrations from './locales/en/illustrations.json';
import enLocations from './locales/en/locations.json';
import enOnboarding from './locales/en/onboarding.json';
import enPresets from './locales/en/presets.json';
import enScan from './locales/en/scan.json';
import enStartup from './locales/en/startup.json';
import enUnits from './locales/en/units.json';
import ptCategories from './locales/pt-PT/categories.json';
import ptCommon from './locales/pt-PT/common.json';
import ptIllustrations from './locales/pt-PT/illustrations.json';
import ptLocations from './locales/pt-PT/locations.json';
import ptOnboarding from './locales/pt-PT/onboarding.json';
import ptPresets from './locales/pt-PT/presets.json';
import ptScan from './locales/pt-PT/scan.json';
import ptStartup from './locales/pt-PT/startup.json';
import ptUnits from './locales/pt-PT/units.json';

export const LANGUAGES: readonly Language[] = ['en', 'pt-PT'];
export const DEFAULT_LANGUAGE: Language = 'en';
export const DEFAULT_NS = 'common';
export const LANGUAGE_KEY = 'mp.language';

/** One namespace per file; later tasks add their files here (section 14.2). */
export const resources = {
  en: {
    common: enCommon,
    units: enUnits,
    categories: enCategories,
    locations: enLocations,
    illustrations: enIllustrations,
    onboarding: enOnboarding,
    presets: enPresets,
    scan: enScan,
    startup: enStartup,
  },
  'pt-PT': {
    common: ptCommon,
    units: ptUnits,
    categories: ptCategories,
    locations: ptLocations,
    illustrations: ptIllustrations,
    onboarding: ptOnboarding,
    presets: ptPresets,
    scan: ptScan,
    startup: ptStartup,
  },
} as const;

// Typed keys: a missing key is a compile error (section 14.3 rule 7). The `en` files define the shape.
declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: typeof DEFAULT_NS;
    resources: (typeof resources)['en'];
  }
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
        interpolation: { escapeValue: false },
        react: { useSuspense: false },
      });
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
