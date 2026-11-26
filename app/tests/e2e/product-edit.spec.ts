// SPDX-License-Identifier: GPL-3.0-only
// Editing a product in the real Ionic sheet on an iPhone-sized screen (iOS mode), from the owner's
// report of 26 Nov 2026: a food item with kcal per 100 g and no weight said "add the kcal in Edit",
// and Edit "stayed in edit mode always". The item must name the weight as what is missing, take the
// user to it, and Save must close the sheet, also on WebKit without `requestSubmit` (iOS 15).
import { expect, test, type Page } from '@playwright/test';
import { freezeClock } from './clock';
import { FLAGS } from './ports';

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

const K100 = 'Energy per 100 g or 100 ml (kcal)';

/** Opens "Barras de cereais" (sample household) and gives it 389 kcal per 100 g and no weight. */
async function ownerState(page: Page) {
  await freezeClock(page);
  await page.goto(`${FLAGS}/?seed=sample&fake=off&mode=ios`);
  await expect(page.getByTestId('page-dashboard')).toBeVisible();
  await page.goto(`${FLAGS}/tabs/inventory/p_barras?fake=off&mode=ios`);
  await expect(page.getByRole('heading', { name: 'Barras de cereais' })).toBeVisible();
  await page.getByTestId('item-edit').click();
  const form = page.getByTestId('edit-form');
  await form.getByLabel(K100).fill('389');
  await form.getByLabel('Per 100', { exact: true }).selectOption('g');
  await page.getByTestId('edit-save').click();
  await expect(form).toHaveCount(0);
  await expect(page.getByTestId('energy-row')).toContainText('389 kcal per 100 g');
}

test('kcal per 100 g without a weight: "Not counted" names the weight and opens it', async ({ page }) => {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  await ownerState(page);

  const counted = page.getByTestId('tile-counted');
  await expect(counted).toContainText('add the weight in Edit');
  await expect(page.getByTestId('counts-fix')).toHaveText('Add the weight to count it');

  await counted.click();
  const form = page.getByTestId('edit-form');
  const weight = form.getByLabel('Weight of one');
  await expect(weight).toBeFocused();
  await expect(form).toContainText('To count it, add the weight of one above');
  await weight.fill('250 g');
  await page.getByTestId('edit-save').click();
  await expect(form).toHaveCount(0);
  // 6 bars × (389 kcal per 100 g × 250 g = 973 kcal).
  await expect(counted).toContainText('5,838');
  expect(problems).toEqual([]);
});

test('Save closes the sheet without HTMLFormElement.requestSubmit (iOS 15 WebKit)', async ({ page }) => {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  await page.addInitScript(() => {
    delete (HTMLFormElement.prototype as Partial<HTMLFormElement>).requestSubmit;
  });
  await ownerState(page);

  await page.getByTestId('item-edit').click();
  const form = page.getByTestId('edit-form');
  await form.getByLabel('Energy of one (kcal)').fill('1167,4');
  await page.getByTestId('edit-save').click();
  await expect(form).toHaveCount(0);
  await expect(page.getByTestId('tile-counted')).toContainText('7,002');
  expect(problems).toEqual([]);
});

test('an invalid value is an inline error on its field, scrolled to and focused', async ({ page }) => {
  await ownerState(page);
  await page.getByTestId('item-edit').click();
  const form = page.getByTestId('edit-form');
  await form.getByLabel(K100).fill('9000');
  await page.getByTestId('edit-save').click();
  await expect(form.getByText('Enter kcal from 0 to 900.')).toBeVisible();
  await expect(form.getByLabel(K100)).toBeFocused();
  await expect(form.getByLabel(K100)).toBeInViewport();
  // Cancel leaves it as it was.
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(form).toHaveCount(0);
  await expect(page.getByTestId('energy-row')).toContainText('389 kcal per 100 g');
});
