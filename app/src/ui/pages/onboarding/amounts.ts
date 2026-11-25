// SPDX-License-Identifier: GPL-3.0-only
// Display and input of the daily amounts on the onboarding screens (docs/architecture.md 5.1, 4.2).
// Stored values are canonical millilitres and grams; the unit system only changes what is shown and
// typed. Per-person and per-pet water is shown in L / ml (metric) or fl oz (imperial): a daily
// amount in US gallons ("0.8 gal") would hide the 0.5 L steps. Targets use the §5.1 table.
import {
  G_PER_LB,
  G_PER_OZ,
  ML_PER_FL_OZ,
  ML_PER_US_GAL,
  canonicalUnit,
  massParts,
  roundHalfUp,
  volumeParts,
  type Quantity,
} from '../../../domain/units';
import type { UnitSystem } from '../../../domain/types';
import { formatKcal, formatMeasure } from '../../../i18n/format';

function render(q: Quantity): string {
  return formatMeasure(q.value, q.unit, { maximumFractionDigits: 1 });
}

/** A volume by the §5.1 table: `500 ml`, `70 L`, `18.5 gal`. */
export function volumeText(ml: number, system: UnitSystem): string {
  return render(volumeParts(ml, system));
}

/** A daily water amount: metric as `volumeText`; imperial always in fl oz. */
export function dailyWaterParts(ml: number, system: UnitSystem): Quantity {
  if (system === 'imperial') return { value: roundHalfUp(ml / ML_PER_FL_OZ, 1), unit: 'fl oz' };
  return volumeParts(ml, 'metric');
}

export function dailyWaterText(ml: number, system: UnitSystem): string {
  return render(dailyWaterParts(ml, system));
}

export function massText(g: number, system: UnitSystem): string {
  return render(massParts(g, system));
}

export function kcalText(kcal: number): string {
  return formatKcal(kcal);
}

/** A number and an optional unit in any shipped script ("1,5 л", "2リットル", "16 fl oz"). */
const INPUT_RE = /^(\d+(?:[.,]\d+)?)\s*(\p{L}+(?:\s+\p{L}+)?)?$/u;

function parse(
  text: string,
  fallbackUnit: string,
  factors: Record<string, number>,
): number | null {
  const match = INPUT_RE.exec(text.normalize('NFKC').trim());
  if (!match) return null;
  const value = Number((match[1] as string).replace(',', '.'));
  const unit = canonicalUnit(match[2] ?? fallbackUnit);
  const factor = factors[unit];
  if (factor === undefined || !Number.isFinite(value)) return null;
  return Math.round(value * factor);
}

const VOLUME_FACTORS: Record<UnitSystem, Record<string, number>> = {
  metric: { ml: 1, l: 1000 },
  imperial: { 'fl oz': ML_PER_FL_OZ, floz: ML_PER_FL_OZ, oz: ML_PER_FL_OZ, gal: ML_PER_US_GAL },
};

const MASS_FACTORS: Record<UnitSystem, Record<string, number>> = {
  metric: { g: 1, kg: 1000 },
  imperial: { oz: G_PER_OZ, lb: G_PER_LB },
};

/** Typed water to ml; a bare number is read in the unit being displayed (§5.1 rule 2). */
export function parseDailyWater(text: string, shown: Quantity['unit'], system: UnitSystem) {
  return parse(text, shown, VOLUME_FACTORS[system]);
}

export function parseMass(text: string, shown: Quantity['unit'], system: UnitSystem) {
  return parse(text, shown, MASS_FACTORS[system]);
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
