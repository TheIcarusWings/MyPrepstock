// SPDX-License-Identifier: GPL-3.0-only
// The Inventory screen in a real browser (docs/architecture.md 19 T9), on the test-flag build
// (port 4174) with the canvas sample household (`?seed=sample`): header counts, group sums,
// accent-insensitive search, the Filter sheet, and no request to any host but localhost, also
// offline. Time is fixed to the sample's day, 24 Nov 2026.
import { expect, test, type BrowserContext, type Page } from '@playwright/test';

const FLAGS = 'http://localhost:4174';
const LOCAL_HOSTS = new Set(['localhost:4173', 'localhost:4174']);

function recordHosts(context: BrowserContext) {
  const hosts = new Set<string>();
  context.on('request', (request) => {
    const url = new URL(request.url());
    if (['http:', 'https:', 'ws:', 'wss:'].includes(url.protocol)) hosts.add(url.host);
  });
  return hosts;
}

function recordProblems(page: Page): string[] {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(message.text());
  });
  return problems;
}

test('search, filter and sort work on the sample household, with no third-party request', async ({
  page,
  context,
}) => {
  const hosts = recordHosts(context);
  const problems = recordProblems(page);
  await page.clock.setFixedTime(new Date('2026-11-24T10:00:00Z'));

  await page.goto(`${FLAGS}/tabs/inventory?seed=sample&fake=off`);
  await expect(page.getByTestId('page-inventory')).toBeVisible();
  const rows = page.getByTestId('inventory-row');
  await expect(rows).toHaveCount(20);
  await expect(page.getByTestId('inventory-counts')).toHaveText(
    '20 products · 25 batches · 4 locations',
  );
  await expect(page.getByRole('heading', { level: 2 }).first()).toContainText('4 products · 52.5 L');
  await expect(page.getByRole('heading', { level: 2, name: /Food/ })).toContainText(
    '9 products · 32,480 kcal',
  );

  // Search ignores accents.
  await page.getByTestId('inventory-search').fill('agua');
  await expect(rows).toHaveCount(3);
  await page.getByTestId('inventory-search').fill('radio');
  await expect(page.getByTestId('inventory-no-results')).toContainText('No items match "radio"');
  await page.getByTestId('clear-filters').click();
  await expect(rows).toHaveCount(20);

  // The Filter sheet: location and "To complete only", with the count on the button.
  await page.getByTestId('filter-button').click();
  await page.getByTestId('filter-location-loc_garage').click();
  await expect(rows).toHaveCount(4);
  await page.getByTestId('filter-to-complete').click();
  await expect(rows).toHaveCount(0);
  await expect(page.getByTestId('filter-count')).toHaveText('2');
  await page.getByTestId('filter-location-all').click();
  await expect(rows).toHaveCount(2);
  await page.getByTestId('filter-done').click();

  // Offline changes nothing.
  await context.setOffline(true);
  await page.getByTestId('chip-all').click();
  await expect(rows).toHaveCount(2);

  expect([...hosts].filter((h) => !LOCAL_HOSTS.has(h))).toEqual([]);
  expect(problems).toEqual([]);
});

test('a row opens the item page route', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-11-24T10:00:00Z'));
  await page.goto(`${FLAGS}/tabs/inventory?seed=sample&fake=off`);
  await expect(page.getByTestId('inventory-row')).toHaveCount(20);
  await page.getByTestId('inventory-row').filter({ hasText: 'Barras de cereais' }).click();
  await expect(page).toHaveURL(`${FLAGS}/tabs/inventory/p_barras`);
});
