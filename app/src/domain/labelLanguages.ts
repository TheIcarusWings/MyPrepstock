// SPDX-License-Identifier: GPL-3.0-only
// MyPrepstock — which recognition languages a reading uses (ADR-0009 owner decision 4): the app language plus
// English at first use (kcal, kJ and g are Latin letters even on Cyrillic and CJK labels). The
// failure screen's "The label uses another alphabet" picks another script; its data is downloaded
// when needed. Apple Vision's language codes are mapped here too.
import type { Language } from './languages';

/** Tesseract language codes of the ten app languages. */
export type OcrLang = 'eng' | 'por' | 'spa' | 'fra' | 'deu' | 'ita' | 'pol' | 'rus' | 'jpn' | 'chi_sim';

/** The alphabets the failure screen offers (label-check.md §4.3 "The label uses another alphabet"). */
export type LabelScript = 'latin' | 'cyrillic' | 'japanese' | 'chinese';

export const APP_OCR_LANG: Readonly<Record<Language, OcrLang>> = {
  en: 'eng',
  'pt-PT': 'por',
  es: 'spa',
  fr: 'fra',
  de: 'deu',
  it: 'ita',
  pl: 'pol',
  ru: 'rus',
  ja: 'jpn',
  'zh-Hans': 'chi_sim',
};

export const SCRIPT_OF_LANG: Readonly<Record<OcrLang, LabelScript>> = {
  eng: 'latin',
  por: 'latin',
  spa: 'latin',
  fra: 'latin',
  deu: 'latin',
  ita: 'latin',
  pol: 'latin',
  rus: 'cyrillic',
  jpn: 'japanese',
  chi_sim: 'chinese',
};

export const LABEL_SCRIPTS: readonly LabelScript[] = ['latin', 'cyrillic', 'japanese', 'chinese'];

/** The app language first, then English (once). */
export function languagesFor(appLanguage: Language): OcrLang[] {
  const own = APP_OCR_LANG[appLanguage];
  return own === 'eng' ? ['eng'] : [own, 'eng'];
}

/**
 * The languages for a label in `script`: the app language when it is of that script, else the
 * script's own language; English always.
 */
export function languagesForScript(script: LabelScript, appLanguage: Language): OcrLang[] {
  const own = APP_OCR_LANG[appLanguage];
  if (SCRIPT_OF_LANG[own] === script) return languagesFor(appLanguage);
  const main: OcrLang = script === 'cyrillic' ? 'rus' : script === 'japanese' ? 'jpn' : script === 'chinese' ? 'chi_sim' : 'eng';
  return main === 'eng' ? ['eng'] : [main, 'eng'];
}

/**
 * Apple Vision's code for a language (`supportedRecognitionLanguages()` lists these). Polish has
 * none: it is Latin script and Vision reads it with English (ADR-0009), so it maps to `en-US`.
 */
export const VISION_CODE: Readonly<Record<OcrLang, string>> = {
  eng: 'en-US',
  por: 'pt-BR',
  spa: 'es-ES',
  fra: 'fr-FR',
  deu: 'de-DE',
  ita: 'it-IT',
  pol: 'en-US',
  rus: 'ru-RU',
  jpn: 'ja-JP',
  chi_sim: 'zh-Hans',
};

/**
 * Vision's languages for `langs`, or `null` when Vision on this iPhone lacks one of them (the
 * WebAssembly engine reads instead). Matching ignores case and accepts a bare language
 * ("pt" for "pt-BR"), since the list differs by iOS version.
 */
export function visionLanguages(langs: readonly OcrLang[], supported: readonly string[]): string[] | null {
  const have = supported.map((s) => s.toLowerCase());
  const out: string[] = [];
  for (const lang of langs) {
    const code = VISION_CODE[lang];
    const lower = code.toLowerCase();
    const base = lower.split('-')[0] as string;
    const hit = have.find((s) => s === lower) ?? have.find((s) => s.split('-')[0] === base && base !== 'zh');
    if (!hit) return null;
    const original = supported[have.indexOf(hit)] as string;
    if (!out.includes(original)) out.push(original);
  }
  return out;
}
