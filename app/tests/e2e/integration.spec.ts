// SPDX-License-Identifier: GPL-3.0-only
// The integrated screens on the production build (docs/architecture.md 19 T7 to T10): an empty
// database goes through onboarding with the Portugal preset, lands on the Dashboard, opens the
// Inventory tab and Água mineral, uses one bottle, undoes it and goes back to the list. No request
// leaves localhost.
//
// The add flow (T16) does not exist yet, so the stock is written straight into IndexedDB after
// onboarding, as the add flow would have stored it, and the app is reloaded to read it.
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { PROD, PROD_HOST } from './ports';

test.use({ viewport: { width: 390, height: 844 } });

function recordExternal(context: BrowserContext): string[] {
  const external: string[] = [];
  context.on('request', (request) => {
    const url = new URL(request.url());
    if (['http:', 'https:', 'ws:', 'wss:'].includes(url.protocol) && url.host !== PROD_HOST) {
      external.push(request.url());
    }
  });
  return external;
}

function recordProblems(page: Page): string[] {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(message.text());
  });
  return problems;
}

/** Água mineral 1.5 L with two batches (6 in the pantry, 12 in the garage), as in Appendix A. */
async function addWater(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const now = new Date().toISOString();
    const sync = (id: string) => ({ id, createdAt: now, updatedAt: now, deletedAt: null });
    const product = {
      ...sync('p_agua15'),
      name: 'Água mineral 1.5 L',
      categoryId: 'cat_water',
      barcode: null,
      brand: null,
      kind: 'standard',
      unit: 'bottle',
      unitLabel: null,
      volumeMl: 1500,
      massG: null,
      kcalPerUnit: null,
      kcalPer100: null,
      kcalBasis: null,
      usualLocationId: 'loc_garage',
      source: 'manual',
      needsDetails: 0,
      suggestionState: 'none',
      petType: null,
      essentialId: null,
      notes: null,
      // Schema version 3 (docs/design/label-check.md §5.1): typed on this phone, not checked yet.
      sizeSource: 'user',
      energySource: null,
      massKind: null,
      checkedAt: null,
      dismissedFlags: [],
    };
    const batch = (id: string, locationId: string, quantity: number, expiryDate: string) => ({
      ...sync(id),
      productId: 'p_agua15',
      locationId,
      quantity,
      expiryDate,
      expiryPrecision: 'month',
      filledOn: null,
      snoozedUntil: null,
    });
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const open = indexedDB.open('myprepstock');
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => reject(open.error);
    });
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(['products', 'batches'], 'readwrite');
      tx.objectStore('products').put(product);
      tx.objectStore('batches').put(batch('b_agua15_pantry', 'loc_pantry', 6, '2027-03-31'));
      tx.objectStore('batches').put(batch('b_agua15_garage', 'loc_garage', 12, '2027-11-30'));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  });
}

test('empty database: onboarding (Portugal), Dashboard, Inventory, Água mineral, Use 1, Undo, back', async ({
  page,
  context,
}) => {
  const external = recordExternal(context);
  const problems = recordProblems(page);

  // Onboarding, choosing the Portugal preset.
  await page.goto('/');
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
  await expect(page).toHaveURL(`${PROD}/tabs/dashboard`);
  await expect(page.getByTestId('headline')).toHaveText('Nothing added yet');

  // Stock arrives (see the header), then the app starts again on the Dashboard.
  await addWater(page);
  await page.goto('/');
  await expect(page.getByTestId('page-dashboard')).toBeVisible();
  // 18 × 1.5 L = 27 L of the 2 people × 3 L (Portugal) × 7 days target.
  await expect(page.getByTestId('cover-water')).toContainText('27 L of 42 L');
  // Water has its own row: the Portugal checklist never lists it as a missing essential.
  await expect(page.getByTestId('gap-water')).toBeVisible();
  await expect(page.getByTestId('gap-essentials')).toContainText(/of 14$/);
  await expect(page.getByTestId('gap-essentials')).not.toContainText('Water');

  // Inventory, then the item.
  await page.getByRole('tab', { name: 'Inventory' }).click();
  await expect(page.getByTestId('page-inventory')).toBeVisible();
  await expect(page.getByTestId('inventory-counts')).toHaveText('1 product · 2 batches · 2 locations');
  await page.getByTestId('inventory-row').filter({ hasText: 'Água mineral 1.5 L' }).click();
  await expect(page.getByTestId('page-item')).toBeVisible();
  await expect(page).toHaveURL(`${PROD}/tabs/inventory/p_agua15`);
  const quantity = page.getByTestId('tile-quantity');
  await expect(quantity).toContainText('18');

  await page.getByRole('button', { name: 'Use 1 bottle', exact: true }).click();
  const toast = page.getByTestId('undo-toast');
  await expect(toast).toContainText('Used 1 × Água mineral 1.5 L');
  await expect(quantity).toContainText('17');
  await toast.getByRole('button', { name: 'Undo' }).click();
  await expect(quantity).toContainText('18');
  await expect(toast).toHaveCount(0);

  await page.getByTestId('item-back').click();
  await expect(page.getByTestId('page-inventory')).toBeVisible();
  await expect(page).toHaveURL(`${PROD}/tabs/inventory`);
  await expect(page.getByTestId('inventory-row').filter({ hasText: 'Água mineral 1.5 L' })).toContainText(
    '18 bottles',
  );

  await page.waitForLoadState('networkidle');
  expect(external).toEqual([]);
  expect(problems).toEqual([]);
});
