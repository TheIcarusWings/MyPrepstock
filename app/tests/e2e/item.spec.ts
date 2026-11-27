// SPDX-License-Identifier: GPL-3.0-only
// Item detail in a real browser on the test-flag build (docs/architecture.md 19 T10): open Atum em
// azeite from the sample household, Use 1 (10 to 9 cans, 2,300 to 2,070 kcal), then Undo, in iOS and
// Material mode, with no request to any host but localhost.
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

for (const mode of ['ios', 'md'] as const) {
  test(`item detail (${mode}): Use 1 then Undo on the sample household`, async ({ page, context }) => {
    const hosts = recordHosts(context);
    const problems: string[] = [];
    page.on('pageerror', (error) => problems.push(error.message));

    // First load seeds the database; the item page is then opened by its own URL.
    await freezeClock(page);
    await page.goto(`${FLAGS}/?seed=sample&fake=off&mode=${mode}`);
    await expect(page.getByTestId('page-dashboard')).toBeVisible();
    await page.goto(`${FLAGS}/tabs/inventory/p_atum?fake=off&mode=${mode}`);
    await expect(page.getByTestId('page-item')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Atum em azeite 120 g' })).toBeVisible();

    const quantity = page.getByTestId('tile-quantity');
    const counted = page.getByTestId('tile-counted');
    await expect(quantity).toContainText('10');
    await expect(counted).toContainText('2,300');
    await expect(page.getByTestId('use-helper')).toContainText('Taken from the oldest batch first: Pantry');

    await page.getByRole('button', { name: 'Use 1 can', exact: true }).click();
    const toast = page.getByTestId('undo-toast');
    await expect(toast).toContainText('Used 1 × Atum em azeite 120 g');
    await expect(quantity).toContainText('9');
    await expect(quantity).toContainText('cans, was 10');
    await expect(counted).toContainText('2,070');
    await expect(counted).toContainText('kcal, was 2,300');
    await expect(page.getByTestId('history-row').first()).toContainText('Used 1 can');

    await toast.getByRole('button', { name: 'Undo' }).click();
    await expect(quantity).toContainText('10');
    await expect(counted).toContainText('2,300');
    await expect(toast).toHaveCount(0);

    // The tab bar stays: the item sits inside the Inventory tab.
    await expect(page.getByRole('tab', { name: 'Inventory' })).toBeVisible();

    expect([...hosts].filter((h) => h !== FLAGS_HOST)).toEqual([]);
    expect(problems).toEqual([]);
  });
}

test('item detail: the Undo toast goes away after about 6 seconds', async ({ page }) => {
  await freezeClock(page);
  await page.goto(`${FLAGS}/?seed=sample&fake=off`);
  await expect(page.getByTestId('page-dashboard')).toBeVisible();
  await page.goto(`${FLAGS}/tabs/inventory/p_atum?fake=off`);
  await page.getByRole('button', { name: 'Use 1 can', exact: true }).click();
  const toast = page.getByTestId('undo-toast');
  await expect(toast).toBeVisible();
  const shown = Date.now();
  await expect(toast).toHaveCount(0, { timeout: 8000 });
  const lasted = Date.now() - shown;
  expect(lasted).toBeGreaterThanOrEqual(5500);
  expect(lasted).toBeLessThan(7500);
});
