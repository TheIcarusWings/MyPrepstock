// SPDX-License-Identifier: GPL-3.0-only
import { describe, expect, it } from 'vitest';
import {
  canonicalUnit,
  formatInteger,
  formatKcal,
  formatMass,
  formatVolume,
  massParts,
  parseDecimalInput,
  parseMassInput,
  parseVolumeInput,
  roundHalfUp,
  volumeParts,
  wholeDays,
} from '../../../src/domain/units';

describe('§5.1 units: display table', () => {
  it.each([
    [500, 'metric', '500 ml'],
    [1500, 'metric', '1.5 L'],
    [70000, 'metric', '70 L'],
    [52500, 'metric', '52.5 L'],
    [1000, 'metric', '1 L'],
    [500, 'imperial', '16.9 fl oz'],
    [52500, 'imperial', '13.9 gal'],
  ] as const)('formatVolume(%i, %s) = %s', (ml, system, expected) => {
    expect(formatVolume(ml, system)).toBe(expected);
  });
  it.each([
    [250, 'metric', '250 g'],
    [3000, 'metric', '3 kg'],
    [250, 'imperial', '8.8 oz'],
    [3000, 'imperial', '6.6 lb'],
  ] as const)('formatMass(%i, %s) = %s', (g, system, expected) => {
    expect(formatMass(g, system)).toBe(expected);
  });
  it('formatKcal 32480 = "32,480 kcal"', () => {
    expect(formatKcal(32480)).toBe('32,480 kcal');
    expect(formatKcal(900)).toBe('900 kcal');
    expect(formatInteger(1234567)).toBe('1,234,567');
  });
  it('parts expose value and unit', () => {
    expect(volumeParts(1500, 'metric')).toEqual({ value: 1.5, unit: 'L' });
    expect(massParts(250, 'metric')).toEqual({ value: 250, unit: 'g' });
  });
  it('rounds half up and floors headline days', () => {
    expect(roundHalfUp(2.25, 1)).toBe(2.3);
    expect(roundHalfUp(0.05, 1)).toBe(0.1);
    expect(wholeDays(5.2)).toBe(5);
    expect(wholeDays(6.0)).toBe(6);
  });
  it('parses metric input', () => {
    expect(parseVolumeInput('1.5 L')).toBe(1500);
    expect(parseVolumeInput('1,5l')).toBe(1500);
    expect(parseVolumeInput('500 ml')).toBe(500);
    expect(parseVolumeInput('500')).toBe(500);
    expect(parseVolumeInput('2 gal')).toBeNull();
    expect(parseVolumeInput('abc')).toBeNull();
    expect(parseMassInput('3 kg')).toBe(3000);
    expect(parseMassInput('250g')).toBe(250);
    expect(parseMassInput('250')).toBe(250);
    expect(parseMassInput('3 lb')).toBeNull();
  });
});

describe('§5.1 units: localised input', () => {
  it('reads the decimal comma and the Cyrillic symbols, in any case (ru)', () => {
    expect(parseVolumeInput('2,5 л')).toBe(2500);
    expect(parseVolumeInput('2 Л')).toBe(2000);
    expect(parseVolumeInput('500 мл')).toBe(500);
    expect(parseMassInput('500 г')).toBe(500);
    expect(parseMassInput('1,5 КГ')).toBe(1500);
  });

  it('keeps the Latin symbols (en, pt-PT, de, fr, pl)', () => {
    expect(parseVolumeInput('1.5 L')).toBe(1500);
    expect(parseVolumeInput('1,5 l')).toBe(1500);
    expect(parseVolumeInput('500 mL')).toBe(500);
    expect(parseMassInput('2 KG')).toBe(2000);
  });

  it('reads Japanese words, full-width forms and compatibility signs', () => {
    expect(parseVolumeInput('2リットル')).toBe(2000);
    expect(parseVolumeInput('500ミリリットル')).toBe(500);
    expect(parseVolumeInput('２Ｌ')).toBe(2000);
    expect(parseVolumeInput('1.5㍑')).toBe(1500);
    expect(parseMassInput('250グラム')).toBe(250);
    expect(parseMassInput('2キロ')).toBe(2000);
    expect(parseMassInput('2キログラム')).toBe(2000);
    expect(parseMassInput('3㎏')).toBe(3000);
  });

  it('reads Chinese words', () => {
    expect(parseVolumeInput('2升')).toBe(2000);
    expect(parseVolumeInput('500毫升')).toBe(500);
    expect(parseMassInput('500克')).toBe(500);
    expect(parseMassInput('2千克')).toBe(2000);
    expect(parseMassInput('2 公斤')).toBe(2000);
  });

  it('rejects a unit of the other quantity and folds tokens to the Latin symbol', () => {
    expect(parseVolumeInput('2 кг')).toBeNull();
    expect(parseMassInput('2リットル')).toBeNull();
    expect(canonicalUnit('ККАЛ')).toBe('kcal');
    expect(canonicalUnit('ｍｌ')).toBe('ml');
  });
});

describe('parseDecimalInput: either decimal mark (an iPhone keypad in pt-PT types ",")', () => {
  it.each([
    ['389', 389],
    ['389,5', 389.5],
    ['389.5', 389.5],
    [' 5,9 ', 5.9],
    ['1 500', 1500],
    ['1 500,5', 1500.5],
    ['389 kcal', 389],
    ['389ккал', 389],
  ])('%j → %d', (text, value) => {
    expect(parseDecimalInput(text, 'kcal')).toBe(value);
  });
  it.each(['', 'lots', '1.500,5', '5,,9', '-3', '389 g', '1e3'])('%j → null', (text) => {
    expect(parseDecimalInput(text, 'kcal')).toBeNull();
  });
  it('a unit is refused unless asked for', () => {
    expect(parseDecimalInput('389 kcal')).toBeNull();
    expect(parseDecimalInput('5,9')).toBe(5.9);
  });
});
