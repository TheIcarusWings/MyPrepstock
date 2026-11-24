// SPDX-License-Identifier: GPL-3.0-only
// A controllable clock for tests (docs/architecture.md 17). `domain/` receives time as arguments;
// everything else reads it from a Clock, which tests replace with this.
import type { IsoInstant, LocalDate } from '../domain/types';

export interface FakeClock {
  now(): IsoInstant;
  /** The device-local calendar date (here: the UTC date of the fake instant). */
  today(): LocalDate;
  set(iso: IsoInstant): void;
  advance(ms: number): void;
}

export function createFakeClock(startIso: IsoInstant = '2026-11-24T09:00:00.000Z'): FakeClock {
  let ms = Date.parse(startIso);
  return {
    now: () => new Date(ms).toISOString(),
    today: () => new Date(ms).toISOString().slice(0, 10),
    set(iso) {
      ms = Date.parse(iso);
    },
    advance(delta) {
      ms += delta;
    },
  };
}
