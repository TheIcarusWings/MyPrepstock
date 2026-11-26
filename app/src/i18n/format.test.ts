// SPDX-License-Identifier: GPL-3.0-only
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import i18n, { detectLanguage, initI18n, setLanguage } from './index';
import {
  formatDate,
  formatDays,
  formatMonth,
  formatNumber,
  formatQuantity,
  formatTime,
  formatVolume,
  getFormatLocale,
} from './format';

const NBSP = ' ';

function useDevice(...languages: string[]) {
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue(languages);
}

beforeAll(async () => {
  await initI18n('en');
});

afterEach(async () => {
  vi.restoreAllMocks();
  await setLanguage('en');
});

describe('formatting locale', () => {
  it('follows the device locale when its language matches the app language', () => {
    expect(getFormatLocale('en', ['en-US'])).toBe('en-US');
    expect(getFormatLocale('en', ['pt-PT', 'en-US'])).toBe('en-US');
  });
  it('falls back to en-GB and pt-PT', () => {
    expect(getFormatLocale('en', ['de-DE'])).toBe('en-GB');
    expect(getFormatLocale('pt-PT', ['en-US'])).toBe('pt-PT');
    expect(getFormatLocale('pt-PT', ['pt-BR'])).toBe('pt-PT');
  });
  it('detects the app language from the device: pt* is pt-PT, an offered one is itself, else en', () => {
    expect(detectLanguage(['pt-BR'])).toBe('pt-PT');
    expect(detectLanguage(['pt'])).toBe('pt-PT');
    expect(detectLanguage(['fr-FR'])).toBe('fr');
    expect(detectLanguage(['nl-NL'])).toBe('en');
    expect(detectLanguage([])).toBe('en');
  });
});

describe('formatNumber', () => {
  it('formatNumber(5320) is "5,320" in en and "5 320" in pt-PT (no-break space)', async () => {
    useDevice('en-GB');
    expect(formatNumber(5320)).toBe('5,320');
    await setLanguage('pt-PT');
    const pt = formatNumber(5320);
    expect(pt).toBe(`5${NBSP}320`);
    expect(pt).not.toBe('5320');
    expect(pt).not.toContain(',');
  });

  it('groups four-digit numbers in both languages and large ones too', async () => {
    useDevice('en-GB');
    expect(formatNumber(32480)).toBe('32,480');
    await setLanguage('pt-PT');
    expect(formatNumber(32480)).toBe(`32${NBSP}480`);
  });
});

describe('formatDays and formatVolume', () => {
  it('always shows one decimal for days', async () => {
    useDevice('en-GB');
    expect(formatDays(5.2)).toBe('5.2');
    expect(formatDays(6)).toBe('6.0');
    await setLanguage('pt-PT');
    expect(formatDays(5.2)).toBe('5,2');
  });

  it('formats volumes, dropping a trailing zero', async () => {
    useDevice('en-GB');
    expect(formatVolume(500)).toBe('500 ml');
    expect(formatVolume(1500)).toBe('1.5 L');
    expect(formatVolume(70000)).toBe('70 L');
    expect(formatVolume(52500)).toBe('52.5 L');
    await setLanguage('pt-PT');
    expect(formatVolume(52500)).toBe('52,5 L');
  });
});

describe('dates', () => {
  it('formats a LocalDate without shifting the day', async () => {
    useDevice('en-GB');
    expect(formatDate('2026-11-24')).toBe('24 Nov 2026');
    expect(formatMonth('2027-11')).toBe('Nov 2027');
    await setLanguage('pt-PT');
    expect(formatDate('2026-11-24')).toBe('24 nov. 2026');
    expect(formatMonth('2027-11')).toBe('nov. 2027');
  });

  it('English short months are three letters ("Sep", not "Sept"); pt-PT keeps "set."', async () => {
    useDevice('en-GB');
    expect(formatMonth('2029-09')).toBe('Sep 2029');
    expect(formatMonth('2027-03')).toBe('Mar 2027');
    expect(formatMonth('2027-06')).toBe('Jun 2027');
    expect(formatDate('2026-09-24')).toBe('24 Sep 2026');
    const months = Array.from({ length: 12 }, (_, i) => formatMonth(`2027-${String(i + 1).padStart(2, '0')}`));
    expect(months.map((m) => m.split(' ')[0])).toEqual([
      'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
    ]);
    useDevice('en-US');
    expect(formatDate('2026-09-24')).toBe('Sep 24, 2026');
    await setLanguage('pt-PT');
    expect(formatMonth('2029-09')).toBe('set. 2029');
    expect(formatMonth('2026-11')).toBe('nov. 2026');
  });

  it('an American device reading English gets "Nov 24, 2026"', () => {
    useDevice('en-US');
    expect(formatDate('2026-11-24')).toBe('Nov 24, 2026');
  });

  it('formats a time of day', () => {
    useDevice('en-GB');
    expect(formatTime('09:00')).toBe('09:00');
  });
});

describe('formatQuantity', () => {
  it('uses ICU plurals from the units namespace', async () => {
    useDevice('en-GB');
    expect(formatQuantity(1, 'bottle')).toBe('1 bottle');
    expect(formatQuantity(12, 'bottle')).toBe('12 bottles');
    await setLanguage('pt-PT');
    expect(formatQuantity(1, 'bottle')).toBe('1 garrafa');
    expect(formatQuantity(12, 'bottle')).toBe('12 garrafas');
  });
  it('shows a custom unit label unchanged', () => {
    expect(formatQuantity(3, 'custom', 'sachet')).toBe('3 sachet');
  });
});

describe('language switching', () => {
  it('updates <html lang> and translates', async () => {
    await setLanguage('pt-PT');
    expect(document.documentElement.lang).toBe('pt-PT');
    expect(i18n.t('nav.scan')).toBe('Ler código');
    expect(i18n.t('water', { ns: 'categories' })).toBe('Água');
    await setLanguage('en');
    expect(document.documentElement.lang).toBe('en');
    expect(i18n.t('nav.scan')).toBe('Scan');
  });
});
