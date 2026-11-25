// SPDX-License-Identifier: GPL-3.0-only
// Layout overflow check (docs/architecture.md 14.5, T31). On the test-flag build, every main screen
// is rendered at 360×800 in
//   - the en-XA pseudo-locale (`?pseudo=1`: every string about 40% longer, accented, bracketed),
//     in both Ionic modes, and
//   - a placeholder locale (`?lang=de`: the German files, still English copies until T32),
// and fails when the page scrolls sideways, an element sticks out of the viewport, or text is cut
// by its container. Screenshots go to tests/screenshots/t31/.
import { expect, test, type Page } from '@playwright/test';
import { freezeClock } from './clock';
import { FLAGS } from './ports';

const SHOTS = 'tests/screenshots/t31';

test.use({ viewport: { width: 360, height: 800 }, deviceScaleFactor: 1 });

interface Problem {
  kind: 'page-scroll' | 'outside' | 'clipped' | 'spills';
  what: string;
  detail: string;
}

/**
 * Runs in the page. Looks at every visible element of the shown screen (and open sheets):
 * - the document must not scroll horizontally;
 * - no element may reach past the viewport's left or right edge, unless it sits in a container that
 *   scrolls sideways on purpose;
 * - an element that clips its overflow (`overflow: hidden | clip`, or an ellipsis) must not have text
 *   wider or taller than its box, and no element's own text may spill out of its box.
 */
function findProblems(): Problem[] {
  const problems: Problem[] = [];
  const vw = document.documentElement.clientWidth;
  if (document.documentElement.scrollWidth > vw + 1) {
    problems.push({
      kind: 'page-scroll',
      what: 'document',
      detail: `${document.documentElement.scrollWidth} > ${vw}`,
    });
  }
  const describe = (el: Element) => {
    const id = el.closest('[data-testid]')?.getAttribute('data-testid') ?? '';
    const cls = typeof el.className === 'string' ? el.className.split(' ')[0] : '';
    const text = (el.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 60);
    return `${el.tagName.toLowerCase()}${cls ? `.${cls}` : ''}${id ? ` in [${id}]` : ''} "${text}"`;
  };
  const scrollsSideways = (el: Element) => {
    for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) {
      const o = getComputedStyle(a).overflowX;
      if ((o === 'auto' || o === 'scroll') && a.scrollWidth > a.clientWidth + 1) return true;
    }
    return false;
  };
  const visible = (el: Element) =>
    el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) &&
    !el.closest('.ion-page-hidden, [aria-hidden="true"], .ion-page-invisible');
  const hasOwnText = (el: Element) =>
    Array.from(el.childNodes).some(
      (n) => n.nodeType === Node.TEXT_NODE && /\S/.test(n.textContent ?? ''),
    );

  for (const el of Array.from(document.body.querySelectorAll('*'))) {
    if (!(el instanceof HTMLElement) || !visible(el)) continue;
    const style = getComputedStyle(el);
    const rect = el.getBoundingClientRect();
    if (rect.width < 2 || rect.height < 2) continue; // visually hidden helpers
    if (style.position === 'absolute' && style.clip !== 'auto') continue;
    if (style.clipPath !== 'none') continue;
    if ((rect.right > vw + 1 || rect.left < -1) && !scrollsSideways(el) && hasOwnText(el)) {
      problems.push({
        kind: 'outside',
        what: describe(el),
        detail: `x ${Math.round(rect.left)}…${Math.round(rect.right)} of ${vw}`,
      });
    }
    const clipsX =
      ['hidden', 'clip'].includes(style.overflowX) || style.textOverflow === 'ellipsis';
    const clipsY = ['hidden', 'clip'].includes(style.overflowY);
    // Text that sticks out of its own box (and so over its neighbours) is a break too.
    if (
      !clipsX &&
      style.display !== 'inline' &&
      hasOwnText(el) &&
      el.clientWidth > 0 &&
      el.scrollWidth > el.clientWidth + 1
    ) {
      problems.push({
        kind: 'spills',
        what: describe(el),
        detail: `scrollWidth ${el.scrollWidth} > ${el.clientWidth}`,
      });
    }
    if (!clipsX && !clipsY) continue;
    if (!(el.textContent ?? '').trim()) continue;
    if (el.closest('ion-content') === el) continue;
    const wide = clipsX && el.scrollWidth > el.clientWidth + 1;
    const tall = clipsY && el.scrollHeight > el.clientHeight + 2;
    if ((wide || tall) && el.clientWidth > 0 && el.clientHeight > 0) {
      problems.push({
        kind: 'clipped',
        what: describe(el),
        detail: `${wide ? `scrollWidth ${el.scrollWidth} > ${el.clientWidth}` : ''}${
          tall ? ` scrollHeight ${el.scrollHeight} > ${el.clientHeight}` : ''
        }`.trim(),
      });
    }
  }
  return problems;
}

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
