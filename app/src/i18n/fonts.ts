// SPDX-License-Identifier: GPL-3.0-only
// Script fonts (docs/architecture.md 12.4, 14.1). Inter is only the fallback after the system fonts.
// - latin and Latin Extended-A cuts: always declared (ui/theme/fonts.css) and precached.
// - Cyrillic cut: declared here, only while Russian is the app language, so neither the browser nor
//   the precache fetches it otherwise; it is then cached with the language's files (i18n/packs.ts).
// - Japanese and Simplified Chinese: system fonts only, picked by `:lang()` in fonts.css. No CJK font
//   is bundled.
import { LANGUAGE_INFO, type Language } from '../domain/languages';

export const INTER_CYRILLIC_URL = '/fonts/inter-cyrillic-wght.woff2';
const CYRILLIC_RANGE = 'U+0301, U+0400-045F, U+0490-0491, U+04B0-04B1, U+2116';

let cyrillic: FontFace | null = null;

/** Files the script of `language` needs offline besides its strings. */
export function scriptFontUrls(language: Language): string[] {
  return LANGUAGE_INFO[language].script === 'cyrillic' ? [INTER_CYRILLIC_URL] : [];
}

/** Adds or removes the Cyrillic Inter face for the app language. Safe where FontFace is missing. */
export function applyScriptFonts(language: Language): void {
  if (typeof document === 'undefined' || typeof FontFace === 'undefined' || !document.fonts) return;
  const wanted = LANGUAGE_INFO[language].script === 'cyrillic';
  if (wanted && cyrillic === null) {
    cyrillic = new FontFace('Inter', `url(${INTER_CYRILLIC_URL}) format('woff2')`, {
      style: 'normal',
      weight: '100 900',
      display: 'swap',
      unicodeRange: CYRILLIC_RANGE,
    });
    document.fonts.add(cyrillic);
  } else if (!wanted && cyrillic !== null) {
    document.fonts.delete(cyrillic);
    cyrillic = null;
  }
}
