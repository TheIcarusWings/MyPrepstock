// SPDX-License-Identifier: GPL-3.0-only
// Navigation while a page transition is still running or queued (scripts/ionic-router-patch.ts).
// Found from delete-item.spec.ts: Back to Inventory, then the Dashboard tab and the Inventory tab
// before the back animation ended, left the URL and the tab bar on Inventory and the Dashboard on
// screen. No step here waits for an animation: that is the point.
import { expect, test, type Browser, type Page } from '@playwright/test';
import { freezeClock } from './clock';
import { FLAGS } from './ports';

const SAMPLE = 'seed=sample&fake=off';
const LEITE = 'Leite UHT meio-gordo 1 L';
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
const DESKTOP = { viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false };

async function open(browser: Browser, device: typeof PHONE | typeof DESKTOP, mode: 'ios' | 'md') {
  const context = await browser.newContext(device);
  const page = await context.newPage();
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  await freezeClock(page);
  await page.goto(`${FLAGS}/tabs/inventory?${SAMPLE}&mode=${mode}`);
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null, undefined, { timeout: 10_000 });
  await context.setOffline(true);
  return { context, page, problems };
}

const row = (page: Page) => page.locator(`[data-testid="inventory-row"][data-product-id="p_leite"]`);

async function openItem(page: Page) {
  await row(page).click();
  await expect(page.getByRole('heading', { name: LEITE })).toBeVisible();
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'));
}

/** URL, tab bar and screen agree on Inventory, and the list answers a tap. */
async function expectInventory(page: Page) {
  await expect(page).toHaveURL(/\/tabs\/inventory(\?[^#]*)?$/);
  await expect(page.getByTestId('tab-inventory')).toHaveClass(/tab-selected/);
  await expect(page.getByTestId('page-inventory')).toBeVisible();
  await expect(page.getByTestId('page-dashboard')).toBeHidden();
  await row(page).click({ timeout: 5_000 });
  await expect(page.getByRole('heading', { name: LEITE })).toBeVisible();
}

for (const mode of ['ios', 'md'] as const) {
  test(`phone ${mode}: Back, then two tab taps during the back animation, ends on Inventory`, async ({ browser }) => {
    const { context, page, problems } = await open(browser, PHONE, mode);
    await openItem(page);
    await page.getByTestId('item-back').click();
    // No wait: the item page is still sliding away.
    await page.getByTestId('tab-dashboard').click();
    await page.getByTestId('tab-inventory').click();
    await expectInventory(page);
    expect(problems).toEqual([]);
    await context.close();
  });
}

test('phone ios: delete, Undo and two tab taps during the back animation, ends on Inventory', async ({ browser }) => {
  const { context, page, problems } = await open(browser, PHONE, 'ios');
  await openItem(page);
  await page.getByTestId('item-edit').click();
  const sheet = page.getByTestId('edit-sheet');
  await sheet.getByTestId('item-delete').scrollIntoViewIfNeeded();
  await sheet.getByTestId('item-delete').click();
  await sheet.getByTestId('item-delete-yes').click();
  await expect(page.getByTestId('page-inventory')).toBeVisible();
  await page.getByTestId('undo-toast').getByRole('button', { name: 'Undo' }).click();
  await page.getByTestId('tab-dashboard').click();
  await page.getByTestId('tab-inventory').click();
  await expectInventory(page);
  await expect(page.getByTestId('batch-row')).toHaveCount(2);
  expect(problems).toEqual([]);
  await context.close();
});

test('phone ios: a tab tap during the back animation still switches tab', async ({ browser }) => {
  const { context, page, problems } = await open(browser, PHONE, 'ios');
  await openItem(page);
  await page.getByTestId('item-back').click();
  await page.getByTestId('tab-dashboard').click();
  await expect(page).toHaveURL(/\/tabs\/dashboard(\?[^#]*)?$/);
  await expect(page.getByTestId('headline')).toBeVisible();
  await expect(page.getByTestId('page-inventory')).toBeHidden();
  expect(problems).toEqual([]);
  await context.close();
});

test('desktop: two destinations a few milliseconds apart end on the second', async ({ browser }) => {
  // The desktop layout has no page animation; the window is the few milliseconds one transition
  // takes (two shortcut keys pressed together). Clicked in the page, so no driver delay hides it.
  const { context, page, problems } = await open(browser, DESKTOP, 'ios');
  await expect(row(page)).toBeVisible();
  for (const gap of [5, 15]) {
    await page.evaluate(
      (ms) =>
        new Promise<void>((done) => {
          const click = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`)?.click();
          click('side-dashboard');
          setTimeout(() => {
            click('side-inventory');
            done();
          }, ms);
        }),
      gap,
    );
    await expect(page).toHaveURL(/\/tabs\/inventory(\?[^#]*)?$/);
    await expect(row(page)).toBeVisible();
    await expect(page.getByTestId('page-dashboard')).toBeHidden();
  }
  expect(problems).toEqual([]);
  await context.close();
});
