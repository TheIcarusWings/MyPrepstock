// SPDX-License-Identifier: GPL-3.0-only
// Display formats the Dashboard needs on top of i18n/format.ts (which it wraps, so pt-PT gets
// "32 480" and "5,2").
import { formatNumber } from '../../../i18n/format';

/** Metric display of a mass stored in grams: "250 g", "3 kg", "1.75 kg" ("3 кг" in ru). */
export { formatMass } from '../../../i18n/format';

/** Whole or one-decimal days, as on the pet-food badge: "12" for 12.0, "12.4" for 12.4. */
export function formatDaysPlain(days: number): string {
  return formatNumber(days, { maximumFractionDigits: 1 });
}
