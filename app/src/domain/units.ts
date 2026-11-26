// SPDX-License-Identifier: GPL-3.0-only
// MyPrepstock — metric canonical values and display conversion (architecture.md §5.1).
// Display values never feed back into calculations. "Imperial" means US customary (Q6).
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.

import type { UnitSystem } from './types';

export const ML_PER_FL_OZ = 29.5735;
export const ML_PER_US_GAL = 3785.41;
export const G_PER_OZ = 28.3495;
export const G_PER_LB = 453.592;

export interface Quantity {
  value: number;
  /** Unit symbol: these are international symbols, not translated words. */
  unit: 'ml' | 'L' | 'fl oz' | 'gal' | 'g' | 'kg' | 'oz' | 'lb';
}

/** Rounds half up to the given number of decimals (inputs are non-negative). */
export function roundHalfUp(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.floor(value * factor + 0.5 + 1e-9) / factor;
}

export function volumeParts(ml: number, system: UnitSystem): Quantity {
  if (system === 'metric') {
    if (ml < 1000) return { value: Math.round(ml), unit: 'ml' };
    return { value: roundHalfUp(ml / 1000, 1), unit: 'L' };
  }
  if (ml < 1000) return { value: roundHalfUp(ml / ML_PER_FL_OZ, 1), unit: 'fl oz' };
  return { value: roundHalfUp(ml / ML_PER_US_GAL, 1), unit: 'gal' };
}

export function massParts(g: number, system: UnitSystem): Quantity {
  if (system === 'metric') {
    if (g < 1000) return { value: Math.round(g), unit: 'g' };
    return { value: roundHalfUp(g / 1000, 1), unit: 'kg' };
  }
  if (g < 1000) return { value: roundHalfUp(g / G_PER_OZ, 1), unit: 'oz' };
  return { value: roundHalfUp(g / G_PER_LB, 1), unit: 'lb' };
}

function render(q: Quantity): string {
  return `${q.value} ${q.unit}`;
}

/** `500 ml`, `1.5 L`, `70 L`, `16.9 fl oz`, `13.9 gal`. Decimal point is '.'; localise in `i18n`. */
export function formatVolume(ml: number, system: UnitSystem): string {
  return render(volumeParts(ml, system));
}

/** `250 g`, `3 kg`, `8.8 oz`, `6.6 lb`. */
export function formatMass(g: number, system: UnitSystem): string {
  return render(massParts(g, system));
}

/** `32,480 kcal`. Energy is the same in both systems. */
export function formatKcal(kcal: number): string {
  return `${formatInteger(kcal)} kcal`;
}

/** Integer with `,` thousands separators (en style). */
export function formatInteger(n: number): string {
  return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

/** Whole days for a headline: rounded down. */
export function wholeDays(days: number): number {
  return Math.floor(days);
}

/**
 * The metric symbols and words users type in the shipped languages, mapped to the canonical Latin
 * symbol (lower case). Latin `ml`, `l`, `g`, `kg` and `kcal` are valid in every language.
 */
const UNIT_ALIASES: Readonly<Record<string, string>> = {
  // ru
  мл: 'ml',
  л: 'l',
  г: 'g',
  кг: 'kg',
  ккал: 'kcal',
  // ja
  ミリリットル: 'ml',
  リットル: 'l',
  グラム: 'g',
  キロ: 'kg',
  キログラム: 'kg',
  キロカロリー: 'kcal',
  // zh-Hans
  毫升: 'ml',
  升: 'l',
  克: 'g',
  千克: 'kg',
  公斤: 'kg',
  千卡: 'kcal',
  大卡: 'kcal',
};

/**
 * A typed unit token as its canonical lower-case Latin symbol: "Л" → "l", "グラム" → "g",
 * "公斤" → "kg". NFKC folds full-width letters and the compatibility signs (ｍｌ, ㍑, ㎏, ℓ).
 * Unknown tokens come back folded and lower-cased.
 */
export function canonicalUnit(token: string): string {
  const folded = token.normalize('NFKC').trim().toLowerCase().replace(/\s+/g, ' ');
  return UNIT_ALIASES[folded] ?? folded;
}

const INPUT_RE = /^(\d+(?:[.,]\d+)?)\s*(\p{L}*)$/u;

function parseWithUnits(text: string, base: string, big: string): number | null {
  const match = INPUT_RE.exec(text.normalize('NFKC').trim());
  if (!match) return null;
  const value = Number((match[1] as string).replace(',', '.'));
  const unit = canonicalUnit(match[2] as string);
  if (unit === '' || unit === base) return Math.round(value);
  if (unit === big) return Math.round(value * 1000);
  return null;
}

/** Parses metric volume input ("1.5 L", "2,5 л", "2リットル", "500毫升"; bare numbers are ml) to ml, else `null`. */
export function parseVolumeInput(text: string): number | null {
  return parseWithUnits(text, 'ml', 'l');
}

/** Parses metric mass input ("3 kg", "500 г", "250グラム", "500克"; bare numbers are g) to g, else `null`. */
export function parseMassInput(text: string): number | null {
  return parseWithUnits(text, 'g', 'kg');
}

/**
 * Parses a typed number with either decimal mark ("5,9", "5.9", "389"), with or without a trailing
 * "kcal" (any shipped language's symbol). Spaces between digit groups ("1 500") are ignored.
 * Anything else, a thousands dot ("1.500,5") included, is `null`.
 */
export function parseDecimalInput(text: string, unit: 'kcal' | null = null): number | null {
  const match = /^(\d+(?:[.,]\d+)?)\s*(\p{L}*)$/u.exec(
    text.normalize('NFKC').trim().replace(/(\d)[\s\u00a0\u202f]+(?=\d)/g, '$1'),
  );
  if (!match) return null;
  const symbol = canonicalUnit(match[2] as string);
  if (symbol !== '' && symbol !== unit) return null;
  return Number((match[1] as string).replace(',', '.'));
}
