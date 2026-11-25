// SPDX-License-Identifier: GPL-3.0-only
// The ten languages in a real browser on the test-flag build (VITE_LANGS=all; docs/architecture.md
// 14, T31): the picker lists them by native name, a placeholder locale shows English text (never
// keys) and is cached for offline use, Russian adds the Cyrillic font and makes a PDF, and Japanese and
// Simplified Chinese print the sheet as HTML through the system print dialog. No request leaves localhost.
import { expect, test, type Page } from '@playwright/test';
import { freezeClock } from './clock';
import { FLAGS, FLAGS_HOST, PROD } from './ports';

async function chooseLanguage(page: Page, name: RegExp): Promise<void> {
  await page.getByTestId('tab-settings').click();
  await expect(page.getByTestId('page-settings')).toBeVisible();
  await page.getByTestId('row-language').click();
  await page.getByRole('radio', { name }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
}

test('picker, placeholder locale, offline cache, Russian PDF and the Japanese print path', async ({
  page,
  context,
}) => {
  const hosts = new Set<string>();
  const paths: string[] = [];
  context.on('request', (request) => {
    const url = new URL(request.url());
    paths.push(url.pathname);
    if (['http:', 'https:', 'ws:', 'wss:'].includes(url.protocol)) hosts.add(url.host);
  });
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  await page.addInitScript(() => {
    // The system share sheet and print dialog are not what this test is about.
    Object.defineProperty(navigator, 'share', { value: undefined, configurable: true });
    (window as unknown as { __printed: number }).__printed = 0;
    window.print = () => {
      (window as unknown as { __printed: number }).__printed += 1;
    };
  });

  await freezeClock(page);
  await page.goto(`${FLAGS}/?seed=sample&fake=off,backup&mode=md`);
  await expect(page.getByTestId('page-dashboard')).toBeVisible();

  // The picker: all ten by native name, the current one checked, placeholders marked (test build).
  await page.getByTestId('tab-settings').click();
  await page.getByTestId('row-language').click();
  const radios = page.getByRole('dialog').getByRole('radio');
  await expect(radios).toHaveCount(10);
  await expect(radios.nth(0)).toHaveAccessibleName('English');
  await expect(radios.nth(0)).toHaveAttribute('aria-checked', 'true');
  await expect(radios.nth(1)).toHaveAccessibleName('Português (Portugal)');
  // Not yet translated (test build marks them).
  for (const name of ['Русский', '日本語', '简体中文'])
    await expect(page.getByRole('radio', { name: `${name} (untranslated)` })).toBeVisible();
  // Translated in T32: no "(untranslated)" mark.
  for (const name of ['Español', 'Français', 'Italiano', 'Deutsch', 'Polski'])
  for (const name of ['Polski', '日本語', '简体中文'])
    await expect(page.getByRole('radio', { name: `${name} (untranslated)` })).toBeVisible();
  // Translated in T32: no "(untranslated)" mark.
  for (const name of ['Español', 'Français', 'Italiano', 'Deutsch', 'Русский'])
  for (const name of ['Polski', 'Русский', '简体中文'])
    await expect(page.getByRole('radio', { name: `${name} (untranslated)` })).toBeVisible();
  // Translated in T32 (es, fr, it, de, ja): no "(untranslated)" mark.
  for (const name of ['Español', 'Français', 'Italiano', 'Deutsch', '日本語'])
  for (const name of ['Polski', 'Русский', '日本語'])
    await expect(page.getByRole('radio', { name: `${name} (untranslated)` })).toBeVisible();
  // Translated in T32: no "(untranslated)" mark.
  for (const name of ['Español', 'Français', 'Italiano', 'Deutsch', '简体中文'])
    await expect(page.getByRole('radio', { name, exact: true })).toBeVisible();
  await page.getByRole('radio', { name: /^Deutsch/ }).click();

  // German files: real German, never keys; <html lang> follows; switch is immediate.
  await expect(page.locator('html')).toHaveAttribute('lang', 'de');
  await expect(page.getByTestId('row-language')).toContainText('Deutsch');
  await expect(page.getByTestId('page-settings')).toContainText('Haushalt und Ziele');
  await expect(page.getByTestId('page-settings')).not.toContainText('settings:');
  await page.getByTestId('tab-dashboard').click();
  await expect(page.getByTestId('page-dashboard')).toContainText('Erinnerungen');

  // Its files are kept in the language cache for offline use (not in the precache).
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const cache = await caches.open('mp-languages');
        return (await cache.keys()).filter((r) => r.url.includes('/assets/i18n/')).length;
      }),
    )
    .toBeGreaterThanOrEqual(20);

  // Russian (translated in T32): the Cyrillic Inter face is declared, and the PDF is made with the
  // Cyrillic cut.
  await chooseLanguage(page, /^Русский/);
  await expect(page.locator('html')).toHaveAttribute('lang', 'ru');
  expect(
    await page.evaluate(() =>
      [...document.fonts].some((f) => f.family.includes('Inter') && f.unicodeRange.includes('400')),
    ),
  ).toBe(true);
  await page.getByTestId('row-print').click();
  await expect(page.getByTestId('print-create')).toHaveText('Создать PDF');
  const download = page.waitForEvent('download');
  await page.getByTestId('print-create').click();
  expect((await download).suggestedFilename()).toMatch(/\.pdf$/);
  // The Cyrillic cut came from the ru language files, not from the PDF chunk.
  expect(paths.some((p) => /\/assets\/i18n\/ru\/Roboto-Regular-cyrillic-.+\.ttf$/.test(p))).toBe(
    true,
  );

  // Japanese: no PDF font; the same sheet printed as HTML in the page.
  await page.goBack();
  await chooseLanguage(page, /^日本語/);
  await expect(page.locator('html')).toHaveAttribute('lang', 'ja');
  expect(
    await page.evaluate(() => [...document.fonts].some((f) => f.unicodeRange.includes('400'))),
  ).toBe(false);
  await page.getByTestId('row-print').click();
  await expect(page.getByTestId('print-create')).toHaveText('印刷またはPDFで保存');
  await page.getByTestId('print-create').click();
  await expect(page.getByTestId('print-status')).toContainText('印刷ダイアログが開きました');
  expect(await page.evaluate(() => (window as unknown as { __printed: number }).__printed)).toBe(1);
  const host = page.locator('.mp-print-host');
  await expect(host).toHaveAttribute('lang', 'ja-JP');
  await expect(host.locator('h1')).toHaveText('防災備蓄の在庫表');
  expect(await host.locator('table').count()).toBeGreaterThanOrEqual(3);
  expect(await host.locator('.box').count()).toBe(25);
  // Hidden on screen: only print media shows it.
  await expect(host).toBeHidden();
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
  await expect(host).toHaveCount(0);

  // Simplified Chinese (T32, translated): real Chinese strings, and the same HTML print path.
  await page.goBack();
  await chooseLanguage(page, /^简体中文/);
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-Hans');
  await expect(page.getByTestId('page-settings')).toContainText('家庭与目标');
  await expect(page.getByTestId('page-settings')).not.toContainText('settings:');
  await page.getByTestId('row-print').click();
  await expect(page.getByTestId('print-create')).toHaveText('打印或存为 PDF');
  await page.getByTestId('print-create').click();
  await expect(page.getByTestId('print-status')).toContainText('打印对话框已打开');
  expect(await page.evaluate(() => (window as unknown as { __printed: number }).__printed)).toBe(2);
  const zhHost = page.locator('.mp-print-host');
  await expect(zhHost).toHaveAttribute('lang', 'zh-Hans-CN');
  await expect(zhHost.locator('h1')).toHaveText('应急物资清单');
  expect(await zhHost.locator('table').count()).toBeGreaterThanOrEqual(3);
  expect(await zhHost.locator('.box').count()).toBe(25);
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
  await expect(zhHost).toHaveCount(0);

  expect(problems).toEqual([]);
  expect([...hosts].filter((h) => h !== FLAGS_HOST)).toEqual([]);
});

test('production build: only en and pt-PT are offered, with no untranslated mark', async ({
  page,
}) => {
  await page.goto(`${PROD}/`);
  await expect(page.getByTestId('page-welcome')).toBeVisible();
  await page.getByTestId('get-started').click();
  await page.getByTestId('continue').click();
  await expect(page.getByTestId('page-preferences')).toBeVisible();
  await page.getByTestId('row-language').click();
  const radios = page.getByRole('dialog').getByRole('radio');
  await expect(radios).toHaveCount(2);
  await expect(radios.nth(0)).toHaveAccessibleName('English');
  await expect(radios.nth(1)).toHaveAccessibleName('Português (Portugal)');
  // No language pack is fetched by a build that offers none.
  const packs = await page.evaluate(() =>
    performance.getEntriesByType('resource').filter((e) => e.name.includes('/assets/i18n/')),
  );
  expect(packs).toEqual([]);
});
