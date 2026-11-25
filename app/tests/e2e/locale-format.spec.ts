// SPDX-License-Identifier: GPL-3.0-only
// Locale formatting in a real browser (docs/architecture.md 14.4): the Japanese and Chinese
// Dashboards join the household with 、 and write no space after 。; the Russian add flow shows its
// counter and accepts "2 л" in Add details. Screenshots at 390 × 844 for review.
import { expect, test, type Page } from '@playwright/test';
import { freezeClock } from './clock';
import { FLAGS } from './ports';

const SHOTS = 'tests/screenshots/locale-format';

test.use({ viewport: { width: 390, height: 844 } });

async function chooseLanguage(page: Page, name: RegExp): Promise<void> {
  await page.getByTestId('tab-settings').click();
  await expect(page.getByTestId('page-settings')).toBeVisible();
  await page.getByTestId('row-language').click();
  await page.getByRole('radio', { name }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
}

async function open(page: Page): Promise<string[]> {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  await freezeClock(page);
  await page.goto(`${FLAGS}/?seed=sample&fake=off,backup&mode=ios`);
  await expect(page.getByTestId('page-dashboard')).toBeVisible();
  return problems;
}

test('ja and zh-Hans Dashboards: the household joined with 、, no space after 。', async ({
  page,
}) => {
  const problems = await open(page);

  await chooseLanguage(page, /^日本語/);
  await page.getByTestId('tab-dashboard').click();
  const household = page.getByTestId('dashboard-household');
  await expect(household).toHaveText(/^大人2人、子ども1人、犬1匹・/);
  await expect(household).not.toContainText(', ');
  expect(await page.getByTestId('limiting').textContent()).not.toMatch(/。\s/u);
  await page.screenshot({ path: `${SHOTS}/dashboard-ja.png` });

  await chooseLanguage(page, /^简体中文/);
  await page.getByTestId('tab-dashboard').click();
  await expect(household).toHaveText(/^2位成人、1个孩子、1只狗/);
  await expect(household).not.toContainText(', ');
  expect(await page.getByTestId('limiting').textContent()).not.toMatch(/。\s/u);
  await page.screenshot({ path: `${SHOTS}/dashboard-zh-Hans.png` });

  expect(problems).toEqual([]);
});

test('ru add flow: the quantity step, and "2 л" accepted in Add details', async ({ page }) => {
  const problems = await open(page);
  await chooseLanguage(page, /^Русский/);

  await page.getByTestId('tab-scan').click();
  await expect(page.getByTestId('page-scan')).toBeVisible();
  await page.getByTestId('scan-no-barcode').click();
  await page.getByTestId('no-barcode-item').click();
  await expect(page.getByTestId('page-add')).toBeVisible();
  await page.getByTestId('add-name').fill('Сок');
  await page.getByTestId('add-continue').click();
  await page.getByTestId('cat-cat_tools_other').click();
  await page.getByTestId('no-expiry').click();
  await expect(page.getByTestId('qty-value')).toBeVisible();
  await page.getByTestId('qty-plus').click();
  await expect(page.getByTestId('qty-value')).toContainText('2');
  await page.screenshot({ path: `${SHOTS}/quantity-ru.png` });
  await page.getByTestId('qty-done').click();
  await page.getByTestId('loc-loc_pantry').click();

  await expect(page.getByTestId('add-saved')).toBeVisible();
  await page.getByTestId('details-toggle').click();
  await expect(page.getByTestId('details-form')).toContainText('Например, 1,5 л или 500 мл');
  await page.getByTestId('details-volume').fill('2 л');
  await page.getByTestId('details-save').click();
  await expect(page.getByTestId('details-saved')).toBeVisible();
  await expect(page.getByTestId('details-volume')).toHaveValue('2 л');
  await expect(page.getByRole('alert')).toHaveCount(0);

  // A decimal comma and Latin letters work too.
  await page.getByTestId('details-volume').fill('2,5 L');
  await page.getByTestId('details-save').click();
  await expect(page.getByTestId('details-saved')).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);

  expect(problems).toEqual([]);
});
