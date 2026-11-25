// SPDX-License-Identifier: GPL-3.0-only
// Largest text (docs/architecture.md 18.2 "layouts hold at 200 %", 19 T20). App text is sized from
// the root font size (`--mp-px`, ui/theme/global.css), which follows the system text size: Dynamic
// Type on iOS (`-apple-system-body`), the WebView text zoom on Android, the browser setting on the
// PWA. Here the root is set to 200 % and the main screens are checked with the T31 layout check
// (no sideways scroll, nothing past the screen edge, no text cut by its box). Ionic's own px text
// (tab bar labels, toolbar titles) does not scale, as on iOS, where the tab bar keeps its size too.
import { expect, test, type Page } from '@playwright/test';
import { freezeClock } from './clock';
import { findProblems, type Problem } from './layout-check';
import { FLAGS } from './ports';

const SHOTS = 'tests/screenshots/t20';

test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });

async function largeText(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const apply = () => {
      const style = document.createElement('style');
      style.textContent = 'html { font-size: 200% !important; }';
      document.head.append(style);
    };
    if (document.head) apply();
    else document.addEventListener('DOMContentLoaded', apply);
  });
}

/**
 * Runs in the page. Large text also fails when a box keeps its height and the text runs out of it
 * at the bottom (a fixed-height button), which the sideways T31 check does not look at.
 */
function findTallText(): Problem[] {
  const problems: Problem[] = [];
  for (const el of Array.from(document.body.querySelectorAll<HTMLElement>('*'))) {
    if (!el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) continue;
    if (el.closest('.ion-page-hidden, [aria-hidden="true"], .ion-page-invisible')) continue;
    const ownText = Array.from(el.childNodes).some(
      (n) => n.nodeType === Node.TEXT_NODE && /\S/.test(n.textContent ?? ''),
    );
    if (!ownText || el.clientHeight < 2) continue;
    const style = getComputedStyle(el);
    if (style.display === 'inline' || ['auto', 'scroll'].includes(style.overflowY)) continue;
    if (style.position === 'absolute' && style.clip !== 'auto') continue;
    // A tenth of the height is allowed: large glyphs in a tight line height reach a little past it.
    if (el.scrollHeight > el.clientHeight + Math.max(2, el.clientHeight * 0.1)) {
      const id = el.closest('[data-testid]')?.getAttribute('data-testid') ?? '';
      problems.push({
        kind: 'spills',
        what: `${el.tagName.toLowerCase()}.${el.className.split(' ')[0]} in [${id}] "${(el.textContent ?? '').trim().slice(0, 40)}"`,
        detail: `scrollHeight ${el.scrollHeight} > ${el.clientHeight}`,
      });
    }
  }
  return problems;
}

async function check(page: Page, name: string, shot = false): Promise<void> {
  await page.waitForTimeout(300);
  await page.waitForFunction(() =>
    document.getAnimations().every((a) => a.playState !== 'running'),
  );
  await page.evaluate(() => document.fonts.ready);
  // The scale really applies: 1 text unit is 2 px.
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).fontSize)).toBe('32px');
  if (shot) await page.screenshot({ path: `${SHOTS}/${name}.png` });
  const problems = [...(await page.evaluate(findProblems)), ...(await page.evaluate(findTallText))];
  expect(
    problems,
    `${name}:\n${problems.map((p) => `${p.kind}: ${p.what} ${p.detail}`).join('\n')}`,
  ).toEqual([]);
}

for (const mode of ['md', 'ios'] as const) {
  test.describe(`200 % text, ${mode}`, () => {
    const q = (extra = '') => `fake=off&mode=${mode}${extra}`;

    test('onboarding', async ({ page }) => {
      await largeText(page);
      await freezeClock(page);
      await page.goto(`${FLAGS}/?${q()}`);
      await expect(page.getByTestId('page-welcome')).toBeVisible();
      await check(page, `large-${mode}-welcome`);
      await page.getByTestId('get-started').click();
      await expect(page.getByTestId('page-household')).toBeVisible();
      await check(page, `large-${mode}-household`);
    });

    test('tabs, item, kit review and settings', async ({ page }) => {
      await largeText(page);
      await freezeClock(page);
      await page.goto(`${FLAGS}/?seed=sample&${q()}`);
      await expect(page.getByTestId('page-dashboard')).toBeVisible();
      await check(page, `large-${mode}-dashboard`, true);
      const screens: Array<[string, string, string]> = [
        ['inventory', '/tabs/inventory', 'page-inventory'],
        ['item', '/tabs/inventory/p_leite', 'page-item'],
        ['expiring', '/tabs/expiring', 'page-expiring'],
        ['settings', '/tabs/settings', 'page-settings'],
        ['reminders', '/tabs/settings/reminders', 'page-reminders'],
        ['about', '/tabs/settings/about', 'page-about'],
        ['kit-review', '/kit-review', 'page-kit-review'],
      ];
      for (const [name, path, testId] of screens) {
        await page.goto(`${FLAGS}${path}?${q()}`);
        await expect(page.getByTestId(testId)).toBeVisible();
        await check(page, `large-${mode}-${name}`, name === 'item' || name === 'expiring');
      }
    });

    test('scan and the add flow', async ({ page }) => {
      await largeText(page);
      await freezeClock(page);
      await page.goto(`${FLAGS}/?seed=sample&${q()}`);
      await expect(page.getByTestId('page-dashboard')).toBeVisible();
      if (mode === 'ios') await page.getByTestId('tab-scan').click();
      else await page.getByTestId('scan-fab').click();
      await expect(page.getByTestId('page-scan')).toBeVisible();
      await check(page, `large-${mode}-scan`);
      await page.getByTestId('scan-no-barcode').click();
      await page.getByTestId('no-barcode-item').click();
      await expect(page.getByTestId('add-name')).toBeVisible();
      await check(page, `large-${mode}-add-name`);
      await page.getByTestId('add-name').fill('Velas');
      await page.getByTestId('add-continue').click();
      await expect(page.getByTestId('cat-cat_tools_other')).toBeVisible();
      await check(page, `large-${mode}-add-category`);
      await page.getByTestId('cat-cat_tools_other').click();
      await page.getByTestId('no-expiry').click();
      await expect(page.getByTestId('qty-done')).toBeVisible();
      await check(page, `large-${mode}-add-quantity`, true);
      await page.getByTestId('qty-done').click();
      await page.getByTestId('loc-loc_pantry').click();
      await expect(page.getByTestId('add-saved')).toBeVisible();
      await check(page, `large-${mode}-add-saved`);
    });
  });
}
