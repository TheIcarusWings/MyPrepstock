// SPDX-License-Identifier: GPL-3.0-only
// Onboarding on the production build (docs/architecture.md 19 T7): an empty database goes
// Welcome, Household, Preferences, Finish, Dashboard tab; a relaunch goes straight to the tabs; the
// whole flow works offline; before onboarding is completed a deep link to a tab goes to Welcome.
import { expect, test, type BrowserContext, type Page } from '@playwright/test';

const PROD = 'http://localhost:4173';

test.use({ viewport: { width: 390, height: 844 } });

function recordProblems(page: Page): string[] {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(message.text());
  });
  return problems;
}

function recordExternal(context: BrowserContext): string[] {
  const external: string[] = [];
  context.on('request', (request) => {
    const url = new URL(request.url());
    if (['http:', 'https:'].includes(url.protocol) && url.host !== 'localhost:4173') {
      external.push(request.url());
    }
  });
  return external;
}

async function serviceWorkerReady(page: Page) {
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null, undefined, {
    timeout: 10_000,
  });
}

/** The pinned action is fully inside the 390 x 844 screen (polled: pages slide in). */
async function expectPinnedInView(page: Page, testId: string) {
  await expect
    .poll(async () => {
      const box = await page.getByTestId(testId).boundingBox();
      return box ? box.y >= 0 && box.y + box.height <= 844 : false;
    }, { message: testId })
    .toBe(true);
}

test('empty database: Welcome, Household, Preferences, Finish, Dashboard; relaunch goes to the tabs; offline', async ({
  page,
  context,
}) => {
  const problems = recordProblems(page);
  const external = recordExternal(context);

  await page.goto('/');
  await expect(page.getByTestId('page-welcome')).toBeVisible();
  await expect(page).toHaveURL(`${PROD}/welcome`);
  await expectPinnedInView(page, 'get-started');
  await serviceWorkerReady(page);

  // Everything below runs with no network.
  await context.setOffline(true);

  await page.getByTestId('get-started').click();
  await expect(page.getByTestId('page-household')).toBeVisible();
  await expect(page).toHaveURL(`${PROD}/onboarding/household`);
  await expectPinnedInView(page, 'continue');

  // The canvas household: 2 adults, 1 child, 1 dog, 7 days.
  await page.getByRole('button', { name: 'One child more' }).click();
  await page.getByTestId('add-pet').click();
  await expect(page.getByTestId('pet-1-water')).toHaveValue('1 L');
  await expect(page.getByTestId('pet-1-food')).toHaveValue('250 g');
  await expect(page.getByTestId('target-water')).toHaveText('70 L');
  await expect(page.getByTestId('target-food')).toHaveText('37,800 kcal');
  await expectPinnedInView(page, 'continue');

  await page.getByTestId('continue').click();
  await expect(page.getByTestId('page-preferences')).toBeVisible();
  await expect(page).toHaveURL(`${PROD}/onboarding/preferences`);
  // Finish setup is pinned and visible without scrolling.
  await expect(page.getByTestId('finish')).toBeInViewport({ ratio: 1 });
  await expectPinnedInView(page, 'finish');

  await page.getByTestId('finish').click();
  await expect(page.getByTestId('page-dashboard')).toBeVisible();
  await expect(page).toHaveURL(`${PROD}/tabs/dashboard`);

  // Relaunch: straight to the tabs, still offline.
  await page.goto('/');
  await expect(page.getByTestId('page-dashboard')).toBeVisible();
  await expect(page).toHaveURL(`${PROD}/tabs/dashboard`);
  await page.goto('/welcome');
  await expect(page.getByTestId('page-dashboard')).toBeVisible();

  expect(external).toEqual([]);
  expect(problems).toEqual([]);
});

test('before onboarding is completed a deep link to a tab goes to Welcome', async ({ page }) => {
  await page.goto('/tabs/inventory');
  await expect(page.getByTestId('page-welcome')).toBeVisible();
  await expect(page).toHaveURL(`${PROD}/welcome`);
  await page.goto('/tabs/settings');
  await expect(page.getByTestId('page-welcome')).toBeVisible();
});

test('the language and country choices apply at once and survive a reload', async ({ page }) => {
  await page.goto('/onboarding/preferences');
  await expect(page.getByTestId('page-preferences')).toBeVisible();

  await page.getByTestId('row-language').click();
  await page.getByRole('radio', { name: 'Português (Portugal)' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Preferências');

  await page.getByTestId('row-country').click();
  await page.getByRole('radio', { name: 'Portugal' }).click();
  await expect(page.getByTestId('preset-source')).toContainText('A MyPrepstock não tem qualquer ligação à ANEPC.');

  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Preferências');
  await expect(page.getByTestId('country-value')).toHaveText('Portugal');
});
