// SPDX-License-Identifier: GPL-3.0-only
// Served by the `languagePacks` Vite plugin (scripts/language-packs.ts).

/** The languages this build offers (`VITE_LANGS`, untranslated ones dropped from store builds). */
declare const __MP_LANGUAGES__: readonly import('./domain/languages').Language[];
/** Each locale's translation status, read from its files' `_status` marker at build time. */
declare const __MP_LANGUAGE_STATUS__: Readonly<
  Record<import('./domain/languages').Language, 'translated' | 'untranslated'>
>;

declare module 'virtual:mp-language-packs' {
  /**
   * Per offered language beyond en and pt-PT, per namespace: the URL of its JSON file, or (under
   * Vitest, `inline`) the data itself.
   */
  export const packs: Readonly<
    Partial<Record<string, Readonly<Record<string, string | Record<string, unknown>>>>>
  >;
  /** Other files a language needs offline (the Cyrillic PDF font for ru), by URL. */
  export const files: Readonly<Partial<Record<string, readonly string[]>>>;
  export const inline: boolean;
}
