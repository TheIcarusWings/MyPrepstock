// SPDX-License-Identifier: GPL-3.0-only
// Locale formatting of lists, sentences, counters and unit symbols (docs/architecture.md 14.4,
// 5.1): en and pt-PT keep their outputs; ja and zh-Hans join with 、 and write counters without a
// space; Russian writes the metric symbols in Cyrillic.
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import i18n, { initI18n, setLanguage } from './index';
import { loadPack } from './packs';
import {
  countText,
  formatKcal,
  formatList,
  formatMass,
  formatQuantity,
  formatVolume,
  joinSentences,
  sentenceSpace,
  unitSymbol,
} from './format';
import type { Language } from '../domain/types';

const NBSP = ' ';

beforeAll(async () => {
  await initI18n('en');
});

afterEach(async () => {
  vi.restoreAllMocks();
  await setLanguage('en');
});

/** Switches the app language; a pack language gets its `units` file loaded as the app would. */
async function as(language: Language, ...device: string[]) {
  vi.restoreAllMocks();
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue(device);
  if (language === 'en' || language === 'pt-PT') {
    await setLanguage(language);
    return;
  }
  if (!i18n.hasResourceBundle(language, 'units')) {
    const units = await loadPack(language, 'units');
    if (units) i18n.addResourceBundle(language, 'units', units);
  }
  await i18n.changeLanguage(language);
}

describe('formatList', () => {
  const abc = ['A', 'B', 'C'];

  it('en and pt-PT keep ", " for an enumeration and "and"/"e" before the last item', async () => {
    // An en-US device still gets the en-GB list (no serial comma).
    await as('en', 'en-US');
    expect(formatList(['2 adults', '1 child'], 'enumeration')).toBe('2 adults, 1 child');
    expect(formatList(abc, 'enumeration')).toBe('A, B, C');
    expect(formatList(['Water', 'food'])).toBe('Water and food');
    expect(formatList(['Water', 'food', 'pet food'])).toBe('Water, food and pet food');
    expect(formatList(['Water'])).toBe('Water');
    expect(formatList([])).toBe('');
    await as('pt-PT');
    expect(formatList(['2 adultos', '1 criança'], 'enumeration')).toBe('2 adultos, 1 criança');
    expect(formatList(['Água', 'comida', 'ração'])).toBe('Água, comida e ração');
  });

  it('de, fr and ru use their conjunction; the enumeration stays comma-separated', async () => {
    await as('de');
    expect(formatList(abc, 'enumeration')).toBe('A, B, C');
    expect(formatList(['Wasser', 'Essen'])).toBe('Wasser und Essen');
    await as('fr');
    expect(formatList(abc, 'enumeration')).toBe('A, B, C');
    expect(formatList(['Eau', 'nourriture', 'croquettes'])).toBe('Eau, nourriture et croquettes');
    await as('ru');
    expect(formatList(abc, 'enumeration')).toBe('A, B, C');
    expect(formatList(['Вода', 'еда'])).toBe('Вода и еда');
  });

  it('ja and zh-Hans join with 、', async () => {
    await as('ja');
    expect(formatList(['大人2人', '子ども1人'], 'enumeration')).toBe('大人2人、子ども1人');
    expect(formatList(['水', '食料'])).toBe('水、食料');
    await as('zh-Hans');
    expect(formatList(['2位成人', '1个孩子'], 'enumeration')).toBe('2位成人、1个孩子');
    expect(formatList(['水', '食物'])).toBe('水和食物');
    expect(formatList(['水', '食物', '宠物粮'])).toBe('水、食物和宠物粮');
  });

  it('takes an explicit language (notifications, PDF)', async () => {
    await as('en');
    expect(formatList(['大人2人', '子ども1人'], 'enumeration', 'ja')).toBe('大人2人、子ども1人');
  });
});

describe('joinSentences', () => {
  it('one space in en, pt-PT, de, fr and ru', async () => {
    for (const language of ['en', 'pt-PT', 'de', 'fr', 'ru'] as const) {
      await as(language);
      expect(joinSentences(['One.', 'Two.'])).toBe('One. Two.');
      expect(joinSentences(['One.', ''])).toBe('One.');
      expect(sentenceSpace()).toBe(' ');
    }
  });

  it('no space in ja and zh-Hans, or after a CJK full stop', async () => {
    await as('ja');
    expect(joinSentences(['水が最初になくなります。', '食料は3日分あります。'])).toBe(
      '水が最初になくなります。食料は3日分あります。',
    );
    expect(joinSentences(['水 12／20L', '（3日分）'])).toBe('水 12／20L（3日分）');
    expect(sentenceSpace()).toBe('');
    await as('zh-Hans');
    expect(joinSentences(['水最先用完。', '食物还够用3天。'])).toBe('水最先用完。食物还够用3天。');
    await as('en');
    expect(joinSentences(['水最先用完。', '食物还够用3天。'])).toBe('水最先用完。食物还够用3天。');
    expect(joinSentences(['A.', 'B.'], 'ja')).toBe('A.B.');
  });
});

describe('counters', () => {
  it('en and pt-PT keep the space', async () => {
    await as('en');
    expect(formatQuantity(12, 'bottle')).toBe('12 bottles');
    expect(formatQuantity(3, 'custom', 'sachet')).toBe('3 sachet');
    await as('pt-PT');
    expect(formatQuantity(12, 'bottle')).toBe('12 garrafas');
  });

  it('de, fr and ru keep the space', async () => {
    await as('de');
    expect(formatQuantity(12, 'bottle')).toMatch(/^12 \S/u);
    await as('fr');
    expect(formatQuantity(12, 'bottle')).toMatch(/^12 \S/u);
    await as('ru');
    expect(formatQuantity(5, 'bottle')).toBe('5 бутылок');
  });

  it('ja and zh-Hans write the counter straight after the number', async () => {
    await as('ja');
    expect(formatQuantity(12, 'bottle')).toBe('12本');
    expect(formatQuantity(3, 'custom', '枚')).toBe('3枚');
    expect(formatQuantity(3, 'custom', 'pcs')).toBe('3 pcs');
    await as('zh-Hans');
    expect(formatQuantity(12, 'bottle')).toBe('12瓶');
    expect(countText(2, '袋')).toBe('2袋');
    expect(countText(2, '')).toBe('2');
  });
});

describe('unit symbols', () => {
  it('en, pt-PT, de, fr, ja and zh-Hans keep L, ml, g, kg, kcal', async () => {
    await as('en');
    expect(formatVolume(1500)).toBe('1.5 L');
    expect(formatVolume(500)).toBe('500 ml');
    expect(formatMass(250)).toBe('250 g');
    expect(formatMass(1750)).toBe('1.75 kg');
    expect(formatKcal(32480)).toBe('32,480 kcal');
    await as('pt-PT');
    expect(formatVolume(1500)).toBe('1,5 L');
    expect(formatKcal(32480)).toBe(`32${NBSP}480 kcal`);
    for (const language of ['de', 'fr', 'ja', 'zh-Hans'] as const) {
      await as(language);
      expect(unitSymbol('L')).toBe('L');
      expect(unitSymbol('kcal')).toBe('kcal');
    }
  });

  it('ru writes л, мл, г, кг, ккал (US customary stays as is)', async () => {
    await as('ru');
    expect(formatVolume(2500)).toBe('2,5 л');
    expect(formatVolume(500)).toBe('500 мл');
    expect(formatMass(500)).toBe('500 г');
    expect(formatMass(3000)).toBe('3 кг');
    expect(formatKcal(2000)).toBe(`2${NBSP}000 ккал`);
    expect(unitSymbol('fl oz')).toBe('fl oz');
    expect(unitSymbol('L', 'en')).toBe('L');
  });
});

describe('formatQuantity: the object form after a verb', () => {
  it('ru: the accusative differs for one feminine unit only', async () => {
    await as('ru');
    expect(formatQuantity(1, 'bottle')).toBe('1 бутылка');
    expect(formatQuantity(1, 'bottle', null, 'object')).toBe('1 бутылку');
    expect(formatQuantity(21, 'bottle', null, 'object')).toBe('21 бутылку');
    expect(formatQuantity(2, 'bottle', null, 'object')).toBe('2 бутылки');
    expect(formatQuantity(5, 'bottle', null, 'object')).toBe('5 бутылок');
    expect(formatQuantity(1, 'can', null, 'object')).toBe('1 консервную банку');
    expect(formatQuantity(1, 'tablet', null, 'object')).toBe('1 таблетку');
    // Masculine and soft-sign nouns keep the nominative form.
    expect(formatQuantity(1, 'carton', null, 'object')).toBe('1 пакет');
    expect(formatQuantity(1, 'container', null, 'object')).toBe('1 ёмкость');
  });

  it('pl: "Zużyj 1 butelkę", plural forms unchanged', async () => {
    await as('pl');
    expect(formatQuantity(1, 'bottle')).toBe('1 butelka');
    expect(formatQuantity(1, 'bottle', null, 'object')).toBe('1 butelkę');
    expect(formatQuantity(3, 'bottle', null, 'object')).toBe('3 butelki');
    expect(formatQuantity(5, 'can', null, 'object')).toBe('5 puszek');
    expect(formatQuantity(1, 'jar', null, 'object')).toBe('1 słoik');
  });

  it('languages without cases use the same words; a custom label is never changed', async () => {
    for (const language of ['en', 'pt-PT', 'de', 'ja'] as const) {
      await as(language, language === 'en' ? 'en-GB' : language);
      for (const count of [1, 2, 12]) {
        expect(formatQuantity(count, 'bottle', null, 'object')).toBe(formatQuantity(count, 'bottle'));
      }
    }
    await as('ru');
    expect(formatQuantity(1, 'custom', 'фонарик', 'object')).toBe('1 фонарик');
  });
});
