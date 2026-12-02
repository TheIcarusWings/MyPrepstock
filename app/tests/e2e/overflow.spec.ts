// SPDX-License-Identifier: GPL-3.0-only
// Layout overflow check (docs/architecture.md 14.5, T31). On the test-flag build, every main screen
// is rendered at 360×800 in
//   - the en-XA pseudo-locale (`?pseudo=1`: every string about 40% longer, accented, bracketed),
//     in both Ionic modes, and
//   - every translated locale (de, es, it, fr, pl, ru, ja, zh-Hans; T32), in both Ionic modes,
// and fails when the page scrolls sideways, an element sticks out of the viewport, or text is cut
// by its container. Screenshots go to tests/screenshots/t31/.
import { expect, test, type Page } from '@playwright/test';
import { freezeClock } from './clock';
import { findProblems } from './layout-check';
import { FLAGS } from './ports';

const SHOTS = 'tests/screenshots/t31';

test.use({ viewport: { width: 360, height: 800 }, deviceScaleFactor: 1 });

async function check(page: Page, name: string): Promise<void> {
  // Let page transitions (Web Animations) finish and lazy strings settle.
  await page.waitForTimeout(300);
  await page.waitForFunction(() =>
    document.getAnimations().every((a) => a.playState !== 'running'),
  );
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: `${SHOTS}/${name}.png` });
  const problems = await page.evaluate(findProblems);
  expect(
    problems,
    `${name}:\n${problems.map((p) => `${p.kind}: ${p.what} ${p.detail}`).join('\n')}`,
  ).toEqual([]);
}

const LOCALES: Array<{ name: string; query: string; mode: 'md' | 'ios' }> = [
  { name: 'pseudo-md', query: 'pseudo=1', mode: 'md' },
  { name: 'pseudo-ios', query: 'pseudo=1', mode: 'ios' },
  { name: 'de-md', query: 'lang=de', mode: 'md' },
  { name: 'de-ios', query: 'lang=de', mode: 'ios' },
  { name: 'es-md', query: 'lang=es', mode: 'md' },
  { name: 'es-ios', query: 'lang=es', mode: 'ios' },
  { name: 'it-md', query: 'lang=it', mode: 'md' },
  { name: 'it-ios', query: 'lang=it', mode: 'ios' },
  // French (T32): translated, so the real strings are measured; iOS too, for the short tab labels.
  { name: 'fr-md', query: 'lang=fr', mode: 'md' },
  { name: 'fr-ios', query: 'lang=fr', mode: 'ios' },
  // Polish (T32): plural-rich, long words; real strings, iOS for the short tab labels.
  { name: 'pl-md', query: 'lang=pl', mode: 'md' },
  { name: 'pl-ios', query: 'lang=pl', mode: 'ios' },
  // Russian (T32): Cyrillic, long words and four plural forms; iOS too, for the short tab labels.
  { name: 'ru-md', query: 'lang=ru', mode: 'md' },
  { name: 'ru-ios', query: 'lang=ru', mode: 'ios' },
  // Japanese (T32): system CJK fonts; the real strings are measured, iOS too for the short tab labels.
  { name: 'ja-md', query: 'lang=ja', mode: 'md' },
  { name: 'ja-ios', query: 'lang=ja', mode: 'ios' },
  // Simplified Chinese (T32): system CJK fonts, characters break anywhere, so the risks are tab
  // labels and rows that assume word gaps.
  { name: 'zh-md', query: 'lang=zh-Hans', mode: 'md' },
  { name: 'zh-ios', query: 'lang=zh-Hans', mode: 'ios' },
];

for (const locale of LOCALES) {
  test.describe(`overflow at 360×800, ${locale.name}`, () => {
    const q = (extra = '') => `fake=off&mode=${locale.mode}&${locale.query}${extra}`;

    test('onboarding: welcome, household, preferences and the language sheet', async ({ page }) => {
      await freezeClock(page);
      await page.goto(`${FLAGS}/?${q()}`);
      await expect(page.getByTestId('page-welcome')).toBeVisible();
      await check(page, `${locale.name}-onboarding-welcome`);
      await page.getByTestId('get-started').click();
      await expect(page.getByTestId('page-household')).toBeVisible();
      await check(page, `${locale.name}-onboarding-household`);
      await page.getByTestId('continue').click();
      await expect(page.getByTestId('page-preferences')).toBeVisible();
      await check(page, `${locale.name}-onboarding-preferences`);
      await page.getByTestId('row-language').click();
      await expect(page.getByRole('dialog')).toBeVisible();
      // All ten languages by their native names (this build offers them all).
      for (const name of ['English', 'Deutsch', 'Русский', '日本語', '简体中文'])
        await expect(page.getByRole('radio', { name: new RegExp(`^${name}`) })).toBeVisible();
      await check(page, `${locale.name}-onboarding-language-sheet`);
    });

    test('tabs, item, kit review, settings pages and export', async ({ page }) => {
      const problems: string[] = [];
      page.on('pageerror', (error) => problems.push(error.message));
      await freezeClock(page);
      await page.goto(`${FLAGS}/?seed=sample&${q()}`);
      await expect(page.getByTestId('page-dashboard')).toBeVisible();
      await check(page, `${locale.name}-dashboard`);

      const screens: Array<[string, string, string]> = [
        ['inventory', '/tabs/inventory', 'page-inventory'],
        ['item', '/tabs/inventory/p_leite', 'page-item'],
        ['expiring', '/tabs/expiring', 'page-expiring'],
        ['settings', '/tabs/settings', 'page-settings'],
        ['settings-household', '/tabs/settings/household', 'page-settings-household'],
        ['settings-targets', '/tabs/settings/targets', 'page-settings-targets'],
        ['reminders', '/tabs/settings/reminders', 'page-reminders'],
        ['settings-categories', '/tabs/settings/categories', 'page-settings-categories'],
        ['settings-locations', '/tabs/settings/locations', 'page-settings-locations'],
        ['export', '/tabs/settings/data', 'page-data'],
        ['print', '/tabs/settings/print', 'page-print'],
        ['about', '/tabs/settings/about', 'page-about'],
        ['kit-review', '/kit-review', 'page-kit-review'],
        ['add-known', '/add?productId=p_leite', 'page-add'],
        // The shopping list (docs/design/shopping-list.md SL 14 rule 12): the list, a line's sheet,
        // "Add what you bought" and, last because the device stays in it, "in the shop".
        ['shopping', '/shopping', 'page-shopping'],
        ['shopping-line', '/shopping?line=water_home', 'page-shopping'],
        ['shopping-bought', '/shopping/bought', 'page-bought'],
        ['shopping-shop', '/shopping?mode=shop', 'page-shopping'],
      ];
      for (const [name, path, testId] of screens) {
        await page.goto(`${FLAGS}${path}${path.includes('?') ? '&' : '?'}${q()}`);
        await expect(page.getByTestId(testId)).toBeVisible();
        await check(page, `${locale.name}-${name}`);
      }
      expect(problems).toEqual([]);
    });

    test('add flow steps: name, category, expiry, quantity, location, saved', async ({ page }) => {
      await freezeClock(page);
      await page.goto(`${FLAGS}/?seed=sample&${q()}`);
      await expect(page.getByTestId('page-dashboard')).toBeVisible();
      if (locale.mode === 'ios') await page.getByTestId('tab-scan').click();
      else await page.getByTestId('scan-fab').click();
      await expect(page.getByTestId('page-scan')).toBeVisible();
      await check(page, `${locale.name}-scan`);
      await page.getByTestId('scan-no-barcode').click();
      await expect(page.getByTestId('no-barcode-item')).toBeVisible();
      await check(page, `${locale.name}-scan-no-barcode-sheet`);
      await page.getByTestId('no-barcode-item').click();
      await expect(page.getByTestId('add-name')).toBeVisible();
      await check(page, `${locale.name}-add-name`);
      await page.getByTestId('add-name').fill('Velas');
      await page.getByTestId('add-continue').click();
      await expect(page.getByTestId('cat-cat_tools_other')).toBeVisible();
      await check(page, `${locale.name}-add-category`);
      await page.getByTestId('cat-cat_tools_other').click();
      await expect(page.getByTestId('no-expiry')).toBeVisible();
      await check(page, `${locale.name}-add-expiry`);
      await page.getByTestId('no-expiry').click();
      await expect(page.getByTestId('qty-done')).toBeVisible();
      await check(page, `${locale.name}-add-quantity`);
      await page.getByTestId('qty-done').click();
      await expect(page.getByTestId('loc-loc_pantry')).toBeVisible();
      await check(page, `${locale.name}-add-location`);
      await page.getByTestId('loc-loc_pantry').click();
      await expect(page.getByTestId('add-saved')).toBeVisible();
      await check(page, `${locale.name}-add-saved`);
    });
  });
}
