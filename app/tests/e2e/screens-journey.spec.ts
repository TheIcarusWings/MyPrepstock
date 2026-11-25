// SPDX-License-Identifier: GPL-3.0-only
// The links between the screens of T11, T12, T13 and T16 in a real browser on the test-flag build:
// onboarding with the Portugal preset, then the canvas sample household (`?seed=sample`);
// Expiring "Replaced" on the Leite row opens the add flow for that product; Settings > Reminders >
// "Next review" opens the Kit review; Appearance Dark applies at once. No request leaves localhost.
import { expect, test, type BrowserContext } from '@playwright/test';
import { freezeClock } from './clock';
import { FLAGS, FLAGS_HOST } from './ports';

function recordHosts(context: BrowserContext) {
  const hosts = new Set<string>();
  context.on('request', (request) => {
    const url = new URL(request.url());
    if (['http:', 'https:', 'ws:', 'wss:'].includes(url.protocol)) hosts.add(url.host);
  });
  return hosts;
}

test('journey: onboarding (Portugal), Expiring Replaced to the add flow, Reminders to Kit review, Dark', async ({
  page,
  context,
}) => {
  const hosts = recordHosts(context);
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));

  // Onboarding on an empty database, choosing Portugal.
  await freezeClock(page);
  await page.goto(`${FLAGS}/?fake=off&mode=ios`);
  await expect(page.getByTestId('page-welcome')).toBeVisible();
  await page.getByTestId('get-started').click();
  await expect(page.getByTestId('page-household')).toBeVisible();
  await page.getByTestId('continue').click();
  await expect(page.getByTestId('page-preferences')).toBeVisible();
  await page.getByTestId('row-country').click();
  await page.getByRole('radio', { name: 'Portugal' }).click();
  await expect(page.getByTestId('country-value')).toHaveText('Portugal');
  await page.getByTestId('finish').click();
  await expect(page.getByTestId('page-dashboard')).toBeVisible();

  // The dev seed: the sample household (Portugal preset, onboarding completed).
  await page.goto(`${FLAGS}/?seed=sample&fake=off&mode=ios`);
  await expect(page.getByTestId('page-dashboard')).toBeVisible();

  // 1. Expiring > press and hold the Leite row > Replaced: the add flow opens for that product.
  await page.getByTestId('tab-expiring').click();
  await expect(page.getByTestId('page-expiring')).toBeVisible();
  const leite = page.locator('[data-batch-id="b_leite_a"]');
  const box = await leite.boundingBox();
  if (!box) throw new Error('row has no box');
  await page.mouse.move(box.x + 40, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(800);
  await page.mouse.up();
  await expect(page.getByTestId('expiring-menu')).toBeVisible();
  await page.getByTestId('menu-replaced').click();

  await expect(page.getByTestId('page-add')).toBeVisible();
  await expect(page).toHaveURL(/\/add\?productId=p_leite$/);
  await expect(page.getByTestId('add-sheet')).toContainText('Leite UHT meio-gordo 1 L');
  await expect(page.getByTestId('found-next')).toHaveText('Yes, add more');

  // 2. Settings > Reminders > Next review: the Kit review.
  await page.goBack();
  await expect(page.getByTestId('page-expiring')).toBeVisible();
  await page.getByTestId('tab-settings').click();
  await expect(page.getByTestId('page-settings')).toBeVisible();
  await page.getByTestId('row-reminders').click();
  await expect(page.getByTestId('page-reminders')).toBeVisible();
  await page.getByTestId('row-kit-next').click();
  await expect(page.getByTestId('page-kit-review')).toBeVisible();
  await expect(page).toHaveURL(/\/kit-review$/);
  await expect(page.getByTestId('kit-check')).toHaveCount(8);

  // 3. Back to Settings > Appearance Dark applies at once.
  await page.goBack();
  await expect(page.getByTestId('page-reminders')).toBeVisible();
  await page.goBack();
  await expect(page.getByTestId('page-settings')).toBeVisible();
  await page.getByTestId('appearance').getByRole('button', { name: 'Dark' }).click();
  await expect(page.locator('html')).toHaveClass(/theme-dark/);

  expect([...hosts].filter((h) => h !== FLAGS_HOST)).toEqual([]);
  expect(problems).toEqual([]);
});
