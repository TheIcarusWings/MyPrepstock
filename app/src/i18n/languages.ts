// SPDX-License-Identifier: GPL-3.0-only
// The languages this build offers (docs/architecture.md 14.1). The locale model itself (codes,
// native names, scripts) is domain/languages.ts; the build decides which of them are offered
// (`VITE_LANGS`, scripts/language-packs.ts) and reports each locale's translation status.
import {
  LANGUAGE_CODES,
  LANGUAGE_INFO,
  matchLanguage,
  BUNDLED_LANGUAGES,
  SHIPPED_LANGUAGES,
  type Language,
} from '../domain/languages';

export type LanguageStatus = 'translated' | 'untranslated';

/** The languages offered by this build, in locale-model order. Always includes English. */
export const ENABLED_LANGUAGES: readonly Language[] =
  typeof __MP_LANGUAGES__ === 'undefined' ? SHIPPED_LANGUAGES : __MP_LANGUAGES__;

const STATUS: Readonly<Partial<Record<Language, LanguageStatus>>> =
  typeof __MP_LANGUAGE_STATUS__ === 'undefined' ? {} : __MP_LANGUAGE_STATUS__;

export function languageStatus(language: Language): LanguageStatus {
  return STATUS[language] ?? (BUNDLED_LANGUAGES.includes(language) ? 'translated' : 'untranslated');
}

/**
 * Untranslated languages (English placeholder files) are marked in the picker. A store build never
 * offers them (scripts/language-packs.ts), so the mark only ever shows in dev and test-flag builds.
 */
export const MARK_UNTRANSLATED: boolean =
  import.meta.env.DEV || import.meta.env['VITE_TEST_FLAGS'] === '1';

export function isEnabledLanguage(value: unknown): value is Language {
  return typeof value === 'string' && (ENABLED_LANGUAGES as readonly string[]).includes(value);
}

/** The language the UI shows for a stored setting: itself when offered here, else English. */
export function uiLanguage(language: Language): Language {
  return ENABLED_LANGUAGES.includes(language) ? language : 'en';
}

/** Nearest offered language for the device's preference list (`es-MX` → es, else en). */
export function detectLanguage(
  deviceLanguages: readonly string[],
  available: readonly Language[] = ENABLED_LANGUAGES,
): Language {
  return matchLanguage(deviceLanguages, available);
}

export interface LanguageChoice {
  value: Language;
  /** The native name ("Deutsch"); never translated. */
  nativeName: string;
  /** Shown with a dev-only "(untranslated)" mark. */
  untranslated: boolean;
}

/** The picker rows: every offered language by its native name. */
export function languageChoices(): LanguageChoice[] {
  return LANGUAGE_CODES.filter((code) => ENABLED_LANGUAGES.includes(code)).map((code) => ({
    value: code,
    nativeName: LANGUAGE_INFO[code].nativeName,
    untranslated: MARK_UNTRANSLATED && languageStatus(code) === 'untranslated',
  }));
}
