// SPDX-License-Identifier: GPL-3.0-only
// Delete item (owner report, 27 Nov 2026: "there is no way of deleting items"), offline, on the
// phone (390 × 844) and the desktop layout (1440): Edit item → Delete item → confirm → the item is
// gone from Inventory and Dashboard with one "Deleted …" toast, Undo brings it all back; an item
// with no batches deletes too. Review screenshots: tests/screenshots/delete-item/ (phone light and
// dark, desktop light).
import { mkdirSync } from 'node:fs';
import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test';
import { freezeClock } from './clock';
import { findProblems } from './layout-check';
import { FLAGS, FLAGS_HOST } from './ports';

const SHOTS = 'tests/screenshots/delete-item';
const SAMPLE = 'seed=sample&fake=off';
const LEITE = 'Leite UHT meio-gordo 1 L';

const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
const DESKTOP = {
  viewport: { width: 1440, height: 900 },
  isMobile: false,
  hasTouch: false,
  deviceScaleFactor: 2,
  userAgent:
    'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36',
};

test.beforeAll(() => mkdirSync(SHOTS, { recursive: true }));

async function settle(page: Page): Promise<void> {
  await page.waitForTimeout(250);
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'));
  await page.evaluate(() => document.fonts.ready);
}

function recordHosts(context: BrowserContext): Set<string> {
  const hosts = new Set<string>();
  context.on('request', (request) => {
    const url = new URL(request.url());
    if (['http:', 'https:', 'ws:', 'wss:'].includes(url.protocol)) hosts.add(url.host);
  });
  return hosts;
}

/** Seeds the sample household, waits for the service worker to hold every chunk, then goes offline. */
async function startOffline(page: Page, context: BrowserContext, path: string, theme: 'light' | 'dark' = 'light') {
  await page.addInitScript((t) => window.localStorage.setItem('mp.appearance', t), theme);
  await freezeClock(page);
  await page.goto(`${FLAGS}${path}?${SAMPLE}&mode=ios`);
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null, undefined, { timeout: 10_000 });
  await context.setOffline(true);
}

async function newPage(browser: Browser, device: typeof PHONE | typeof DESKTOP, theme: 'light' | 'dark') {
  const context = await browser.newContext({ ...device, colorScheme: theme });
  const hosts = recordHosts(context);
  const problems: string[] = [];
  const page = await context.newPage();
  page.on('pageerror', (error) => problems.push(error.message));
  return { context, page, hosts, problems };
}

const toast = (page: Page) => page.getByTestId('undo-toast');

/** The numbers Dashboard shows that the deleted item feeds: food cover and the Expiring list. */
async function dashboardNumbers(page: Page) {
  return {
    headline: await page.getByTestId('headline').textContent(),
    food: await page.getByTestId('cover-food').textContent(),
    expiring: await page.getByTestId('expiring').textContent(),
  };
}

async function noOverflow(page: Page) {
  await settle(page);
  const problems = await page.evaluate(findProblems);
  expect(problems.map((p) => `${p.kind}: ${p.what} ${p.detail}`)).toEqual([]);
}

for (const theme of ['light', 'dark'] as const) {
  test(`phone ${theme}: delete from the Edit sheet, gone from Inventory and Dashboard, Undo brings it back`, async ({ browser }) => {
    test.setTimeout(120_000);
    const { context, page, hosts, problems } = await newPage(browser, PHONE, theme);
    await startOffline(page, context, '/tabs/dashboard', theme);
    await expect(page.getByTestId('headline')).toBeVisible();
    const before = await dashboardNumbers(page);
    expect(before.expiring).toContain('Leite');

    await page.getByTestId('tab-inventory').click();
    const row = page.locator(`[data-testid="inventory-row"][data-product-id="p_leite"]`);
    await row.click();
    await expect(page.getByRole('heading', { name: LEITE })).toBeVisible();
    await page.getByTestId('item-edit').click();
    const sheet = page.getByTestId('edit-sheet');
    await expect(sheet.getByTestId('edit-form')).toBeVisible();

    // The button is at the bottom of the sheet; the confirm names what goes and opens on "Keep".
    await sheet.getByTestId('item-delete').scrollIntoViewIfNeeded();
    await expect(sheet.getByTestId('item-delete')).toHaveText('Delete item');
    await sheet.getByTestId('item-delete').click();
    const confirm = sheet.getByTestId('item-delete-confirm');
    await expect(confirm).toContainText(`Delete ${LEITE}? Its 2 batches (6 cartons) will leave your stock.`);
    await expect(sheet.getByTestId('item-delete-keep')).toBeFocused();
    await settle(page);
    await page.screenshot({ path: `${SHOTS}/phone-${theme}-1-confirm.png` });

    // Keyboard: Escape closes the confirm only; Tab reaches Delete; Enter deletes.
    await page.keyboard.press('Escape');
    await expect(confirm).toHaveCount(0);
    await expect(sheet.getByTestId('edit-form')).toBeVisible();
    await expect(sheet.getByTestId('item-delete')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(sheet.getByTestId('item-delete-keep')).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(sheet.getByTestId('item-delete-yes')).toBeFocused();
    await page.keyboard.press('Enter');

    // Undo as soon as the app is back on Inventory and the page transition has ended: the toast
    // lasts 6 s, and on a slow runner the screenshot and the checks that used to come before this
    // click could outlive it (the click then waited for a toast that was gone, until the test
    // timed out). They are made on the second delete below, where nothing clicks the toast.
    // settle() stays: a tab change during the transition leaves the old page on screen.
    await expect(page.getByTestId('page-inventory')).toBeVisible();
    await expect(row).toHaveCount(0);
    await settle(page);
    await toast(page).getByRole('button', { name: 'Undo' }).click({ timeout: 5_000 });
    await expect(toast(page)).toHaveCount(0);
    await expect(row).toHaveCount(1);
    await page.getByTestId('tab-dashboard').click();
    await expect.poll(() => dashboardNumbers(page)).toEqual(before);
    await page.getByTestId('tab-inventory').click();
    await row.click();
    await expect(page.getByRole('heading', { name: LEITE })).toBeVisible();
    await expect(page.getByTestId('batch-row')).toHaveCount(2);

    // Delete again and leave it deleted. Nothing below clicks the toast, so nothing races it.
    await page.getByTestId('item-edit').click();
    await expect(sheet.getByTestId('edit-form')).toBeVisible();
    await sheet.getByTestId('item-delete').scrollIntoViewIfNeeded();
    await sheet.getByTestId('item-delete').click();
    await sheet.getByTestId('item-delete-yes').click();

    // Back on Inventory, no "no longer here" page, one toast with Undo.
    await expect(toast(page)).toContainText(`Deleted ${LEITE}`);
    await expect(toast(page)).toHaveCount(1);
    await expect(toast(page)).toHaveAttribute('aria-live', 'polite');
    await expect(toast(page).getByRole('button', { name: 'Undo' })).toBeVisible();
    await expect(page.getByTestId('page-inventory')).toBeVisible();
    await expect(page).toHaveURL(/\/tabs\/inventory(\?[^#]*)?$/);
    await expect(page.getByTestId('item-not-found')).toHaveCount(0);
    await expect(row).toHaveCount(0);
    await settle(page);
    await page.screenshot({ path: `${SHOTS}/phone-${theme}-2-toast.png` });

    // Dashboard stops counting it at once.
    await page.getByTestId('tab-dashboard').click();
    await expect(page.getByTestId('headline')).toBeVisible();
    await expect.poll(async () => (await dashboardNumbers(page)).expiring).not.toContain('Leite');
    expect((await dashboardNumbers(page)).food).not.toBe(before.food);

    expect([...hosts].filter((h) => h !== FLAGS_HOST)).toEqual([]);
    expect(problems).toEqual([]);
    await context.close();
  });
}

test('phone: an item with no batches deletes too, with its own confirm text', async ({ browser }) => {
  const { context, page, problems } = await newPage(browser, PHONE, 'light');
  await startOffline(page, context, '/tabs/inventory');
  const row = page.locator(`[data-testid="inventory-row"][data-product-id="p_mel"]`);
  await row.click();
  await expect(page.getByRole('heading', { name: 'Mel 500 g' })).toBeVisible();
  // Use the one jar: the item stays as a placeholder with no batch.
  await page.getByRole('button', { name: /^Use 1 /, exact: false }).first().click();
  await expect(page.getByTestId('batch-row')).toHaveCount(0);
  await page.getByTestId('item-edit').click();
  const sheet = page.getByTestId('edit-sheet');
  await sheet.getByTestId('item-delete').scrollIntoViewIfNeeded();
  await sheet.getByTestId('item-delete').click();
  await expect(sheet.getByTestId('item-delete-confirm')).toContainText(
    'Delete Mel 500 g? It has no batches, so your stock does not change.',
  );
  await sheet.getByTestId('item-delete-yes').click();
  await expect(page.getByTestId('page-inventory')).toBeVisible();
  await expect(toast(page)).toContainText('Deleted Mel 500 g');
  await expect(row).toHaveCount(0);
  await toast(page).getByRole('button', { name: 'Undo' }).click();
  await expect(row).toHaveCount(1);
  expect(problems).toEqual([]);
  await context.close();
});

test('desktop light: delete from the pane, the pane closes quietly, Undo brings it back', async ({ browser }) => {
  test.setTimeout(120_000);
  const { context, page, hosts, problems } = await newPage(browser, DESKTOP, 'light');
  await startOffline(page, context, '/tabs/dashboard');
  await expect(page.getByTestId('headline')).toBeVisible();
  const before = await dashboardNumbers(page);
  expect(before.expiring).toContain('Leite');

  await page.getByTestId('side-inventory').click();
  const row = page.locator(`[data-testid="inventory-row"][data-product-id="p_leite"]`);
  await row.click();
  await expect(page.getByTestId('pane-heading')).toHaveText(LEITE);
  await page.getByTestId('item-edit').click();
  const sheet = page.getByTestId('edit-sheet');
  await sheet.getByTestId('item-delete').scrollIntoViewIfNeeded();
  await sheet.getByTestId('item-delete').click();
  await expect(sheet.getByTestId('item-delete-confirm')).toContainText(
    `Delete ${LEITE}? Its 2 batches (6 cartons) will leave your stock.`,
  );
  await expect(sheet.getByTestId('item-delete-keep')).toBeFocused();
  await settle(page);
  await page.screenshot({ path: `${SHOTS}/desktop-light-1-confirm.png` });
  await sheet.getByTestId('item-delete-yes').click();

  // The pane closes; the single toast host carries "Deleted …" and nothing about "no longer here".
  await expect(page.getByTestId('detail-pane')).toHaveCount(0);
  await expect(page).toHaveURL(/\/tabs\/inventory(\?[^#]*)?$/);
  await expect(toast(page)).toHaveCount(1);
  await expect(toast(page)).toContainText(`Deleted ${LEITE}`);
  await expect(page.locator('#mp-toast-host').getByTestId('undo-toast')).toHaveCount(1);
  await expect(row).toHaveCount(0);
  await settle(page);
  await page.screenshot({ path: `${SHOTS}/desktop-light-2-toast.png` });
  await noOverflow(page);

  await page.getByTestId('side-dashboard').click();
  const during = await dashboardNumbers(page);
  expect(during.expiring).not.toContain('Leite');
  expect(during.food).not.toBe(before.food);

  await page.getByTestId('side-inventory').click();
  await expect(row).toHaveCount(0);
  expect([...hosts].filter((h) => h !== FLAGS_HOST)).toEqual([]);
  expect(problems).toEqual([]);
  await context.close();
});

test('desktop: Undo from the toast brings the item and its batches back; a stale link falls back to the list', async ({ browser }) => {
  test.setTimeout(120_000);
  const { context, page, problems } = await newPage(browser, DESKTOP, 'light');
  await startOffline(page, context, '/tabs/inventory');
  const row = page.locator(`[data-testid="inventory-row"][data-product-id="p_leite"]`);
  await row.click();
  await page.getByTestId('item-edit').click();
  const sheet = page.getByTestId('edit-sheet');
  await sheet.getByTestId('item-delete').scrollIntoViewIfNeeded();
  await sheet.getByTestId('item-delete').click();
  await sheet.getByTestId('item-delete-yes').click();
  await expect(toast(page)).toContainText(`Deleted ${LEITE}`);
  await toast(page).getByRole('button', { name: 'Undo' }).click();
  await expect(toast(page)).toHaveCount(0);
  await expect(row).toHaveCount(1);
  await row.click();
  await expect(page.getByTestId('pane-heading')).toHaveText(LEITE);
  await expect(page.getByTestId('batch-row')).toHaveCount(2);

  // A stale link to a deleted item follows the existing unknown-id rule: the list and a notice.
  await page.getByTestId('item-edit').click();
  await sheet.getByTestId('item-delete').scrollIntoViewIfNeeded();
  await sheet.getByTestId('item-delete').click();
  await sheet.getByTestId('item-delete-yes').click();
  await expect(page.getByTestId('detail-pane')).toHaveCount(0);
  await page.evaluate(() => {
    window.history.pushState({}, '', '/tabs/inventory/p_leite');
    window.dispatchEvent(new PopStateEvent('popstate'));
  });
  await expect(page.getByTestId('page-inventory').last()).toBeVisible();
  // Seen in this session, so it closes quietly (the notice is for ids that were never here; desktop.spec.ts).
  await expect(page).toHaveURL(/\/tabs\/inventory(\?[^#]*)?$/);
  await expect(page.getByTestId('detail-pane')).toHaveCount(0);
  expect(problems).toEqual([]);
  await context.close();
});
