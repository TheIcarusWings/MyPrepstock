// SPDX-License-Identifier: GPL-3.0-only
// Dates and numbers: docs/architecture.md section 14.4. Every formatted value goes through these
// helpers, which wrap Intl with the formatting locale.
import { isLanguageCode, LANGUAGE_INFO, languageForTag, type Language } from '../domain/languages';
import type { LocalDate, UnitId } from '../domain/types';
import i18n from './index';

export type FormatLocale = string;

/** The app language for an i18next language code ("de", "pt-PT", "en-XA" → en). */
function appLanguageOf(code: string): Language {
  if (isLanguageCode(code)) return code;
  return languageForTag(code) ?? 'en';
}

/**
 * The formatting locale: the device locale when its language matches the app language (an American
 * reading English gets "Nov 24, 2026", an Austrian reading German "24. Nov. 2026" with de-AT
 * numbers), otherwise the language's own tag from the locale model (en-GB, de-DE, ja-JP …).
 * Portuguese always formats as pt-PT (a pt-BR device would otherwise group digits with dots).
 */
export function getFormatLocale(
  appLanguage: string,
  deviceLocales: readonly string[] = typeof navigator === 'undefined' ? [] : navigator.languages,
): FormatLocale {
  const language = appLanguageOf(appLanguage);
  if (language === 'pt-PT') return 'pt-PT';
  const match = deviceLocales.find((tag) => languageForTag(tag) === language);
  return match ?? LANGUAGE_INFO[language].bcp47;
}

function locale(): FormatLocale {
  return getFormatLocale(i18n.language || 'en');
}

function isPortuguese(loc: FormatLocale): boolean {
  return loc.startsWith('pt');
}

function isEnglish(loc: FormatLocale): boolean {
  return loc.toLowerCase().startsWith('en');
}

/** A LocalDate as a UTC instant, so the printed day never shifts with the time zone. */
function utc(date: LocalDate): number {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  return Date.UTC(y, m - 1, d);
}

export function formatNumber(value: number, options: Intl.NumberFormatOptions = {}): string {
  return new Intl.NumberFormat(locale(), { useGrouping: 'always', ...options }).format(value);
}

/** One decimal, always: "5.2", "6.0" (pt-PT "5,2", "6,0"). */
export function formatDays(value: number): string {
  return formatNumber(value, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}

/* ------------------------------------------------------------------ */
/* Lists, sentences, counters and unit symbols                         */
/* ------------------------------------------------------------------ */

/** The app language of an explicit language, else of the current i18next language. */
function languageOf(language?: string): Language {
  return appLanguageOf(language ?? (i18n.language || 'en'));
}

/** Languages written without spaces between sentences or between a number and its counter. */
function isCjk(language: Language): boolean {
  return language === 'ja' || language === 'zh-Hans';
}

/**
 * How a list reads (Intl.ListFormat, `conjunction` type):
 * - `and`: with a final conjunction: "Water and food", "Water, food and pet food" (en-GB: no
 *   serial comma), "Água e comida", "水、食料", "水和食物";
 * - `enumeration`: no conjunction, every item joined with the list's middle separator: "2 adults,
 *   1 child" (", " in the alphabetic languages), "大人2人、子ども1人" (ja, zh-Hans: "、"). For runs
 *   that a message continues ("A, B and 2 more") or that are not a closed set.
 * CLDR's `unit` lists are not used: ru and zh-Hans write those with spaces or nothing at all.
 */
export type ListKind = 'and' | 'enumeration';

const separators = new Map<string, string>();

/** The separator CLDR puts between the first items of a list: ", " or "、". */
function listSeparator(tag: string): string {
  let separator = separators.get(tag);
  if (separator === undefined) {
    const parts = new Intl.ListFormat(tag, { type: 'conjunction', style: 'long' }).formatToParts([
      'a',
      'b',
      'c',
    ]);
    separator = parts.find((part) => part.type === 'literal')?.value ?? ', ';
    separators.set(tag, separator);
  }
  return separator;
}

/**
 * Joins translated parts with the list punctuation of the language. The list locale is the
 * language's own tag (en-GB, not the device's en-US), so English never gains a serial comma.
 */
export function formatList(
  parts: readonly string[],
  kind: ListKind = 'and',
  language?: string,
): string {
  const items = parts.filter((part) => part !== '');
  const tag = LANGUAGE_INFO[languageOf(language)].bcp47;
  if (kind === 'enumeration') return items.join(listSeparator(tag));
  if (items.length === 0) return '';
  return new Intl.ListFormat(tag, { type: 'conjunction', style: 'long' }).format(items);
}

const CJK_STOP = /[。！？．]$/u;

/**
 * Joins whole sentences (or a sentence and a bracketed aside): one space in alphabetic scripts,
 * none in ja and zh-Hans or after a CJK full stop ("水が最初になくなります。食料は…").
 */
export function joinSentences(parts: readonly string[], language?: string): string {
  const cjk = isCjk(languageOf(language));
  return parts
    .filter((part) => part !== '')
    .reduce(
      (text, part) =>
        text === '' ? part : `${text}${cjk || CJK_STOP.test(text) ? '' : ' '}${part}`,
      '',
    );
}

/** The gap between a sentence and what follows it (a link, say): " ", or "" in ja and zh-Hans. */
export function sentenceSpace(language?: string): string {
  return isCjk(languageOf(language)) ? '' : ' ';
}

const CJK_START =/^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;

/**
 * A formatted number and a counter word: "12 bottles", "12 garrafas", but "12本", "12瓶" (ja and
 * zh-Hans write a counter straight after the number; a Latin custom label keeps its space).
 */
export function countText(count: number, word: string, language?: string): string {
  const number = formatNumber(count);
  if (word === '') return number;
  const tight = isCjk(languageOf(language)) && CJK_START.test(word);
  return `${number}${tight ? '' : ' '}${word}`;
}

/** The unit symbols the app shows (§5.1): metric, US customary and kcal. */
export type UnitSymbol = 'ml' | 'L' | 'g' | 'kg' | 'kcal' | 'fl oz' | 'gal' | 'oz' | 'lb';

/**
 * Languages that write the metric symbols in their own script. Every other language (and US
 * customary everywhere) keeps the international symbols, as its translations do.
 */
const LOCAL_SYMBOLS: Partial<Record<Language, Partial<Record<UnitSymbol, string>>>> = {
  ru: { ml: 'мл', L: 'л', g: 'г', kg: 'кг', kcal: 'ккал' },
};

/** "L" in most languages, "л" in Russian. */
export function unitSymbol(symbol: UnitSymbol, language?: string): string {
  return LOCAL_SYMBOLS[languageOf(language)]?.[symbol] ?? symbol;
}

/** A number and a unit symbol: "1.5 L", "1,5 л", "500 ml". */
export function formatMeasure(
  value: number,
  symbol: UnitSymbol,
  options: Intl.NumberFormatOptions = {},
): string {
  return `${formatNumber(value, options)} ${unitSymbol(symbol)}`;
}

/** Metric display of a volume stored in millilitres: "500 ml", "52.5 L", "70 L". */
export function formatVolume(ml: number): string {
  if (ml < 1000) return formatMeasure(ml, 'ml');
  return formatMeasure(ml / 1000, 'L', { maximumFractionDigits: 1 });
}

/** Metric display of a mass stored in grams: "250 g", "3 kg", "1.75 kg". */
export function formatMass(grams: number): string {
  if (grams < 1000) return formatMeasure(grams, 'g');
  return formatMeasure(grams / 1000, 'kg', { maximumFractionDigits: 2 });
}

/** Energy in whole kcal: "32,480 kcal", "32 480 ккал". */
export function formatKcal(kcal: number): string {
  return formatMeasure(Math.round(kcal), 'kcal');
}

/**
 * English short months are three letters, as in the design ("Sep 2029", "Mar 2027"): en-GB CLDR
 * data writes September as "Sept", so the month part is cut to three letters.
 */
function englishShort(format: Intl.DateTimeFormat, value: number): string {
  return format
    .formatToParts(value)
    .map((part) => (part.type === 'month' ? part.value.slice(0, 3) : part.value))
    .join('');
}

/**
 * "24 Nov 2026" (en-GB) or "24 nov. 2026" (pt-PT); other languages use their CLDR medium pattern:
 * "24. Nov. 2026" (de), "24 нояб. 2026 г." (ru), "2026年11月24日" (ja, zh-Hans).
 */
export function formatDate(date: LocalDate): string {
  const loc = locale();
  const value = utc(date);
  if (!isPortuguese(loc) && !isEnglish(loc)) {
    return new Intl.DateTimeFormat(loc, {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(value);
  }
  if (isEnglish(loc)) {
    return englishShort(
      new Intl.DateTimeFormat(loc, {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        timeZone: 'UTC',
      }),
      value,
    );
  }
  // CLDR's pt-PT pattern for day + short month + year is numeric ("24/11/2026"); the design wants
  // the short month name, so the parts are joined by hand.
  const day = new Intl.DateTimeFormat(loc, { day: 'numeric', timeZone: 'UTC' }).format(value);
  const month = new Intl.DateTimeFormat(loc, { month: 'short', timeZone: 'UTC' }).format(value);
  const year = new Intl.DateTimeFormat(loc, { year: 'numeric', timeZone: 'UTC' }).format(value);
  return `${day} ${month} ${year}`;
}

/**
 * "Nov 2027" (en-GB) or "nov. 2027" (pt-PT); other languages use CLDR: "Nov. 2027" (de),
 * "2027年11月" (ja), and Russian without CLDR's "г.": "нояб. 2027". `yearMonth` is `YYYY-MM`.
 */
export function formatMonth(yearMonth: string): string {
  const loc = locale();
  const value = utc(`${yearMonth}-01`);
  if (!isPortuguese(loc) && !isEnglish(loc)) {
    const text = new Intl.DateTimeFormat(loc, {
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(value);
    // Russian: CLDR appends "г." ("март 2027 г."); a month and a year read correctly without it
    // and stay on one line in the narrow places this format is for (tiles, badges, batch rows).
    return loc.startsWith('ru') ? text.replace(/\s*г\.$/u, '') : text;
  }
  if (isEnglish(loc)) {
    return englishShort(
      new Intl.DateTimeFormat(loc, { month: 'short', year: 'numeric', timeZone: 'UTC' }),
      value,
    );
  }
  const month = new Intl.DateTimeFormat(loc, { month: 'short', timeZone: 'UTC' }).format(value);
  const year = new Intl.DateTimeFormat(loc, { year: 'numeric', timeZone: 'UTC' }).format(value);
  return `${month} ${year}`;
}

/** A ratio as a percentage in the app language: 0.85 → "85%" (en), "85 %" (de, fr: no-break spaces). */
export function formatPercent(ratio: number, options: Intl.NumberFormatOptions = {}): string {
  return new Intl.NumberFormat(locale(), {
    style: 'percent',
    maximumFractionDigits: 0,
    ...options,
  }).format(ratio);
}

/** `HH:mm` shown with the device's 12/24 hour preference (through the formatting locale). */
export function formatTime(time: string): string {
  const [h, m] = time.split(':').map(Number) as [number, number];
  return new Intl.DateTimeFormat(locale(), {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'UTC',
  }).format(Date.UTC(1970, 0, 1, h, m));
}

/**
 * The grammatical role of a quantity in its sentence: `subject` for a plain count ("1 bottle",
 * ru "1 бутылка") and `object` after a verb that acts on it ("Use 1 bottle", ru "Использовать
 * 1 бутылку", pl "Zużyj 1 butelkę"). Languages without cases have the same words in both.
 */
export type QuantityForm = 'subject' | 'object';

/** The key of a unit's noun in units.json for that role (`object.bottle` for the object form). */
export function unitKey(unit: Exclude<UnitId, 'custom'>, form: QuantityForm = 'subject'): string {
  return form === 'object' ? `object.${unit}` : unit;
}

/** "12 bottles", "12本"; `custom` shows the user's label unchanged. */
export function formatQuantity(
  count: number,
  unit: UnitId,
  unitLabel: string | null = null,
  form: QuantityForm = 'subject',
): string {
  if (unit === 'custom') return countText(count, (unitLabel ?? '').trim());
  const t = i18n.t as unknown as (k: string, o?: Record<string, unknown>) => string;
  return countText(count, t(unitKey(unit, form), { ns: 'units', count }));
}
