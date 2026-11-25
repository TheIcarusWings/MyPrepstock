// SPDX-License-Identifier: GPL-3.0-only
// The Dashboard in a real browser on the test-flag build (port 4174, VITE_TEST_FLAGS=1), with the
// canvas sample household loaded by `?seed=sample` (docs/architecture.md 19 T8, Appendix A):
//   - the numbers of the artboard, in iOS and Material mode;
//   - the Offline indicator (O1) only while the browser is offline, and everything still shown;
//   - no request ever leaves localhost.
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { freezeClock } from './clock';
import { FLAGS, LOCAL_HOSTS } from './ports';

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

const norm = (value: string | null) => (value ?? '').replace(/\s+/g, ' ').trim();

async function expectArtboardNumbers(page: Page) {
  await expect(page.getByTestId('headline')).toHaveText('Covered for 5 days');
  await expect(page.getByText('of your 7-day target')).toBeVisible();
  await expect(page.getByTestId('limiting')).toHaveText('Water runs out first. Food would last 6 days.');

  const water = page.getByTestId('cover-water');
  expect(norm(await water.textContent())).toContain('5.2 days');
  expect(norm(await water.textContent())).toContain('52.5 L of 70 L');
  expect(norm(await water.textContent())).toContain('17.5 L short');
  expect(norm(await page.getByTestId('arith-water').textContent())).toBe(
    '3 people × 3 L + 1 dog × 1 L = 10 L a day',
  );

  const food = page.getByTestId('cover-food');
  expect(norm(await food.textContent())).toContain('6.0 days');
  expect(norm(await food.textContent())).toContain('32,480 of 37,800 kcal');
  expect(norm(await food.textContent())).toContain('5,320 kcal short');
  expect(norm(await page.getByTestId('arith-food').textContent())).toBe(
    '2 adults × 2,000 + 1 child × 1,400 = 5,400 kcal a day',
  );

  const dog = page.getByTestId('cover-petfood-dog');
  expect(norm(await dog.textContent())).toContain('Dog food');
  expect(norm(await dog.textContent())).toContain('3 kg at 250 g a day');
  expect(norm(await dog.textContent())).toContain('12 days');

  expect(norm(await page.getByTestId('gap-water').textContent())).toContain('Add 17.5 L of water');
  expect(norm(await page.getByTestId('gap-food').textContent())).toContain('Add 5,320 kcal of food');
  await expect(page.getByTestId('expiring-row')).toHaveCount(3);
  await expect(page.getByTestId('expiring-see-all')).toHaveText('See all 8');
}

test('iOS mode: the sample household shows the artboard numbers, nothing leaves localhost', async ({
  page,
  context,
}) => {
  const hosts = recordHosts(context);
  const problems = recordProblems(page);

  await freezeClock(page);
  await page.goto(`${FLAGS}/?seed=sample&mode=ios&fake=off`);
  await expect(page.getByTestId('page-dashboard')).toBeVisible();
  await expectArtboardNumbers(page);
  await expect(page.getByTestId('action-scan')).toBeVisible();
  await expect(page.getByTestId('offline-indicator')).toHaveCount(0);

  await page.waitForLoadState('networkidle');
  expect([...hosts].filter((h) => !LOCAL_HOSTS.has(h))).toEqual([]);
  expect(problems).toEqual([]);
});

test('Material mode: the same numbers, with the Scan button as a FAB', async ({ page, context }) => {
  const hosts = recordHosts(context);
  await freezeClock(page);
  await page.goto(`${FLAGS}/?seed=sample&mode=md&fake=off`);
  await expect(page.getByTestId('page-dashboard')).toBeVisible();
  await expectArtboardNumbers(page);
  await expect(page.getByTestId('scan-fab')).toBeVisible();
  await expect(page.getByTestId('action-scan')).toHaveCount(0);
  await page.waitForLoadState('networkidle');
  expect([...hosts].filter((h) => !LOCAL_HOSTS.has(h))).toEqual([]);
});

test('the Offline indicator shows only while offline and the page keeps working', async ({
  page,
  context,
}) => {
  await freezeClock(page);
  await page.goto(`${FLAGS}/?seed=sample&mode=ios&fake=off`);
  await expect(page.getByTestId('headline')).toHaveText('Covered for 5 days');
  await expect(page.getByTestId('offline-indicator')).toHaveCount(0);

  await context.setOffline(true);
  const indicator = page.getByTestId('offline-indicator');
  await expect(indicator).toBeVisible();
  await expect(indicator).toContainText('Offline');
  await expect(indicator).toContainText('Everything works. Only new barcode lookups wait for a connection.');
  await expect(page.getByTestId('headline')).toHaveText('Covered for 5 days');

  await context.setOffline(false);
  await expect(indicator).toHaveCount(0);
});
