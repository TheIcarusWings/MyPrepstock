// SPDX-License-Identifier: GPL-3.0-only
// Display and input of the onboarding amounts (docs/architecture.md 5.1): metric and US customary.
import { beforeAll, describe, expect, it } from 'vitest';
import { initI18n } from '../../../i18n';
import {
  dailyWaterText,
  kcalText,
  massText,
  parseDailyWater,
  parseMass,
  volumeText,
} from './amounts';

beforeAll(async () => {
  await initI18n('en');
});

describe('display', () => {
  it('targets follow the §5.1 table', () => {
    expect(volumeText(70000, 'metric')).toBe('70 L');
    expect(volumeText(52500, 'metric')).toBe('52.5 L');
    expect(volumeText(70000, 'imperial')).toBe('18.5 gal');
    expect(kcalText(37800)).toBe('37,800 kcal');
  });

  it('daily water: L or ml, or fl oz in imperial (so 0.5 L steps stay visible)', () => {
    expect(dailyWaterText(3000, 'metric')).toBe('3 L');
    expect(dailyWaterText(3500, 'metric')).toBe('3.5 L');
    expect(dailyWaterText(250, 'metric')).toBe('250 ml');
    expect(dailyWaterText(3000, 'imperial')).toBe('101.4 fl oz');
    expect(dailyWaterText(3500, 'imperial')).toBe('118.3 fl oz');
  });

  it('mass in g, kg, oz and lb', () => {
    expect(massText(250, 'metric')).toBe('250 g');
    expect(massText(250, 'imperial')).toBe('8.8 oz');
    expect(massText(2000, 'metric')).toBe('2 kg');
  });
});

describe('input', () => {
  it('accepts ml and L, and reads a bare number in the unit shown', () => {
    expect(parseDailyWater('1.5 L', 'L', 'metric')).toBe(1500);
    expect(parseDailyWater('1,5l', 'L', 'metric')).toBe(1500);
    expect(parseDailyWater('250 ml', 'L', 'metric')).toBe(250);
    expect(parseDailyWater('2', 'L', 'metric')).toBe(2000);
    expect(parseDailyWater('300', 'ml', 'metric')).toBe(300);
  });

  it('accepts fl oz in imperial', () => {
    expect(parseDailyWater('34 fl oz', 'fl oz', 'imperial')).toBe(1005);
    expect(parseDailyWater('34', 'fl oz', 'imperial')).toBe(1005);
    expect(parseDailyWater('1 L', 'fl oz', 'imperial')).toBeNull();
  });

  it('mass accepts g and kg, or oz and lb', () => {
    expect(parseMass('300 g', 'g', 'metric')).toBe(300);
    expect(parseMass('1.5 kg', 'g', 'metric')).toBe(1500);
    expect(parseMass('9 oz', 'oz', 'imperial')).toBe(255);
    expect(parseMass('1 lb', 'oz', 'imperial')).toBe(454);
  });

  it('refuses what it cannot read', () => {
    expect(parseDailyWater('lots', 'L', 'metric')).toBeNull();
    expect(parseDailyWater('', 'L', 'metric')).toBeNull();
    expect(parseDailyWater('2 parsecs', 'L', 'metric')).toBeNull();
    expect(parseMass('-5 g', 'g', 'metric')).toBeNull();
  });
});
