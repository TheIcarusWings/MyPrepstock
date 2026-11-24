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

const INPUT_RE = /^(\d+(?:[.,]\d+)?)\s*([a-zA-Z]*)$/;

function parseWithUnits(text: string, base: string, big: string): number | null {
  const match = INPUT_RE.exec(text.trim());
  if (!match) return null;
  const value = Number((match[1] as string).replace(',', '.'));
  const unit = (match[2] as string).toLowerCase();
  if (unit === '' || unit === base) return Math.round(value);
  if (unit === big) return Math.round(value * 1000);
  return null;
}

/** Parses metric volume input (`ml` or `L`; bare numbers are ml) to canonical ml, else `null`. */
export function parseVolumeInput(text: string): number | null {
  return parseWithUnits(text, 'ml', 'l');
}

/** Parses metric mass input (`g` or `kg`; bare numbers are g) to canonical g, else `null`. */
export function parseMassInput(text: string): number | null {
  return parseWithUnits(text, 'g', 'kg');
}
