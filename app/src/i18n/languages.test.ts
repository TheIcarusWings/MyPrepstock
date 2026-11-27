// SPDX-License-Identifier: GPL-3.0-only
// T31 language infrastructure (docs/architecture.md 14): the locale model, device-language
// detection, CLDR plurals through i18next-icu, per-locale formatting, the language packs and the
// en-XA pseudo-locale.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createInstance } from 'i18next';
import ICU from 'i18next-icu';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  LANGUAGE_CODES,
  LANGUAGE_INFO,
  languageForTag,
  matchLanguage,
  parseLanguageList,
  BUNDLED_LANGUAGES,
  needsCommunityReview,
} from '../domain/languages';
import { localeNamespaces, localeStatus, offeredLanguages } from '../../scripts/language-packs.ts';
import i18n, { ENABLED_LANGUAGES, initI18n, languageChoices, setLanguage } from './index';
import {
  formatDate,
  formatDays,
  formatMonth,
  formatNumber,
  formatPercent,
  formatVolume,
  getFormatLocale,
} from './format';
import { loadPack, packNamespaces } from './packs';
import { pseudoLocalize, setPseudoLocale } from './pseudo';

/** Test instances have keys the app's typed resources do not know. */
type Untyped = (key: string, options: Record<string, unknown>) => string;

const NBSP = '\u00a0';
const NNBSP = '\u202f';
/** jsdom's import.meta.url is not a file URL; Vitest runs from app/. */
const LOCALES = join(process.cwd(), 'src/i18n/locales');

describe('locale model', () => {
  it('has the ten v1 languages, each with a native name, a BCP 47 tag, a script and LTR', () => {
    expect(LANGUAGE_CODES).toEqual([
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
    ]);
    expect(LANGUAGE_INFO.de.nativeName).toBe('Deutsch');
    expect(LANGUAGE_INFO.ru.nativeName).toBe('Русский');
    expect(LANGUAGE_INFO.ja.nativeName).toBe('日本語');
    expect(LANGUAGE_INFO['zh-Hans'].nativeName).toBe('简体中文');
    expect(LANGUAGE_INFO.ru.script).toBe('cyrillic');
    expect(LANGUAGE_INFO.ja.script).toBe('cjk');
    for (const code of LANGUAGE_CODES) {
      expect(LANGUAGE_INFO[code].code).toBe(code);
      expect(LANGUAGE_INFO[code].dir).toBe('ltr');
      expect(() => new Intl.Locale(LANGUAGE_INFO[code].bcp47)).not.toThrow();
    }
  });

  it('matches the nearest supported language for a device tag', () => {
    expect(languageForTag('es-MX')).toBe('es');
    expect(languageForTag('zh-CN')).toBe('zh-Hans');
    expect(languageForTag('zh-Hans-SG')).toBe('zh-Hans');
    expect(languageForTag('zh_CN')).toBe('zh-Hans');
    expect(languageForTag('zh-TW')).toBeNull();
    expect(languageForTag('zh-Hant-HK')).toBeNull();
    expect(languageForTag('pt-BR')).toBe('pt-PT');
    expect(languageForTag('de-AT')).toBe('de');
    expect(languageForTag('nl-NL')).toBeNull();
  });

  it('detects the first offered language in the device preference list, else en', () => {
    const all = LANGUAGE_CODES;
    expect(matchLanguage(['es-MX'], all)).toBe('es');
    expect(matchLanguage(['zh-CN'], all)).toBe('zh-Hans');
    expect(matchLanguage(['zh-Hans-HK'], all)).toBe('zh-Hans');
    expect(matchLanguage(['pt-BR'], all)).toBe('pt-PT');
    expect(matchLanguage(['nl-NL', 'fr-BE'], all)).toBe('fr');
    expect(matchLanguage(['nl-NL'], all)).toBe('en');
    expect(matchLanguage([], all)).toBe('en');
    // A build that offers only en and pt-PT never picks a pack language.
    expect(matchLanguage(['de-DE'], BUNDLED_LANGUAGES)).toBe('en');
  });

  it('parses VITE_LANGS: default all ten, "all", a list (English always in)', () => {
    expect(parseLanguageList(undefined)).toEqual([...LANGUAGE_CODES]);
    expect(parseLanguageList('')).toEqual([...LANGUAGE_CODES]);
    expect(parseLanguageList('en,pt-PT')).toEqual(['en', 'pt-PT']);
    expect(parseLanguageList('all')).toEqual([...LANGUAGE_CODES]);
    expect(parseLanguageList('de, pt-PT, xx')).toEqual(['en', 'pt-PT', 'de']);
  });

  it('store builds drop untranslated languages; dev and test-flag builds keep them', () => {
    const status = Object.fromEntries(
      LANGUAGE_CODES.map((l) => [l, BUNDLED_LANGUAGES.includes(l) ? 'translated' : 'untranslated']),
    ) as Parameters<typeof offeredLanguages>[1];
    expect(offeredLanguages('all', status, true)).toEqual({
      offered: ['en', 'pt-PT'],
      dropped: ['es', 'fr', 'de', 'it', 'pl', 'ru', 'ja', 'zh-Hans'],
    });
    expect(offeredLanguages('en,de', status, false).offered).toEqual(['en', 'de']);
  });

  it('this (test) build offers all ten languages by default, by native name', () => {
    expect(ENABLED_LANGUAGES).toEqual([...LANGUAGE_CODES]);
    expect(languageChoices().map((c) => c.nativeName)).toEqual([
      'English',
      'Português (Portugal)',
      'Español',
      'Français',
      'Deutsch',
      'Italiano',
      'Polski',
      'Русский',
      '日本語',
      '简体中文',
    ]);
  });

  it('the community review note is for the unreviewed languages only', () => {
    expect(needsCommunityReview('en')).toBe(false);
    expect(needsCommunityReview('pt-PT')).toBe(false);
    for (const code of LANGUAGE_CODES.filter((c) => c !== 'en' && c !== 'pt-PT'))
      expect(needsCommunityReview(code), code).toBe(true);
    expect(LANGUAGE_CODES.filter(needsCommunityReview)).toHaveLength(8);
  });

  it('every locale words the review note and its link', async () => {
    for (const code of LANGUAGE_CODES) {
      const settings = JSON.parse(readFileSync(join(LOCALES, code, 'settings.json'), 'utf-8')) as {
        language: { reviewNote: string; reviewLink: string };
      };
      expect(settings.language.reviewNote.length, code).toBeGreaterThan(10);
      expect(settings.language.reviewLink.length, code).toBeGreaterThan(1);
    }
  });
});

describe('placeholder locales', () => {
  it('every new locale has every en namespace and is marked untranslated (T32 translates)', () => {
    const en = localeNamespaces(LOCALES, 'en');
    expect(en.length).toBeGreaterThan(10);
    for (const code of LANGUAGE_CODES) {
      expect(localeNamespaces(LOCALES, code), code).toEqual(en);
    }
    expect(localeStatus(LOCALES, 'en')).toBe('translated');
    expect(localeStatus(LOCALES, 'pt-PT')).toBe('translated');
  });

  it('a pack language loads its files without the _status marker', async () => {
    expect(await packNamespaces('de')).toContain('dashboard');
    const common = await loadPack('de', 'common');
    expect(common).not.toBeNull();
    expect(common).not.toHaveProperty('_status');
    expect(common).toHaveProperty('actions');
  });
});

describe('ICU plurals follow CLDR (i18next-icu)', () => {
  const message = '{count, plural, one {# one} few {# few} many {# many} other {# other}}';
  async function plural(lng: string, counts: number[]): Promise<string[]> {
    const instance = createInstance();
    await instance.use(ICU).init({
      lng,
      fallbackLng: 'en',
      resources: { [lng]: { translation: { m: message } } },
    });
    const t = instance.t as unknown as Untyped;
    return counts.map((count) => t('m', { count }));
  }

  it('pl: one / few / many / other', async () => {
    expect(await plural('pl', [1, 2, 4, 5, 12, 22, 25, 1.5])).toEqual([
      '1 one',
      '2 few',
      '4 few',
      '5 many',
      '12 many',
      '22 few',
      '25 many',
      '1,5 other',
    ]);
  });

  it('ru: one / few / many / other', async () => {
    expect(await plural('ru', [1, 21, 3, 5, 11, 111, 2.5])).toEqual([
      '1 one',
      '21 one',
      '3 few',
      '5 many',
      '11 many',
      '111 many',
      '2,5 other',
    ]);
  });

  it('ja and zh-Hans: other only', async () => {
    expect(await plural('ja', [0, 1, 2, 5])).toEqual(['0 other', '1 other', '2 other', '5 other']);
    expect(await plural('zh-Hans', [1, 3])).toEqual(['1 other', '3 other']);
  });

  it('a real message: days left in Russian', async () => {
    const instance = createInstance();
    await instance.use(ICU).init({
      lng: 'ru',
      resources: {
        ru: {
          translation: {
            days: '{count, plural, one {# день} few {# дня} many {# дней} other {# дня}}',
          },
        },
      },
    });
    expect(
      [1, 2, 5, 21].map((count) => (instance.t as unknown as Untyped)('days', { count })),
    ).toEqual(['1 день', '2 дня', '5 дней', '21 день']);
  });
});

describe('formatting in the new locales', () => {
  beforeAll(async () => {
    await initI18n('en');
  });
  afterEach(async () => {
    vi.restoreAllMocks();
    await setLanguage('en');
  });
  const as = async (lng: string, ...device: string[]) => {
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(device);
    await i18n.changeLanguage(lng);
  };

  it('uses the language tag, or a device locale of the same language', () => {
    expect(getFormatLocale('de', ['en-GB'])).toBe('de-DE');
    expect(getFormatLocale('de', ['de-AT'])).toBe('de-AT');
    expect(getFormatLocale('zh-Hans', ['zh-CN'])).toBe('zh-CN');
    expect(getFormatLocale('zh-Hans', ['zh-TW'])).toBe('zh-Hans-CN');
    expect(getFormatLocale('ja', [])).toBe('ja-JP');
    expect(getFormatLocale('en-XA', [])).toBe('en-GB');
  });

  it('de: "5,2" days, dotted thousands, "24. Nov. 2026"', async () => {
    await as('de');
    expect(formatDays(5.2)).toBe('5,2');
    expect(formatNumber(32480)).toBe('32.480');
    expect(formatNumber(5320)).toBe('5.320');
    expect(formatVolume(52500)).toBe('52,5 L');
    expect(formatDate('2026-11-24')).toBe('24. Nov. 2026');
    expect(formatMonth('2029-09')).toBe('Sept. 2029');
    expect(formatPercent(0.85)).toBe(`85${NBSP}%`);
  });

  it('fr: narrow no-break space thousands, no-break space before %', async () => {
    await as('fr');
    expect(formatNumber(32480)).toBe(`32${NNBSP}480`);
    expect(formatDays(5.2)).toBe('5,2');
    expect(formatPercent(0.85)).toBe(`85${NBSP}%`);
    expect(formatDate('2026-11-24')).toBe('24 nov. 2026');
  });

  it('es, it and pl group four-digit numbers too', async () => {
    await as('es');
    expect(formatNumber(5320)).toBe('5.320');
    expect(formatDate('2026-11-24')).toBe('24 nov 2026');
    await as('it');
    expect(formatNumber(5320)).toBe('5.320');
    await as('pl');
    expect(formatNumber(5320)).toBe(`5${NBSP}320`);
    expect(formatDate('2026-11-24')).toBe('24 lis 2026');
  });

  it('ru dates and numbers', async () => {
    await as('ru');
    expect(formatDate('2026-11-24')).toBe('24 нояб. 2026 г.');
    // A month and a year drop CLDR's "г.": it wrapped in the item tile ("март 2027 г.").
    expect(formatMonth('2027-03')).toBe('март 2027');
    expect(formatMonth('2027-09')).toBe('сент. 2027');
    expect(formatNumber(32480)).toBe(`32${NBSP}480`);
  });

  it('ja and zh-Hans dates', async () => {
    await as('ja');
    expect(formatDate('2026-11-24')).toBe('2026年11月24日');
    expect(formatMonth('2027-11')).toBe('2027年11月');
    expect(formatDays(5.2)).toBe('5.2');
    await as('zh-Hans');
    expect(formatDate('2026-11-24')).toBe('2026年11月24日');
    expect(formatPercent(0.85)).toBe('85%');
  });

  it('en and pt-PT keep their outputs', async () => {
    await as('en', 'en-GB');
    expect(formatDate('2029-09-01')).toBe('1 Sep 2029');
    expect(formatPercent(0.85)).toBe('85%');
    await as('pt-PT');
    expect(formatDate('2026-11-24')).toBe('24 nov. 2026');
  });
});

describe('en-XA pseudo-locale', () => {
  afterEach(() => setPseudoLocale(false));

  it('accents, brackets and lengthens by about 40%', () => {
    const out = pseudoLocalize('Cancel');
    expect(out.startsWith('[Çáñçéļ ')).toBe(true);
    expect(out.endsWith(']')).toBe(true);
    const long = 'Water for the household, in litres per day';
    const letters = long.replace(/\s/g, '').length;
    const padded = [...pseudoLocalize(long).replace(/[[\]\s]/g, '')].length;
    expect(padded / letters).toBeGreaterThanOrEqual(1.4);
    expect(padded / letters).toBeLessThan(1.5);
    expect(pseudoLocalize('12 of 14')).toContain('12');
  });

  it('applies to every translated message when on', async () => {
    await initI18n('en');
    setPseudoLocale(true);
    expect(i18n.t('common:actions.cancel')).toMatch(/^\[Çáñçéļ .+\]$/);
    setPseudoLocale(false);
    expect(i18n.t('common:actions.cancel')).toBe('Cancel');
  });
});
