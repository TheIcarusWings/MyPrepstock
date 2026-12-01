// SPDX-License-Identifier: GPL-3.0-only
// Add essentials end to end (docs/design/add-essentials.md E 14 "End to end") on the test-flag build
// with the go-bag fixture (`?seed=bag`, Portugal: 4 of 14 home lines met, the Go bag's kit 3 of 11)
// and the clock frozen, at 390×844 and 1440, offline: the Dashboard row → picker → a line → Saved →
// "Add another essential"; "Next on the list"; the bag's kit list; linking with Undo; search;
// the desktop dialog with the keyboard. Then the screenshots for the owner
// (tests/screenshots/add-essentials/: phone light and dark, desktop light, and a contact sheet).
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.
import { mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { devices, expect, test, type BrowserContext, type Page } from '@playwright/test';
import { freezeClock } from './clock';
import { findProblems } from './layout-check';
import { FLAGS, LOCAL_HOSTS } from './ports';

const SHOTS = 'tests/screenshots/add-essentials';
const BAG = 'seed=bag&fake=off';
const { defaultBrowserType: _browserType, ...PIXEL } = devices['Pixel 7'];
void _browserType;
const PHONE = {
  ...PIXEL,
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 1,
  isMobile: true,
  hasTouch: true,
};
const DESKTOP = {
  viewport: { width: 1440, height: 900 },
  deviceScaleFactor: 1,
  isMobile: false,
  hasTouch: false,
  userAgent:
    'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36',
};

function recordHosts(context: BrowserContext): Set<string> {
  const hosts = new Set<string>();
  context.on('request', (request) => {
    const url = new URL(request.url());
    if (['http:', 'https:', 'ws:', 'wss:'].includes(url.protocol)) hosts.add(url.host);
  });
  return hosts;
}

async function settle(page: Page): Promise<void> {
  await page.waitForTimeout(300);
  await page.waitForFunction(() =>
    document.getAnimations().every((a) => a.playState !== 'running'),
  );
  await page.evaluate(() => document.fonts.ready);
}

async function serviceWorkerReady(page: Page): Promise<void> {
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  if (!(await page.evaluate(() => navigator.serviceWorker.controller !== null))) {
    await page.reload();
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null, undefined, {
      timeout: 15_000,
    });
  }
}

async function open(page: Page, path: string, extra = ''): Promise<void> {
  await freezeClock(page);
  await page.goto(`${FLAGS}${path}${path.includes('?') ? '&' : '?'}${BAG}${extra}`);
}

/** Opens the app online, waits for the service worker, then cuts the network. */
async function openOffline(
  page: Page,
  context: BrowserContext,
  path: string,
  extra = '',
): Promise<void> {
  await open(page, path, extra);
  await expect(
    page.getByTestId(path.startsWith('/essentials') ? 'page-essentials' : 'page-dashboard'),
  ).toBeVisible();
  await serviceWorkerReady(page);
  await context.setOffline(true);
}

const picker = (page: Page) =>
  page.locator('[data-testid="page-essentials"]:not(.ion-page-hidden)');
const line = (page: Page, id: string) => picker(page).getByTestId(`es-line-${id}`);

/** Name → (no expiry) → quantity → place (or none for a bag) → Saved. */
async function addFromName(page: Page, place: string | null): Promise<void> {
  await expect(page.getByTestId('add-flow')).toHaveAttribute('data-step', 'name');
  await page.getByTestId('add-continue').click();
  await expect(page.getByTestId('add-flow')).toHaveAttribute('data-step', 'qty');
  await page.getByTestId('qty-done').click();
  if (place) await page.getByTestId(`loc-${place}`).click();
  await expect(page.getByTestId('add-saved')).toBeVisible();
}

for (const mode of ['ios', 'md'] as const) {
  test.describe(`phone ${mode}, 390×844, offline`, () => {
    test.use(PHONE);

    test('Dashboard row → picker → Whistle → Saved → Add another essential', async ({
      page,
      context,
    }) => {
      const hosts = recordHosts(context);
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await openOffline(page, context, '/tabs/dashboard', `&mode=${mode}`);

      const row = page.getByTestId('gap-essentials');
      await expect(row).toContainText('Add 10 missing essentials');
      await expect(row).toContainText('4 of 14');
      await row.click();
      await expect(picker(page).getByTestId('essentials-count')).toContainText('4 of 14 done');
      await expect(picker(page).getByTestId('essentials-count')).toContainText('10 still to add');
      await expect(line(page, 'whistle')).toHaveAttribute('data-state', 'missing');

      await line(page, 'whistle').getByRole('link').click();
      await expect(page.getByTestId('add-essential-title')).toHaveText('Add essential');
      await expect(page.getByTestId('add-name')).toHaveValue('Whistle');
      await page.getByTestId('add-continue').click();
      // No expiry for a whistle (E 16 Q4): straight to the quantity, which starts at what is needed.
      await expect(page.getByTestId('add-flow')).toHaveAttribute('data-step', 'qty');
      await expect(page.getByTestId('qty-value')).toHaveText('1');
      await page.getByTestId('qty-done').click();
      await page.getByTestId('loc-loc_pantry').click();
      await expect(page.getByTestId('saved-essential-title')).toHaveText('Whistle is done');
      await expect(page.getByTestId('saved-essential-count')).toHaveText(
        'Essentials 4 → 5 of 14. 9 still to add',
      );
      await page.getByTestId('saved-another').click();

      await expect(picker(page).getByTestId('essentials-count')).toContainText('5 of 14 done');
      await expect(
        picker(page).getByTestId('es-group-have').getByTestId('es-line-whistle'),
      ).toHaveAttribute('data-state', 'done');
      // Back from the picker does not return to Saved.
      await picker(page).getByTestId('essentials-back').click();
      await expect(page.getByTestId('page-dashboard')).toBeVisible();
      await expect(page.getByTestId('gap-essentials')).toContainText('Add 9 missing essentials');

      expect([...hosts].filter((h) => !LOCAL_HOSTS.has(h))).toEqual([]);
      expect(errors).toEqual([]);
    });
  });
}

test.describe('phone, 390×844', () => {
  test.use(PHONE);

  test('"Next on the list" adds two lines without the picker', async ({ page, context }) => {
    await openOffline(page, context, '/essentials', '&mode=ios');
    await line(page, 'contacts').getByRole('link').click();
    await addFromName(page, 'loc_pantry');
    await expect(page.getByTestId('saved-next')).toHaveText('Next on the list: Cash');
    await page.getByTestId('saved-next').click();
    await expect(page.getByTestId('add-name')).toHaveValue('Cash');
    await addFromName(page, 'loc_pantry');
    await expect(page.getByTestId('saved-essential-count')).toHaveText(
      'Essentials 5 → 6 of 14. 8 still to add',
    );
    await page.getByTestId('saved-done').click();
    const have = picker(page).getByTestId('es-group-have');
    await expect(have.getByTestId('es-line-contacts')).toBeVisible();
    await expect(have.getByTestId('es-line-cash')).toBeVisible();
  });

  test('from the bag: Add from the kit list → a line → no place step → both counts go up', async ({
    page,
    context,
  }) => {
    await openOffline(page, context, '/tabs/dashboard', '&mode=ios');
    await page.getByTestId('dashboard-scope').getByRole('radio', { name: 'Go bag' }).click();
    await expect(page.getByTestId('bag-kit-count')).toHaveText('3 of 11');
    await page.getByTestId('bag-kit-picker').click();
    await expect(picker(page)).toHaveAttribute('data-testid', 'page-essentials');
    await expect(picker(page).getByTestId('essentials-count')).toContainText('3 of 11 packed');
    await line(page, 'whistle').getByRole('link').click();
    await addFromName(page, null);
    await expect(page.getByTestId('saved-essential-count')).toHaveText('Go bag kit 3 → 4 of 11');
    await page.getByTestId('saved-done').click();
    await expect(picker(page).getByTestId('essentials-count')).toContainText('4 of 11 packed');
    await picker(page).getByTestId('essentials-back').click();
    await expect(page.getByTestId('bag-kit-count')).toHaveText('4 of 11');
    // The Go bag counts at home (G 3.4), so the home line is done too.
    await page.getByTestId('dashboard-scope').getByRole('radio', { name: 'At home' }).click();
    await expect(page.getByTestId('gap-essentials')).toContainText('5 of 14');
  });

  test('link: the "more" menu → Link an item I have → done → Undo → missing', async ({
    page,
    context,
  }) => {
    await openOffline(page, context, '/essentials', '&mode=ios');
    await picker(page).getByTestId('es-more-radio').click();
    await page.getByTestId('es-menu-link').click();
    const sheet = page.getByTestId('link-sheet');
    await expect(sheet).toContainText('Link an item to “Radio”');
    await sheet.getByRole('radio', { name: /Pilhas AA/ }).click();
    await sheet.getByTestId('link-confirm').click();
    await expect(line(page, 'radio')).toHaveAttribute('data-state', 'done');
    await expect(page.getByTestId('undo-toast')).toContainText('Linked Pilhas AA to Radio');
    await page.getByTestId('undo-toast').getByRole('button', { name: 'Undo' }).click();
    await expect(line(page, 'radio')).toHaveAttribute('data-state', 'missing');
  });

  test('"Scan its barcode" links that scan only: the Scan tab opened later scans plainly', async ({
    page,
    context,
  }) => {
    await openOffline(page, context, '/essentials', '&mode=ios');
    await picker(page).getByTestId('es-more-radio').click();
    await page.getByTestId('es-menu-scan').click();
    await expect(page.getByTestId('page-scan')).toBeVisible();
    const typeBarcode = async (barcode: string) => {
      await page.getByTestId('scan-manual').click();
      await page.getByLabel('Barcode number').fill(barcode);
      await page.getByRole('button', { name: 'Continue' }).click();
      await expect(page.getByTestId('page-add')).toBeVisible();
    };
    // From the line: the add is for Radio.
    await typeBarcode('96385074');
    await expect(page).toHaveURL(/\/add\?barcode=96385074.*essential=radio/);
    await page.getByTestId('nf-scan-again').click();
    await expect(page.getByTestId('page-scan')).toBeVisible();
    // Leave the scanner, then come back through the tab bar: Ionic reopens the tab at its last
    // address, which still names the line. A product scanned now is not for Radio.
    await page.getByTestId('tab-inventory').click();
    await expect(page.getByTestId('page-inventory')).toBeVisible();
    await page.getByTestId('tab-scan').click();
    await expect(page.getByTestId('page-scan')).toBeVisible();
    await typeBarcode('96385074');
    await expect(page).toHaveURL(/\/add\?barcode=96385074/);
    expect(page.url()).not.toContain('essential=');
  });

  test('a scan from the bag goes into the bag for that scan only: the Scan tab opened later does not', async ({
    page,
    context,
  }) => {
    await openOffline(page, context, '/essentials?location=loc_go_bag', '&mode=ios');
    await picker(page).getByTestId('es-else').click();
    await expect(page.getByTestId('page-scan')).toBeVisible();
    const typeBarcode = async (barcode: string) => {
      await page.getByTestId('scan-manual').click();
      await page.getByLabel('Barcode number').fill(barcode);
      await page.getByRole('button', { name: 'Continue' }).click();
      await expect(page.getByTestId('page-add')).toBeVisible();
    };
    // From the bag: the add is into the Go bag.
    await typeBarcode('96385074');
    await expect(page).toHaveURL(/\/add\?barcode=96385074.*location=loc_go_bag/);
    await page.getByTestId('nf-scan-again').click();
    await expect(page.getByTestId('page-scan')).toBeVisible();
    // Leave the scanner, then come back through the tab bar: Ionic reopens the tab at its last
    // address, which still names the bag. A product scanned now is not put into the bag.
    await page.getByTestId('tab-inventory').click();
    await expect(page.getByTestId('page-inventory')).toBeVisible();
    await page.getByTestId('tab-scan').click();
    await expect(page.getByTestId('page-scan')).toBeVisible();
    await typeBarcode('96385074');
    await expect(page).toHaveURL(/\/add\?barcode=96385074/);
    expect(page.url()).not.toContain('location=');
  });

  test('search "candles" → Add “candles” as a normal item → the name step shows it', async ({
    page,
    context,
  }) => {
    await openOffline(page, context, '/essentials', '&mode=ios');
    await picker(page).getByTestId('essentials-search').fill('candles');
    await expect(picker(page).getByTestId('es-no-match')).toHaveText(
      'Nothing on the checklist matches “candles”.',
    );
    await picker(page).getByTestId('es-add-normal').click();
    await expect(page.getByTestId('add-name')).toHaveValue('candles');
    await expect(page.getByTestId('add-essential-title')).toHaveCount(0);
  });

  test('the picker fits at 360 px in pt-PT and German', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 780 });
    for (const lang of ['pt-PT', 'de']) {
      await open(page, '/essentials', `&mode=ios&lang=${lang}`);
      await expect(picker(page).getByTestId('essentials')).toBeVisible();
      await settle(page);
      expect(
        (await page.evaluate(findProblems)).map((p) => `${lang} ${p.kind}: ${p.what} ${p.detail}`),
      ).toEqual([]);
    }
  });
});

test.describe('desktop, 1440', () => {
  test.use(DESKTOP);

  test('?dialog=essentials: arrows and Enter add a line in the same dialog; Esc closes', async ({
    page,
    context,
  }) => {
    await open(page, '/tabs/dashboard', '&dialog=essentials');
    const dialog = page.getByTestId('essentials-dialog');
    await expect(dialog).toBeVisible();
    await serviceWorkerReady(page);
    await context.setOffline(true);
    await expect(dialog.getByTestId('essentials-search')).toBeFocused();
    const list = dialog.getByRole('listbox');
    const first = list.getByRole('option').first();
    await expect(first).toHaveAttribute('aria-selected', 'true');
    await page.keyboard.press('ArrowDown');
    const second = list.getByRole('option').nth(1);
    await expect(second).toHaveAttribute('aria-selected', 'true');
    const id = ((await second.getAttribute('data-testid')) ?? '').replace('es-line-', '');
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('add-dialog')).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`add=item%7Cessential%3D${id}`));
    await expect(page.getByTestId('add-essential-title')).toBeVisible();
    await expect(page.getByTestId('essentials-dialog')).toHaveCount(0);
    // Opened again, Esc closes the picker.
    await page.goto(`${FLAGS}/tabs/dashboard?${BAG}&dialog=essentials`);
    await expect(page.getByTestId('essentials-dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('essentials-dialog')).toHaveCount(0);
  });
});

/* ------------------------------------------------------------------ screenshots for the owner */

test.describe('screenshots', () => {
  test.beforeAll(() => mkdirSync(SHOTS, { recursive: true }));

  const top = (page: Page, y = 0) =>
    page.evaluate(async (to) => {
      const content = [...document.querySelectorAll('ion-content')].find((c) =>
        c.closest('.ion-page:not(.ion-page-hidden)'),
      );
      const el = await (
        content as unknown as { getScrollElement?: () => Promise<HTMLElement> }
      )?.getScrollElement?.();
      el?.scrollTo(0, to);
    }, y);

  for (const theme of ['light', 'dark'] as const) {
    test(`phone ${theme}`, async ({ browser }) => {
      test.setTimeout(180_000);
      const context = await browser.newContext({ ...PHONE, colorScheme: theme });
      const page = await context.newPage();
      await page.addInitScript((t) => window.localStorage.setItem('mp.appearance', t), theme);
      const shot = async (name: string, fullPage = false) => {
        await settle(page);
        await page.screenshot({ path: `${SHOTS}/phone-${theme}-${name}.png`, fullPage });
      };
      await open(page, '/tabs/dashboard', '&mode=ios');
      await expect(page.getByTestId('gap-essentials')).toBeVisible();
      await top(page, 380);
      await shot('75-entry-dashboard');
      await page.getByTestId('gap-essentials').click();
      await expect(picker(page).getByTestId('essentials-count')).toBeVisible();
      await shot('80-picker');
      await top(page, 700);
      await shot('80-picker-lower');
      await top(page, 0);
      await picker(page).getByTestId('essentials-search').fill('contact');
      await shot('81-picker-search');
      await picker(page).getByTestId('essentials-search').fill('');
      await picker(page).getByTestId('es-more-radio').click();
      await page.getByTestId('es-menu-link').click();
      await expect(page.getByTestId('link-sheet')).toBeVisible();
      await shot('82-link');
      await page.keyboard.press('Escape');
      await line(page, 'clothes').getByRole('link').click();
      await expect(page.getByTestId('essential-card')).toBeVisible();
      await shot('83-add-name');
      await page.getByTestId('add-continue').click();
      await shot('84-add-quantity');
      await page.getByTestId('qty-done').click();
      await page.getByTestId('loc-loc_pantry').click();
      await expect(page.getByTestId('saved-essential')).toBeVisible();
      await shot('85-saved');
      await page.getByTestId('saved-done').click();
      await page.goto(`${FLAGS}/essentials?location=loc_go_bag&fake=off&mode=ios`);
      await expect(picker(page).getByTestId('es-bag-card')).toBeVisible();
      await shot('87-picker-bag');
      await page.goto(`${FLAGS}/essentials?fake=off&mode=md`);
      await expect(picker(page).getByTestId('essentials-count')).toBeVisible();
      await shot('88-picker-android');
      await page.goto(`${FLAGS}/essentials?fake=off&mode=ios&lang=pt-PT`);
      await expect(picker(page).getByTestId('essentials-count')).toBeVisible();
      await shot('89-picker-pt');
      await page.goto(`${FLAGS}/tabs/dashboard?fake=off&mode=ios&lang=en`);
      await page.getByRole('radio', { name: 'Go bag' }).click();
      await expect(page.getByTestId('bag-kit-picker')).toBeVisible();
      await page.getByTestId('bag-kit-picker').scrollIntoViewIfNeeded();
      await shot('78-entry-bag');
      await page.goto(`${FLAGS}/tabs/inventory?view=checklist&scope=home&fake=off&mode=ios`);
      await expect(page.getByTestId('inventory-checklist-card')).toBeVisible();
      await shot('77-entry-inventory');
      await page.goto(`${FLAGS}/tabs/scan?fake=off&mode=ios`);
      await page.getByTestId('scan-no-barcode').click();
      await expect(page.getByTestId('no-barcode-essential')).toBeVisible();
      await shot('76-entry-scan');
      await page.goto(`${FLAGS}/kit-review?fake=off&mode=ios`);
      await expect(page.getByTestId('kit-review-add-essentials')).toBeVisible();
      await page.getByTestId('kit-review-add-essentials').scrollIntoViewIfNeeded();
      await shot('79-entry-kit-review');
      await context.close();
    });
  }

  test('desktop light', async ({ browser }) => {
    const context = await browser.newContext({ ...DESKTOP, colorScheme: 'light' });
    const page = await context.newPage();
    await page.addInitScript(() => window.localStorage.setItem('mp.appearance', 'light'));
    await open(page, '/tabs/dashboard', '&dialog=essentials');
    await expect(page.getByTestId('essentials-dialog')).toBeVisible();
    await settle(page);
    await page.screenshot({ path: `${SHOTS}/desktop-light-90-dialog.png` });
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await settle(page);
    await page.screenshot({ path: `${SHOTS}/desktop-light-90-dialog-selected.png` });
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('add-essential-title')).toBeVisible();
    await settle(page);
    await page.screenshot({ path: `${SHOTS}/desktop-light-90-add.png` });
    await context.close();
  });

  test('contact sheet', async ({ browser }) => {
    const files = readdirSync(SHOTS)
      .filter((f) => f.endsWith('.png') && f !== 'contact-sheet.png')
      .sort();
    expect(files.length).toBeGreaterThanOrEqual(30);
    const tiles = files
      .map((f) => {
        const data = readFileSync(`${SHOTS}/${f}`).toString('base64');
        return `<figure><img src="data:image/png;base64,${data}"><figcaption>${f.replace('.png', '')}</figcaption></figure>`;
      })
      .join('');
    const page = await browser.newPage({
      viewport: { width: 2400, height: 800 },
      deviceScaleFactor: 1,
    });
    await page.setContent(
      `<style>body{margin:0;padding:24px;background:#d5ddd8;font:600 16px system-ui;display:grid;grid-template-columns:repeat(8,1fr);gap:20px;align-items:start}figure{margin:0}img{width:100%;display:block;border-radius:8px;box-shadow:0 2px 8px rgba(0,0,0,.2)}figcaption{padding:6px 2px}</style>${tiles}`,
    );
    await page.waitForFunction(() => [...document.images].every((i) => i.complete));
    await page.screenshot({ path: `${SHOTS}/contact-sheet.png`, fullPage: true });
    await page.close();
  });
});
