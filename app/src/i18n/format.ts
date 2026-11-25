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

/** Metric display of a volume stored in millilitres: "500 ml", "52.5 L", "70 L". */
export function formatVolume(ml: number): string {
  if (ml < 1000) return `${formatNumber(ml)} ml`;
  return `${formatNumber(ml / 1000, { maximumFractionDigits: 1 })} L`;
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
 * "2027年11月" (ja). `yearMonth` is `YYYY-MM`.
 */
export function formatMonth(yearMonth: string): string {
  const loc = locale();
  const value = utc(`${yearMonth}-01`);
  if (!isPortuguese(loc) && !isEnglish(loc)) {
    return new Intl.DateTimeFormat(loc, {
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(value);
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

/** "12 bottles"; `custom` shows the user's label unchanged. */
export function formatQuantity(
  count: number,
  unit: UnitId,
  unitLabel: string | null = null,
): string {
  if (unit === 'custom') return `${formatNumber(count)} ${unitLabel ?? ''}`.trim();
  return `${formatNumber(count)} ${i18n.t(unit, { ns: 'units', count })}`;
}
