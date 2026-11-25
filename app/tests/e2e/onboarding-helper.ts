// SPDX-License-Identifier: GPL-3.0-only
// The tabs and the Scan page are closed until onboarding is completed (docs/architecture.md 11.5,
// 19 T7), so a spec that starts on an empty database first goes through the real setup screens.
import type { Page } from '@playwright/test';
import { freezeClock } from './clock';

/** Welcome, Household, Preferences, Finish: ends on the Dashboard tab with the defaults. */
export async function completeOnboarding(page: Page): Promise<void> {
  await freezeClock(page);
  await page.goto('/');
  await page.getByTestId('get-started').click();
  await page.getByTestId('continue').click();
  await page.getByTestId('finish').click();
  await page.getByTestId('page-dashboard').waitFor();
}
