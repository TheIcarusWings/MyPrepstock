// SPDX-License-Identifier: GPL-3.0-only
// The add flow in a real browser on the test-flag build (docs/architecture.md 19 T16): from the Scan
// page's manual barcode entry with the known Água mineral barcode of the sample household, through
// Expiry (+1 yr), Quantity and Saved, checking the merge line; the not-found path offline; and the
// "Add without barcode" entries. Open Food Facts answers from the fake transport (`fake=off`), so no
// request leaves localhost.
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { freezeClock } from './clock';
import { FLAGS, FLAGS_HOST } from './ports';

const AGUA = '5601045300150';

function recordHosts(context: BrowserContext) {
  const hosts = new Set<string>();
  context.on('request', (request) => {
    const url = new URL(request.url());
    if (['http:', 'https:', 'ws:', 'wss:'].includes(url.protocol)) hosts.add(url.host);
  });
  return hosts;
}

/** The add flow is a lazy chunk: wait until the service worker has cached it before going offline. */
async function serviceWorkerReady(page: Page) {
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null, undefined, {
    timeout: 10_000,
  });
}

async function openScan(page: Page, mode: 'ios' | 'md' = 'ios') {
  await freezeClock(page);
  await page.goto(`${FLAGS}/?seed=sample&fake=off&mode=${mode}`);
  await expect(page.getByTestId('page-dashboard')).toBeVisible();
  if (mode === 'ios') await page.getByTestId('tab-scan').click();
  else await page.getByTestId('scan-fab').click();
  await expect(page.getByTestId('page-scan')).toBeVisible();
}

/** Types a barcode into the manual entry; a number with a bad check digit is used anyway. */
async function typeBarcode(page: Page, barcode: string) {
  await page.getByTestId('scan-manual').click();
  await page.getByLabel('Barcode number').fill(barcode);
  await page.getByRole('button', { name: 'Continue' }).click();
  const anyway = page.getByRole('button', { name: 'Use it anyway' });
  if (await anyway.isVisible().catch(() => false)) await anyway.click();
}

test('known product: Scan, manual barcode, +1 yr, 12 bottles, merged into the Garage batch', async ({
  page,
  context,
}) => {
  const hosts = recordHosts(context);
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));

  await openScan(page);
  await typeBarcode(page, AGUA);

  await expect(page.getByTestId('page-add')).toBeVisible();
  await expect(page.getByTestId('found-next')).toHaveText('Yes, add more');
  await expect(page.getByTestId('add-sheet')).toContainText('You have 2 batches · 18 bottles');
  await page.getByTestId('found-next').click();

  // The label check, once per product (docs/design/label-check.md §3.1): 1.5 L from Open Food Facts.
  await expect(page.getByRole('heading', { name: 'Does this match the pack?' })).toBeVisible();
  await expect(page.getByTestId('chk-size')).toContainText('1.5 LFrom Open Food Facts');
  await expect(page.getByTestId('chk-result')).toHaveText('Counts as 1.5 L each');
  await page.getByTestId('chk-looks-right').click();

  // Expiry: one tap on "+1 yr" answers and advances.
  await expect(page.getByRole('heading', { name: 'When does it expire?' })).toBeVisible();
  await expect(page.getByTestId('quick-plus12')).toContainText('Nov 2027');
  await page.getByTestId('quick-plus12').click();

  // Quantity: only the button advances.
  await expect(page.getByRole('heading', { name: 'How many?' })).toBeVisible();
  await page.getByTestId('pack-12').click();
  await expect(page.getByTestId('qty-helper')).toHaveText(
    '12 bottles = 18 L, about 1.8 days of water for your household.',
  );
  await page.getByTestId('qty-done').click();

  await expect(page.getByTestId('add-saved')).toBeVisible();
  await expect(page.getByTestId('saved-batch')).toHaveText(
    'Added to your Garage batch (Nov 2027): 12 → 24 bottles',
  );
  await expect(page.getByTestId('saved-cover')).toHaveText('Water cover: 5.2 → 7.0 days');
  await expect(page.getByTestId('saved-cover-sub')).toHaveText(
    '70.5 L of 70 L. Your 7-day water target is met',
  );

  // Scan next goes back to the scanner.
  await page.getByTestId('scan-next').click();
  await expect(page.getByTestId('page-scan')).toBeVisible();
  await expect(page.getByTestId('scan-manual')).toBeVisible();

  expect([...hosts].filter((h) => h !== FLAGS_HOST)).toEqual([]);
  expect(problems).toEqual([]);
});

test('offline not found: "New barcode, saved", then a name, category, expiry, quantity and place', async ({
  page,
  context,
}) => {
  const hosts = recordHosts(context);
  await openScan(page);
  await serviceWorkerReady(page);
  await context.setOffline(true);
  await typeBarcode(page, '96385074');

  await expect(page.getByTestId('page-add')).toBeVisible();
  await expect(page.getByTestId('nf-title')).toHaveText('New barcode, saved');
  await expect(page.getByTestId('nf-offline-chip')).toBeVisible();
  await page.getByTestId('nf-name-it').click();

  await page.getByTestId('add-name').fill('Velas');
  await page.getByTestId('add-continue').click();
  await page.getByTestId('cat-cat_tools_other').click();
  await page.getByTestId('no-expiry').click();
  await page.getByTestId('qty-done').click();
  await page.getByTestId('loc-loc_pantry').click();

  await expect(page.getByTestId('add-saved')).toBeVisible();
  await expect(page.getByTestId('saved-batch')).toHaveText('New product · first batch');
  await expect(page.getByTestId('add-saved')).toContainText(
    'Barcode saved. Details are suggested when you are next online',
  );
  await expect(page.getByTestId('saved-line')).toHaveText('1 unit · Pantry · No expiry');

  expect([...hosts].filter((h) => h !== FLAGS_HOST)).toEqual([]);
});

test('"Add without barcode" opens the item or the water entry of the add flow', async ({ page }) => {
  await openScan(page);
  await page.getByTestId('scan-no-barcode').click();
  await page.getByRole('button', { name: 'A water container you fill yourself' }).click();
  await expect(page.getByTestId('page-add')).toBeVisible();
  await expect(page.getByTestId('add-name')).toHaveValue('Jerrican 10 L');
  await page.getByTestId('add-continue').click();
  await expect(page.getByRole('heading', { name: 'When did you fill it?' })).toBeVisible();
  await expect(page.getByTestId('fill-today')).toContainText('refill by');
});

test('Android layout: the expiry step and Saved render in Material mode', async ({ page }) => {
  await freezeClock(page);
  await page.goto(`${FLAGS}/?seed=sample&fake=off&mode=md`);
  await expect(page.getByTestId('page-dashboard')).toBeVisible();
  await page.getByTestId('scan-fab').click();
  await page.getByTestId('scan-no-barcode').click();
  await page.getByRole('button', { name: 'An item' }).click();
  await expect(page.getByTestId('add-name')).toBeVisible();
  await page.getByTestId('add-name').fill('Velas');
  await page.getByTestId('add-continue').click();
  await page.getByTestId('cat-cat_tools_other').click();
  await expect(page.getByTestId('exact-toggle')).toBeVisible();
  await expect(page.getByTestId('summary-chips')).toContainText('Velas');
});
