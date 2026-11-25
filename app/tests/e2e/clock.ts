// SPDX-License-Identifier: GPL-3.0-only
// The sample household (src/devSeed.ts, tests/fixtures/sample-household.ts) is anchored to this day:
// its expiries, the dashboard counts and the kit-review dates all assume it. Every spec that seeds it
// or asserts a date or a count freezes the browser clock here before navigating, so the suite does
// not depend on the real date. setFixedTime keeps timers running (toasts, waits) but makes
// Date / new Date() / Intl see the frozen instant: IndexedDB timestamps and the app's useToday too.
import type { Page } from '@playwright/test';

export const FROZEN_NOW = new Date('2026-11-24T10:00:00');

/** Call before the first `page.goto` of a test. */
export async function freezeClock(page: Page): Promise<void> {
  await page.clock.setFixedTime(FROZEN_NOW);
}
