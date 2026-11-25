// SPDX-License-Identifier: GPL-3.0-only
// The Kit review in a real browser on the test-flag build (docs/architecture.md 19 T13), with the
// canvas sample household loaded by `?seed=sample`: start a review (8 checks), tick 3, leave and come
// back (state kept), open a check's list, mark it done. No request leaves localhost.
import { expect, test, type BrowserContext } from '@playwright/test';
import { FLAGS, FLAGS_HOST } from './ports';

// The design prints dates as "24 May 2027" (en-GB); the device locale decides the order.
test.use({ locale: 'en-GB' });

function recordHosts(context: BrowserContext) {
  const hosts = new Set<string>();
  context.on('request', (request) => {
    const url = new URL(request.url());
    if (['http:', 'https:', 'ws:', 'wss:'].includes(url.protocol)) hosts.add(url.host);
  });
  return hosts;
}

for (const mode of ['ios', 'md'] as const) {
  test(`kit review (${mode}): start, tick 3, leave and return, mark done`, async ({ page, context }) => {
    const hosts = recordHosts(context);
    const problems: string[] = [];
    page.on('pageerror', (error) => problems.push(error.message));

    // The sample household is dated 24 Nov 2026: the page's clock is fixed there (timers still run).
    await page.clock.setFixedTime(new Date('2026-11-24T10:00:00'));
    // First load seeds the database (24 Nov 2026 household); the review is opened by its route, as
    // the notification deep link does.
    await page.goto(`${FLAGS}/?seed=sample&fake=off&mode=${mode}`);
    await expect(page.getByTestId('page-dashboard')).toBeVisible();
    await page.goto(`${FLAGS}/kit-review?fake=off&mode=${mode}`);
    await expect(page.getByTestId('page-kit-review')).toBeVisible();

    await expect(page.getByTestId('kit-check')).toHaveCount(8);
    await expect(page.getByTestId('kit-review-progress')).toHaveText('0 of 8 checks done');
    await expect(page.getByTestId('kit-review-saved')).toHaveText('Saved as you go');
    await expect(page.getByTestId('kit-review-next')).toHaveText('Next review after this one: 24 May 2027');

    const tick = (name: string) => page.getByRole('button', { name: `${name} not checked yet` }).click();
    await tick('Pantry');
    await tick('Garage');
    await tick('Use or replace what is due');
    await expect(page.getByTestId('kit-review-progress')).toHaveText('3 of 8 checks done');
    await page.getByTestId('kit-review-note').fill('Buy 12 bottles');
    await page.getByTestId('kit-review-note').blur();

    // A check opens its filtered list; back returns to the same review.
    await page.locator('[data-check="loc:loc_garage"] [data-testid="kit-check-open"]').click();
    await expect(page.getByTestId('page-inventory')).toBeVisible();
    await expect(page.getByTestId('filter-count')).toHaveText('1');
    await page.goBack();
    await expect(page.getByTestId('page-kit-review')).toBeVisible();
    await expect(page.getByTestId('kit-review-progress')).toHaveText('3 of 8 checks done');

    // Leaving the app screen entirely and coming back finds the same review.
    await page.goto(`${FLAGS}/tabs/dashboard?fake=off&mode=${mode}`);
    await expect(page.getByTestId('page-dashboard')).toBeVisible();
    await page.goto(`${FLAGS}/kit-review?fake=off&mode=${mode}`);
    await expect(page.getByTestId('kit-review-progress')).toHaveText('3 of 8 checks done');
    await expect(page.getByTestId('kit-review-note')).toHaveValue('Buy 12 bottles');

    await page.getByTestId('kit-review-done').click();
    await expect(page.getByTestId('kit-review-complete')).toBeVisible();
    await expect(page.getByTestId('kit-review-next-date')).toHaveText('Next review: 24 May 2027');

    expect([...hosts].filter((h) => h !== FLAGS_HOST)).toEqual([]);
    expect(problems).toEqual([]);
  });
}
