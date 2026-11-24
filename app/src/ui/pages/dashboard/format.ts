// SPDX-License-Identifier: GPL-3.0-only
// Display formats the Dashboard needs on top of i18n/format.ts (which it wraps, so pt-PT gets
// "32 480" and "5,2").
import { formatNumber } from '../../../i18n/format';

/** Metric display of a mass stored in grams: "250 g", "3 kg", "1.75 kg". */
export function formatMass(grams: number): string {
  if (grams < 1000) return `${formatNumber(grams)} g`;
  return `${formatNumber(grams / 1000, { maximumFractionDigits: 2 })} kg`;
}

/** Whole or one-decimal days, as on the pet-food badge: "12" for 12.0, "12.4" for 12.4. */
export function formatDaysPlain(days: number): string {
  return formatNumber(days, { maximumFractionDigits: 1 });
}
