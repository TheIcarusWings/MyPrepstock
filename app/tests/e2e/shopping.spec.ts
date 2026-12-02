// SPDX-License-Identifier: GPL-3.0-only
// The shopping list end to end (docs/design/shopping-list.md SL 16 "UI and end to end") on the
// test-flag build with the sample household (`?seed=sample`, Appendix A, Portugal) and the clock
// frozen at its day, offline: the Dashboard row → the list built from the stock, an item of your own,
// ticking in the shop with the screen kept on, "Add what you bought" through the add flow to Saved
// with the expired batch removed and Undo, share as text and print; on the desktop at 1440 the
// sidebar item, key 4, the side pane, Copy and Print. Then the screenshots for the owner
// (tests/screenshots/shopping-list/: phone light and dark, desktop, pt-PT, and a contact sheet).
import { mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { devices, expect, test, type BrowserContext, type Page } from '@playwright/test';
import { freezeClock } from './clock';
import { FLAGS, LOCAL_HOSTS } from './ports';

const SHOTS = 'tests/screenshots/shopping-list';
const SAMPLE = 'seed=sample&fake=off';
const { defaultBrowserType: _browserType, ...PIXEL } = devices['Pixel 7'];
void _browserType;
// en-GB: dates as the design writes them ("24 Nov 2026", architecture 14.4).
const PHONE = { ...PIXEL, locale: 'en-GB', viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true };
const DESKTOP = {
  locale: 'en-GB',
  viewport: { width: 1440, height: 900 },
  deviceScaleFactor: 1,
  isMobile: false,
  hasTouch: false,
  userAgent: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36',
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
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'));
  await page.evaluate(() => document.fonts.ready);
}

async function serviceWorkerReady(page: Page): Promise<void> {
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  if (!(await page.evaluate(() => navigator.serviceWorker.controller !== null))) {
    await page.reload();
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null, undefined, { timeout: 15_000 });
  }
}

/** No share sheet in this browser: "Share as text" copies, and "Print" downloads the PDF. */
async function noShareSheet(page: Page): Promise<void> {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'share', { value: undefined, configurable: true });
  });
}

async function open(page: Page, path: string, extra = ''): Promise<void> {
  await freezeClock(page);
  await page.goto(`${FLAGS}${path}${path.includes('?') ? '&' : '?'}${SAMPLE}${extra}`);
}

const visible = (page: Page, testId: string) => page.locator(`[data-testid="${testId}"]:visible`).first();
const list = (page: Page) => visible(page, 'shopping');

/** Through the add flow's remaining steps to Saved (known product: found, expiry, amount, place). */
async function finishAdd(page: Page, place: string): Promise<void> {
  const flow = visible(page, 'add-flow');
  for (let i = 0; i < 10; i += 1) {
    if (await flow.getByTestId('add-saved').isVisible()) return;
    for (const id of ['found-next', 'chk-looks-right', 'quick-plus24', 'qty-done', `loc-${place}`]) {
      const el = flow.getByTestId(id);
      if (await el.isVisible()) {
        await el.click();
        break;
      }
    }
    await page.waitForTimeout(150);
  }
  await expect(flow.getByTestId('add-saved')).toBeVisible();
}

test.describe('phone, 390×844, offline', () => {
  test.use(PHONE);

  test('the list from the sample household, an own item, the shop with ticks, add what you bought with Undo, share and print', async ({
    page,
    context,
  }) => {
    test.setTimeout(180_000);
    const hosts = recordHosts(context);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: FLAGS });
    await noShareSheet(page);
    await open(page, '/tabs/dashboard', '&mode=ios');
    await expect(visible(page, 'page-dashboard')).toBeVisible();
    await serviceWorkerReady(page);
    await context.setOffline(true);

    // Dashboard row (SL 4 entry 1, artboard 129).
    const row = visible(page, 'dashboard-shopping');
    await expect(row).toContainText('11 to buy: 2 gaps, 4 to replace, 5 essentials');
    await row.click();

    // The list (artboard 133).
    await expect(list(page)).toBeVisible();
    await expect(visible(page, 'shopping-count')).toHaveText('11 to buy · follows your stock');
    await expect(visible(page, 'line-water_home')).toContainText('Água mineral 1.5 L');
    await expect(visible(page, 'line-water_home')).toContainText('12bottles');
    await expect(visible(page, 'line-food_home')).toContainText('Arroz agulha 1 kg');
    await expect(visible(page, 'line-rep_p_paracetamol')).toContainText('Expired 24 days ago');

    // An item of your own (artboard 135).
    await visible(page, 'shopping-add').click();
    const sheet = page.getByRole('dialog', { name: 'Add to the list' });
    await sheet.getByTestId('add-item-name').fill('Sacos do lixo 50 L');
    await sheet.getByTestId('add-item-submit').click();
    await expect(sheet).toHaveCount(0);
    await expect(visible(page, 'section-yours')).toContainText('Sacos do lixo 50 L');
    await expect(visible(page, 'shopping-count')).toHaveText('12 to buy · follows your stock');

    // In the shop (artboard 136): big rows that are the tick; the meter; the screen kept on where the
    // browser has the Wake Lock API (headless Chromium may not: then nothing is said).
    await visible(page, 'shop-start').click();
    await expect(visible(page, 'shop-left')).toHaveText('12 left');
    await page.getByRole('checkbox', { name: 'Água mineral 1.5 L, 12 bottles' }).click();
    await page.getByRole('checkbox', { name: 'Paracetamol 500 mg, 20 tablets' }).click();
    await expect(visible(page, 'shop-progress')).toHaveText('2 of 12 in the basket');
    await expect(visible(page, 'shop-basket').getByRole('checkbox', { name: 'Água mineral 1.5 L, 12 bottles' })).toHaveAttribute('aria-checked', 'true');
    // Ticks and the mode survive a reload.
    await page.reload();
    await expect(visible(page, 'shop-progress')).toHaveText('2 of 12 in the basket');
    await visible(page, 'shop-finish').click();

    // Add what you bought (artboard 137) → the add flow for each line → Saved (artboard 138).
    await expect(visible(page, 'bought-queue')).toBeVisible();
    await expect(visible(page, 'queue-water_home')).toContainText('Asks the expiry date');
    await expect(visible(page, 'queue-rep_p_paracetamol')).toContainText('Asks the date, removes the expired batch');
    await visible(page, 'bought-start').click();
    // The known product's sheet first ("Yes, add more"), then the steps with "1 of 2" in the title.
    await visible(page, 'found-next').click();
    await expect(visible(page, 'add-shopping-position')).toHaveText('1 of 2');
    await finishAdd(page, 'loc_garage');
    const saved = visible(page, 'add-saved');
    await expect(saved.getByTestId('saved-line')).toContainText('12 bottles');
    await expect(visible(page, 'saved-shopping')).toHaveText('Off your shopping list.');
    await visible(page, 'saved-shopping-next').click();
    await visible(page, 'found-next').click();
    await expect(visible(page, 'add-shopping-position')).toHaveText('2 of 2');
    await finishAdd(page, 'loc_bathroom');
    await expect(visible(page, 'saved-shopping')).toContainText('The batch that expired on 31 Oct 2026 was taken out of your stock.');
    const toast = visible(page, 'undo-toast');
    await expect(toast).toContainText('Removed 20 tablets (expired)');
    await toast.hover();
    await toast.getByRole('button', { name: 'Undo' }).click();
    await expect(toast).toHaveCount(0);
    await visible(page, 'saved-shopping-later').click();

    // The lines left the list; water is met now; the expired Paracetamol is back in stock, so its
    // replacement closed by the 20 added (SL 5.2) and only the Undo's restore remains on Expiring.
    await expect(list(page)).toBeVisible();
    await expect(visible(page, 'line-water_home')).toHaveCount(0);
    await expect(visible(page, 'line-rep_p_paracetamol')).toHaveCount(0);
    await expect(visible(page, 'shopping-count')).toHaveText('10 to buy · follows your stock');

    // Share as text: no share sheet here, so it is copied (SL 10).
    await visible(page, 'shopping-share').click();
    const share = page.getByRole('dialog', { name: 'Share or print' });
    await expect(share.getByTestId('share-preview')).toContainText('Shopping list, 24 Nov 2026');
    await share.getByTestId('share-text').click();
    await expect(visible(page, 'undo-toast')).toContainText('Copied');
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    expect(copied).toMatch(/^Shopping list, 24 Nov 2026\n\nFOOD\n- 2 × Arroz agulha 1 kg\n/);
    expect(copied).toContain('TOOLS & OTHER\n');
    expect(copied).toContain('- Sacos do lixo 50 L');

    // Print: the A4 PDF, made on the device.
    await visible(page, 'shopping-share').click();
    const download = page.waitForEvent('download');
    await page.getByRole('dialog', { name: 'Share or print' }).getByTestId('share-print').click();
    const file = await download;
    expect(file.suggestedFilename()).toBe('MyPrepstock-shopping-2026-11-24.pdf');
    expect(readFileSync(await file.path()).subarray(0, 5).toString('latin1')).toBe('%PDF-');

    // The Dashboard gap card no longer asks for water.
    await visible(page, 'shopping-back').click();
    await expect(visible(page, 'page-dashboard')).toBeVisible();
    await expect(visible(page, 'gap-water')).toHaveCount(0);

    expect([...hosts].filter((h) => !LOCAL_HOSTS.has(h))).toEqual([]);
    expect(errors).toEqual([]);
  });

  test('a line\'s pack sizes and Not this trip with Undo; Android layout', async ({ page, context }) => {
    await open(page, '/shopping', '&mode=md');
    await expect(list(page)).toBeVisible();
    await serviceWorkerReady(page);
    await context.setOffline(true);
    await visible(page, 'open-water_home').click();
    const sheet = page.getByRole('dialog', { name: 'Water to buy' });
    await expect(sheet.getByRole('radio')).toHaveCount(4);
    await sheet.getByTestId('pack-p_agua5').click();
    await expect(visible(page, 'line-water_home')).toContainText('4bottles');
    await sheet.getByTestId('line-not-this-trip').click();
    const toast = visible(page, 'undo-toast');
    await expect(toast).toContainText('left out this trip');
    await toast.hover();
    await toast.getByRole('button', { name: 'Undo' }).click();
    await expect(visible(page, 'section-reach')).toContainText('Água 5 L (garrafão)');
  });
});

test.describe('desktop, 1440', () => {
  test.use(DESKTOP);

  test('sidebar item and key 4, the side pane, a tick, Copy as text and Print', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: FLAGS });
    await noShareSheet(page);
    await open(page, '/tabs/dashboard');
    await expect(visible(page, 'page-dashboard')).toBeVisible();
    await serviceWorkerReady(page);
    await context.setOffline(true);
    await expect(page.getByTestId('side-shopping')).toBeVisible();
    await page.keyboard.press('4');
    await expect(page).toHaveURL(/\/tabs\/shopping/);
    await expect(page.getByTestId('side-shopping')).toHaveAttribute('aria-current', 'page');
    await expect(visible(page, 'shopping-table')).toBeVisible();
    await visible(page, 'open-water_home').click();
    const pane = visible(page, 'detail-pane');
    await expect(pane.getByTestId('pane-heading')).toHaveText('Water to buy');
    await expect(pane.getByRole('radio').first()).toHaveAttribute('aria-checked', 'true');
    await page.getByRole('checkbox', { name: 'Arroz agulha 1 kg, 2 packs' }).click();
    await expect(visible(page, 'section-basket')).toBeVisible();
    await expect(visible(page, 'shopping-bought')).toHaveText('Add what I bought (1)');
    await visible(page, 'shopping-copy').click();
    await expect(visible(page, 'undo-toast')).toContainText('Copied');
    expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('WATER\n- 12 × Água mineral 1.5 L');
    await page.locator('body').click({ position: { x: 700, y: 20 } });
    const download = page.waitForEvent('download');
    await page.keyboard.press('p');
    expect((await download).suggestedFilename()).toBe('MyPrepstock-shopping-2026-11-24.pdf');
    await page.keyboard.press('a');
    await expect(page.getByRole('dialog', { name: 'Add to the list' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog', { name: 'Add to the list' })).toHaveCount(0);
  });
});

/* ------------------------------------------------------------------ screenshots for the owner */

test.describe('screenshots', () => {
  test.beforeAll(() => mkdirSync(SHOTS, { recursive: true }));

  for (const scheme of ['light', 'dark'] as const) {
    test(`phone ${scheme}`, async ({ browser }) => {
      test.setTimeout(120_000);
      const context = await browser.newContext({ ...PHONE, colorScheme: scheme });
      const page = await context.newPage();
      await page.addInitScript((s) => window.localStorage.setItem('mp.appearance', s), scheme);
      const shot = async (name: string, full = false) => {
        await settle(page);
        await page.screenshot({ path: `${SHOTS}/phone-${scheme}-${name}.png`, fullPage: full });
      };
      await open(page, '/tabs/dashboard', '&mode=ios');
      await expect(visible(page, 'dashboard-shopping')).toBeVisible();
      await visible(page, 'dashboard-shopping').scrollIntoViewIfNeeded();
      await shot('129-dashboard-row');
      await page.goto(`${FLAGS}/shopping?fake=off&mode=ios`);
      await expect(list(page)).toBeVisible();
      await shot('133-list');
      await visible(page, 'open-water_home').click();
      await expect(page.getByRole('dialog', { name: 'Water to buy' })).toBeVisible();
      await shot('134-line-buy-as');
      await page.keyboard.press('Escape');
      await visible(page, 'shopping-add').click();
      await page.getByTestId('add-item-name').fill('pilhas');
      await shot('135-add-item');
      await page.keyboard.press('Escape');
      await visible(page, 'shopping-share').click();
      await expect(page.getByRole('dialog', { name: 'Share or print' })).toBeVisible();
      await shot('139-share');
      await page.keyboard.press('Escape');
      await visible(page, 'shop-start').click();
      await page.getByRole('checkbox', { name: 'Água mineral 1.5 L, 12 bottles' }).click();
      await page.getByRole('checkbox', { name: 'Paracetamol 500 mg, 20 tablets' }).click();
      await expect(visible(page, 'shop-progress')).toHaveText('2 of 11 in the basket');
      await shot('136-shop-mode');
      await visible(page, 'shop-finish').click();
      await expect(visible(page, 'bought-queue')).toBeVisible();
      await shot('137-bought');
      await visible(page, 'queue-rep_p_paracetamol').locator('button').first().click();
      await finishAdd(page, 'loc_bathroom');
      await expect(visible(page, 'undo-toast')).toBeVisible();
      await visible(page, 'undo-toast').hover();
      await shot('138-bought-saved');
      await page.goto(`${FLAGS}/tabs/expiring?fake=off&mode=ios`);
      await expect(visible(page, 'page-expiring')).toBeVisible();
      await shot('130-entry-expiring');
      await page.goto(`${FLAGS}/shopping?fake=off&mode=md`);
      await expect(list(page)).toBeVisible();
      await shot('143-list-android');
      await page.goto(`${FLAGS}/essentials?fake=off&mode=ios`);
      await expect(visible(page, 'page-essentials')).toBeVisible();
      await shot('132-entry-essentials');
      await context.close();
    });
  }

  test('phone pt-PT', async ({ browser }) => {
    const context = await browser.newContext({ ...PHONE, colorScheme: 'light' });
    const page = await context.newPage();
    await page.addInitScript(() => window.localStorage.setItem('mp.appearance', 'light'));
    await open(page, '/shopping', '&mode=ios&lang=pt-PT');
    await expect(list(page)).toBeVisible();
    await expect(visible(page, 'shopping-count')).toHaveText('11 por comprar · acompanha o seu stock');
    await settle(page);
    await page.screenshot({ path: `${SHOTS}/phone-pt-PT-144-list.png` });
    await page.screenshot({ path: `${SHOTS}/phone-pt-PT-144-list-full.png`, fullPage: true });
    await context.close();
  });

  test('desktop light', async ({ browser }) => {
    const context = await browser.newContext({ ...DESKTOP, colorScheme: 'light' });
    const page = await context.newPage();
    await page.addInitScript(() => window.localStorage.setItem('mp.appearance', 'light'));
    await open(page, '/tabs/shopping', '&line=water_home');
    await expect(visible(page, 'detail-pane')).toBeVisible();
    await settle(page);
    await page.screenshot({ path: `${SHOTS}/desktop-light-145-list.png` });
    await context.close();
  });

  test('contact sheet', async ({ browser }) => {
    const files = readdirSync(SHOTS)
      .filter((f) => f.endsWith('.png') && f !== 'contact-sheet.png')
      .sort();
    expect(files.length).toBeGreaterThanOrEqual(20);
    const tiles = files
      .map((f) => {
        const data = readFileSync(`${SHOTS}/${f}`).toString('base64');
        return `<figure><img src="data:image/png;base64,${data}"><figcaption>${f.replace('.png', '')}</figcaption></figure>`;
      })
      .join('');
    const page = await browser.newPage({ viewport: { width: 2400, height: 800 }, deviceScaleFactor: 1 });
    await page.setContent(
      `<style>body{margin:0;padding:24px;background:#d5ddd8;font:600 16px system-ui;display:grid;grid-template-columns:repeat(8,1fr);gap:20px;align-items:start}figure{margin:0}img{width:100%;display:block;border-radius:8px;box-shadow:0 2px 8px rgba(0,0,0,.2)}figcaption{padding:6px 2px}</style>${tiles}`,
    );
    await page.waitForFunction(() => [...document.images].every((i) => i.complete));
    await page.screenshot({ path: `${SHOTS}/contact-sheet.png`, fullPage: true });
    await page.close();
  });
});
