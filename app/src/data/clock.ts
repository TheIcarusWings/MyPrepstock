// SPDX-License-Identifier: GPL-3.0-only
// The data layer's clock (docs/architecture.md 5.2, 7.2). `domain/` receives time as arguments;
// data/ and services/ read it from a Clock so tests can inject a fake one (src/test/fakeClock.ts).
import { formatLocalDate } from '../domain/dates';
import type { IsoInstant, LocalDate } from '../domain/types';

export interface Clock {
  /** The current instant, UTC, ISO 8601 with milliseconds. */
  now(): IsoInstant;
  /** The device's current local calendar date. */
  today(): LocalDate;
}

export const systemClock: Clock = {
  now: () => new Date().toISOString(),
  today: () => {
    const d = new Date();
    return formatLocalDate(d.getFullYear(), d.getMonth() + 1, d.getDate());
  },
};
