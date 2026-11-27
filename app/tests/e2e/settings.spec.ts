// SPDX-License-Identifier: GPL-3.0-only
// Settings in a real browser on the test-flag build (docs/architecture.md 19 T12): Appearance to Dark
// and Language to Português, the Support row per platform, About with the generated licence list,
// and Delete all data back to Welcome, with no request to any host but localhost.
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { freezeClock } from './clock';
import { FLAGS, FLAGS_HOST } from './ports';

// `?seed=sample` reloads the sample household at every start, so each test loads the app once and
// then moves around inside it.
const START = `${FLAGS}/?seed=sample&fake=off`;

function recordHosts(context: BrowserContext) {
  const hosts = new Set<string>();
  context.on('request', (request) => {
    const url = new URL(request.url());
    if (['http:', 'https:', 'ws:', 'wss:'].includes(url.protocol)) hosts.add(url.host);
  });
  return hosts;
}

async function openSettings(page: Page, query: string) {
  await freezeClock(page);
  await page.goto(`${START}&${query}`);
  await expect(page.getByTestId('page-dashboard')).toBeVisible();
  await page.getByTestId('tab-settings').click();
  await expect(page.getByTestId('page-settings')).toBeVisible();
}

test('settings (iOS): Dark, Português, then Delete all data returns to Welcome', async ({
  page,
  context,
}) => {
  const hosts = recordHosts(context);
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  await openSettings(page, 'mode=ios&fake=off,backup');

  // Appearance applies at once.
  const html = page.locator('html');
  await page.getByTestId('appearance').getByRole('button', { name: 'Dark' }).click();
  await expect(html).toHaveClass(/theme-dark/);
  expect(await page.evaluate(() => localStorage.getItem('mp.appearance'))).toBe('dark');
  const dark = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  expect(dark).not.toBe('rgb(238, 241, 239)');

  // Language applies at once.
  await page.getByTestId('row-language').click();
  await page.getByRole('radio', { name: 'Português (Portugal)' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Definições' })).toBeVisible();
  await expect(html).toHaveAttribute('lang', 'pt-PT');
  await expect(page.getByRole('heading', { name: 'Região e visualização' })).toBeVisible();

  // Delete all data: two confirmations, then Welcome with the defaults back.
  await page.getByTestId('delete-all').click();
  await page.getByTestId('delete-confirm').click();
  await page.getByTestId('delete-yes').click();
  // Exactly one Welcome page, and visible: two navigations to Welcome once mounted two hidden ones.
  const welcome = page.getByTestId('page-welcome');
  await expect(welcome).toHaveCount(1);
  await expect(welcome).toBeVisible();
  await expect(welcome).not.toHaveClass(/ion-page-invisible/);
  await expect(html).not.toHaveClass(/theme-dark/);
  await expect(page.getByRole('button', { name: 'Get started' })).toBeVisible();
  // Still one after the language and appearance have settled.
  await expect(welcome).toHaveCount(1);

  expect([...hosts].filter((h) => h !== FLAGS_HOST)).toEqual([]);
  expect(problems).toEqual([]);
});

test('settings (Material): Appearance chips, Android rows and the donation link', async ({
  page,
  context,
}) => {
  const hosts = recordHosts(context);
  await openSettings(page, 'mode=md&fake=off,platform&platform=android');
  await page.getByTestId('appearance').getByRole('button', { name: 'Dark' }).click();
  await expect(page.locator('html')).toHaveClass(/theme-dark/);
  // The test-flag build sets VITE_DONATION_URL (playwright.config.ts).
  const support = page.getByTestId('row-support');
  await expect(support).toHaveAttribute('href', 'https://example.org/donate');
  await expect(support).toContainText('Opens the donation page in your browser');
  await expect(page.getByTestId('row-battery')).toContainText('Reminders arriving late?');
  expect([...hosts].filter((h) => h !== FLAGS_HOST)).toEqual([]);
});

test('settings: the PWA has no support row', async ({ page }) => {
  await openSettings(page, 'mode=md');
  await expect(page.getByTestId('row-support')).toHaveCount(0);
  await expect(page.getByTestId('row-battery')).toHaveCount(0);
});

/** The fake iOS platform (one `fake` parameter: only the first is read), which brings the fake store. */
async function openTipJar(page: Page) {
  await freezeClock(page);
  await page.goto(`${FLAGS}/?seed=sample&fake=off,platform&platform=ios&mode=ios`);
  await expect(page.getByTestId('page-dashboard')).toBeVisible();
  await page.getByTestId('tab-settings').click();
  await page.getByTestId('row-support').click();
}

test('settings (iOS platform): the support row opens the tip jar; a tip is thanked', async ({
  page,
  context,
}) => {
  const hosts = recordHosts(context);
  await openTipJar(page);
  const sheet = page.getByRole('dialog', { name: 'Support MyPrepstock' });
  await expect(sheet).toBeVisible();
  // Prices come from the (fake) store; nothing is hard-coded in the app.
  await expect(page.getByTestId('support-price-small')).toHaveText('€0.99');
  await expect(sheet).toContainText('Nothing unlocks');
  const storage = await page.evaluate(() => JSON.stringify(localStorage));
  await page.getByRole('button', { name: 'Medium tip, €2.99' }).click();
  await expect(page.getByTestId('support-thanks')).toContainText('Thank you!');
  expect(await page.evaluate(() => JSON.stringify(localStorage))).toBe(storage);
  await page.getByTestId('support-done').click();
  await expect(sheet).toHaveCount(0);
  // StoreKit is Apple's: the app itself makes no request (§15).
  expect([...hosts].filter((h) => h !== FLAGS_HOST)).toEqual([]);
});

test('settings (iOS platform): the App Store cannot be reached (O5)', async ({ page }) => {
  await page.addInitScript(() => {
    (window as unknown as { __mpFakePurchasesOptions: unknown }).__mpFakePurchasesOptions = {
      load: 'unavailable',
    };
  });
  await openTipJar(page);
  await expect(page.getByTestId('support-unavailable')).toHaveText(
    'The App Store cannot be reached right now',
  );
  await expect(page.getByTestId('support-buy-small')).toBeDisabled();
});

test('settings: About shows the licence, Open Food Facts and the generated licence list', async ({
  page,
  context,
}) => {
  const hosts = recordHosts(context);
  await openSettings(page, 'mode=ios');
  await page.getByTestId('row-licence').click();
  await expect(page.getByTestId('page-about')).toBeVisible();
  await expect(page.getByTestId('licence-text')).toContainText('GPL-3.0-only');
  await expect(page.getByTestId('exception-text')).toContainText('App-store permission');
  await expect(page.getByTestId('about-source')).toHaveAttribute(
    'href',
    'https://github.com/TheIcarusWings/MyPrepstock',
  );
  await expect(page.getByTestId('off-odbl')).toContainText('ODbL');
  await expect(page.getByTestId('off-ccbysa')).toContainText('CC BY-SA');
  await expect(page.getByTestId('licence-row').first()).toBeVisible();
  expect(await page.getByTestId('licence-row').count()).toBeGreaterThan(20);
  expect([...hosts].filter((h) => h !== FLAGS_HOST)).toEqual([]);
});

test('settings: a custom location can be added, and one with batches moves them first (E7)', async ({
  page,
}) => {
  await openSettings(page, 'mode=ios');
  await page.getByTestId('row-locations').click();
  await expect(page.getByTestId('page-settings-locations')).toBeVisible();
  // Locations and go-bags (T35): a row opens the location editor, which also deletes.
  await page.getByTestId('add-location').click();
  await page.getByTestId('bag-name-input').fill('Shed');
  await page.getByTestId('bag-save').click();
  const list = page.getByTestId('page-settings-locations');
  await expect(list.getByText('Shed', { exact: true })).toBeVisible();
  await page.getByTestId('location-loc_pantry').click();
  await page.getByTestId('location-delete').click();
  await expect(page.getByRole('dialog', { name: /^Move its \d+ batch(es)? to…$/ })).toBeVisible();
  await page.getByRole('radio', { name: 'Shed' }).click();
  await expect(list).toBeVisible();
  await expect(list.getByText('Pantry', { exact: true })).toHaveCount(0);
});
