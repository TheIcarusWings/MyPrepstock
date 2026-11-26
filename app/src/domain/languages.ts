// SPDX-License-Identifier: GPL-3.0-only
// The locale model (docs/architecture.md 14.1): the one list of the languages the app can speak.
// Everything else (the `Language` type, settings validation, the export schema, the language
// picker, device-language detection, fonts and the PDF path) is derived from this table.
// Pure data and functions: no i18next, no navigator (architecture 3.1).

/** Every language code the app knows. The stored `Settings.language` is one of these. */
export const LANGUAGE_CODES = [
  'en',
  'pt-PT',
  'es',
  'fr',
  'de',
  'it',
  'pl',
  'ru',
  'ja',
  'zh-Hans',
] as const;

export type Language = (typeof LANGUAGE_CODES)[number];

/** The writing system: picks the UI font stack and the printable-sheet path. */
export type Script = 'latin' | 'cyrillic' | 'cjk';

export interface LanguageInfo {
  code: Language;
  /** The language's name in itself ("Deutsch", "Русский", "日本語"). Never translated. */
  nativeName: string;
  /** BCP 47 tag used for `Intl`, `<html lang>` and the formatting fallback. */
  bcp47: string;
  script: Script;
  /** Text direction. Every v1 language is left to right; kept for a future RTL language. */
  dir: 'ltr' | 'rtl';
  /**
   * True once a native speaker has reviewed the translation. Until then Settings → Language shows
   * a "community review welcome" note while the language is active. Set it when a review lands.
   */
  reviewed: boolean;
}

export const LANGUAGE_INFO: Readonly<Record<Language, LanguageInfo>> = {
  en: {
    code: 'en',
    nativeName: 'English',
    bcp47: 'en-GB',
    script: 'latin',
    dir: 'ltr',
    reviewed: true,
  },
  'pt-PT': {
    code: 'pt-PT',
    nativeName: 'Português (Portugal)',
    bcp47: 'pt-PT',
    script: 'latin',
    dir: 'ltr',
    reviewed: true,
  },
  es: {
    code: 'es',
    nativeName: 'Español',
    bcp47: 'es-ES',
    script: 'latin',
    dir: 'ltr',
    reviewed: false,
  },
  fr: {
    code: 'fr',
    nativeName: 'Français',
    bcp47: 'fr-FR',
    script: 'latin',
    dir: 'ltr',
    reviewed: false,
  },
  de: {
    code: 'de',
    nativeName: 'Deutsch',
    bcp47: 'de-DE',
    script: 'latin',
    dir: 'ltr',
    reviewed: false,
  },
  it: {
    code: 'it',
    nativeName: 'Italiano',
    bcp47: 'it-IT',
    script: 'latin',
    dir: 'ltr',
    reviewed: false,
  },
  pl: {
    code: 'pl',
    nativeName: 'Polski',
    bcp47: 'pl-PL',
    script: 'latin',
    dir: 'ltr',
    reviewed: false,
  },
  ru: {
    code: 'ru',
    nativeName: 'Русский',
    bcp47: 'ru-RU',
    script: 'cyrillic',
    dir: 'ltr',
    reviewed: false,
  },
  ja: {
    code: 'ja',
    nativeName: '日本語',
    bcp47: 'ja-JP',
    script: 'cjk',
    dir: 'ltr',
    reviewed: false,
  },
  'zh-Hans': {
    code: 'zh-Hans',
    nativeName: '简体中文',
    bcp47: 'zh-Hans-CN',
    script: 'cjk',
    dir: 'ltr',
    reviewed: false,
  },
};

/** The languages whose files are bundled with the app shell and precached; the rest are lazy packs. */
export const BUNDLED_LANGUAGES: readonly Language[] = ['en', 'pt-PT'];

/**
 * The languages a build offers when `VITE_LANGS` is not set: all ten (owner decision, 25 Nov 2026).
 * A production build still drops any locale marked untranslated (scripts/language-packs.ts).
 */
export const SHIPPED_LANGUAGES: readonly Language[] = LANGUAGE_CODES;

/** Whether the "community review welcome" note shows for a language (not yet reviewed). */
export function needsCommunityReview(language: Language): boolean {
  return !LANGUAGE_INFO[language].reviewed;
}

export function isLanguageCode(value: unknown): value is Language {
  return typeof value === 'string' && (LANGUAGE_CODES as readonly string[]).includes(value);
}

/**
 * The supported language for one BCP 47 tag, or null: `es-MX` → `es`, `pt-BR` → `pt-PT`,
 * `zh-CN` / `zh-SG` / `zh-Hans-*` → `zh-Hans`. Traditional Chinese (`zh-TW`, `zh-HK`, `zh-Hant-*`)
 * has no match: Simplified is not a substitute.
 */
export function languageForTag(tag: string): Language | null {
  const parts = tag.replace(/_/g, '-').toLowerCase().split('-');
  const base = parts[0] ?? '';
  if (base === 'zh') {
    const rest = parts.slice(1);
    if (rest.includes('hans')) return 'zh-Hans';
    if (rest.includes('hant') || rest.some((p) => p === 'tw' || p === 'hk' || p === 'mo'))
      return null;
    return 'zh-Hans';
  }
  if (base === 'pt') return 'pt-PT';
  return LANGUAGE_CODES.find((code) => code === base) ?? null;
}

/**
 * The nearest language for the device's preference list, among `available`: the first preferred
 * tag that maps to an available language wins, else English.
 */
export function matchLanguage(
  deviceLocales: readonly string[],
  available: readonly Language[] = SHIPPED_LANGUAGES,
): Language {
  for (const tag of deviceLocales) {
    const match = languageForTag(tag);
    if (match !== null && available.includes(match)) return match;
  }
  return 'en';
}

/**
 * Parses a `VITE_LANGS` value ("en,pt-PT,de" or "all") into the languages a build offers, in
 * `LANGUAGE_CODES` order. English is always included; unknown codes are ignored; empty → the default (all ten).
 */
export function parseLanguageList(spec: string | undefined): Language[] {
  const raw = (spec ?? '').trim();
  if (raw === '') return [...SHIPPED_LANGUAGES];
  if (raw === 'all') return [...LANGUAGE_CODES];
  const wanted = new Set(raw.split(',').map((s) => s.trim()));
  wanted.add('en');
  return LANGUAGE_CODES.filter((code) => wanted.has(code));
}
