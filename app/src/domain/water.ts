// SPDX-License-Identifier: GPL-3.0-only
// MyPrepstock — self-filled water containers (architecture.md §8.8).
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.

import { addMonths } from './dates';
import type { LocalDate } from './types';

/** Refill-by date: computed, never stored, so changing the interval moves every due date. */
export function refillBy(filledOn: LocalDate, rotationMonths: number): LocalDate {
  return addMonths(filledOn, rotationMonths);
}

/** Counted volume of a self-filled batch: `quantity × volumeMl`. */
export function containerVolumeMl(quantity: number, volumeMl: number): number {
  return quantity * volumeMl;
}
