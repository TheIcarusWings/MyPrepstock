// SPDX-License-Identifier: GPL-3.0-only
// "Read from label" end to end (docs/design/label-check.md §4, ADR-0009) on the test-flag build with
// the real reader: tesseract.js and its files from this origin, downloaded on first use. The camera
// is the test-flag stub (`?fake=labelCamera`), which hands over a synthetic label photo
// (tests/fixtures/labels/, scripts/gen-label-fixtures.mjs) instead of a camera frame. At 390×844
// and 1440: a clean read filled into the check card, the first-use download then offline reuse,
// could-not-read leading to typing, an offline first use that explains itself, and no request
// leaving the origin (never jsDelivr). Then the review screenshots for the owner
// (tests/screenshots/label-ocr/: phone and desktop, light and dark, pt-PT, a contact sheet).
import { mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { devices, expect, test, type BrowserContext, type Page } from '@playwright/test';
import { freezeClock } from './clock';
import { FLAGS, LOCAL_HOSTS } from './ports';

const SHOTS = 'tests/screenshots/label-ocr';
const FLAGS_Q = 'seed=sample&fake=off,labelCamera';
const { defaultBrowserType: _browserType, ...PIXEL } = devices['Pixel 7'];
void _browserType;
const PHONE = { ...PIXEL, locale: 'en-GB', viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true };
const DESKTOP = {
  locale: 'en-GB',
  viewport: { width: 1440, height: 900 },
  deviceScaleFactor: 1,
  isMobile: false,
  hasTouch: false,
  userAgent: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36',
};

const photo = (name: string) => `data:image/png;base64,${readFileSync(`tests/fixtures/labels/${name}.png`).toString('base64')}`;

interface Requests {
  hosts: Set<string>;
  urls: string[];
}

function record(context: BrowserContext): Requests {
  const out: Requests = { hosts: new Set(), urls: [] };
  context.on('request', (request) => {
    const url = new URL(request.url());
    if (['http:', 'https:', 'ws:', 'wss:'].includes(url.protocol)) {
      out.hosts.add(url.host);
      out.urls.push(url.href);
    }
  });
  return out;
}

/** Nothing left this origin; the engine and its data came from /ocr/ here (never a CDN). */
function expectOwnOrigin(requests: Requests, engineLoaded = true): void {
  expect([...requests.hosts].filter((h) => !LOCAL_HOSTS.has(h))).toEqual([]);
  expect(requests.urls.filter((u) => /jsdelivr|unpkg|cdn\./i.test(u))).toEqual([]);
  if (engineLoaded) {
    const engine = requests.urls.filter((u) => /\/ocr\/engine-[^/]+\/(worker\.min\.js|tesseract-core)/.test(u));
    expect(engine.length).toBeGreaterThan(0);
    for (const u of engine) expect(LOCAL_HOSTS.has(new URL(u).host)).toBe(true);
  }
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

async function open(page: Page, label: string, path = '/tabs/dashboard', extra = '&mode=ios'): Promise<void> {
  await page.addInitScript((url) => {
    (window as unknown as { __mpFakeLabelPhoto: string }).__mpFakeLabelPhoto = url;
  }, photo(label));
  await freezeClock(page);
  await page.goto(`${FLAGS}${path}?${FLAGS_Q}${extra}`);
}

/** Changes the photo the camera stub hands over (the next shutter). */
async function usePhoto(page: Page, label: string): Promise<void> {
  await page.evaluate((url) => {
    (window as unknown as { __mpFakeLabelPhoto: string }).__mpFakeLabelPhoto = url;
  }, photo(label));
}

const visible = (page: Page, testId: string) => page.locator(`[data-testid="${testId}"]:visible`).first();

/** Phone: an item with no barcode, named, in Food: the empty check step (artboard 49). */
async function emptyCheckPhone(page: Page, name = 'Arroz agulha'): Promise<void> {
  await visible(page, 'tab-scan').click();
  await visible(page, 'scan-no-barcode').click();
  await page.getByRole('button', { name: 'An item' }).click();
  await visible(page, 'add-name').fill(name);
  await visible(page, 'add-continue').click();
  await visible(page, 'cat-cat_food').click();
  await expect(page.getByRole('heading', { name: 'What does the label say?' })).toBeVisible();
}

/** Desktop: the same in the add dialog. */
async function emptyCheckDesktop(page: Page, name = 'Arroz agulha'): Promise<void> {
  await page.getByTestId('side-add').click();
  await expect(page.getByTestId('desktop-scan-step')).toBeVisible();
  await page.getByTestId('desktop-add-item').click();
  await visible(page, 'add-name').fill(name);
  await visible(page, 'add-continue').click();
  await visible(page, 'cat-cat_food').click();
  await expect(page.getByRole('heading', { name: 'What does the label say?' })).toBeVisible();
}

const sheet = (page: Page) => page.getByTestId('read-label-sheet');

/** First use: the size is shown before anything is downloaded, then the progress, then the camera. */
async function downloadFirst(page: Page): Promise<void> {
  await expect(sheet(page).getByTestId('read-download')).toBeVisible();
  await expect(sheet(page).getByRole('heading', { name: 'One download, then it works offline' })).toBeVisible();
  await expect(sheet(page).getByTestId('read-download-size')).toHaveText(/^\d+\.\d MB$/);
  await expect(sheet(page).getByTestId('read-download-start')).toHaveText(/^Download \d+\.\d MB$/);
  await sheet(page).getByTestId('read-download-start').click();
  await expect(sheet(page).getByTestId('read-capture')).toBeVisible({ timeout: 60_000 });
}

async function shoot(page: Page): Promise<void> {
  const shutter = sheet(page).getByTestId('read-shutter');
  await expect(shutter).toBeEnabled();
  await shutter.click();
}

/* ------------------------------------------------------------------ phone */

test.describe('phone, 390×844', () => {
  test.use(PHONE);

  test('first use: the size first, then the download; a clean read fills the check card; offline it reads again', async ({ page, context }) => {
    test.setTimeout(240_000);
    const requests = record(context);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await open(page, 'label-en-rice');
    await expect(visible(page, 'page-dashboard')).toBeVisible();
    await serviceWorkerReady(page);

    await emptyCheckPhone(page);
    // §3.5: "Read from label" is the primary action of an empty card.
    await visible(page, 'read-label').click();
    await downloadFirst(page);

    // Capture (artboard 51): frame guide, one instruction, tips, privacy line.
    await expect(sheet(page).getByText('Fit the nutrition table in the frame')).toBeVisible();
    await expect(sheet(page).getByText('Read on this phone. The photo is not saved and never leaves it.')).toBeVisible();
    await shoot(page);

    // The result (artboard 52): both values, read clearly, lettered on the photo.
    const result = sheet(page).getByTestId('read-result');
    await expect(result).toBeVisible({ timeout: 30_000 });
    await expect(result.getByRole('heading', { name: 'Here is what was read' })).toBeVisible();
    await expect(sheet(page).getByTestId('read-row-energy')).toContainText('351 kcal per 100 g');
    await expect(sheet(page).getByTestId('read-row-energy')).toContainText('Read clearly · matches 1,490 kJ');
    await expect(sheet(page).getByTestId('read-row-size')).toContainText('1 kg');
    await expect(sheet(page).getByTestId('read-sum')).toHaveText('Counts as 3,510 kcal each');
    await expect(result.getByRole('img', { name: /^Your photo of the label\. Marked A: 351 kcal per 100 g\. Marked B: 1 kg\.$/ })).toBeVisible();
    await sheet(page).getByTestId('read-use').click();

    // Back on the card with the label as the source; the rules ran (no flag) and the step is ready.
    await expect(sheet(page)).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Does this match the pack?' })).toBeVisible();
    await expect(visible(page, 'chk-size')).toContainText('1 kgRead from the label');
    await expect(visible(page, 'energy-row')).toContainText('351 kcal per 100 gRead from the label');
    await expect(visible(page, 'chk-result')).toHaveText('Counts as 3,510 kcal each');
    await expect(page.locator('[data-testid^="chk-flag-"]:visible')).toHaveCount(0);

    // Offline from here: the data and the reader are on this phone now (no download screen).
    await context.setOffline(true);
    await usePhoto(page, 'label-pt-beans');
    await visible(page, 'read-label').click();
    await expect(sheet(page).getByTestId('read-capture')).toBeVisible({ timeout: 20_000 });
    await shoot(page);
    await expect(sheet(page).getByTestId('read-result')).toBeVisible({ timeout: 30_000 });
    await expect(sheet(page).getByTestId('read-row-energy')).toContainText('98 kcal per 100 g');
    await expect(sheet(page).getByTestId('read-row-energy')).toContainText('was 351 kcal per 100 g');
    await expect(sheet(page).getByTestId('read-row-size')).toContainText('400 g');
    // A correction on the result: the user's value wins, and it is theirs.
    await sheet(page).getByTestId('read-row-size').click();
    await sheet(page).getByTestId('read-input-size').fill('410 g');
    await sheet(page).getByTestId('read-done-size').click();
    await expect(sheet(page).getByTestId('read-row-size')).toContainText('Corrected by you');
    await sheet(page).getByTestId('read-use').click();
    await expect(visible(page, 'chk-size')).toContainText('410 gTyped by you');
    await expect(visible(page, 'energy-row')).toContainText('98 kcal per 100 gRead from the label');
    await visible(page, 'chk-looks-right').click();
    await visible(page, 'no-expiry').click();
    await visible(page, 'qty-done').click();
    await visible(page, 'loc-loc_pantry').click();
    await expect(visible(page, 'saved-cover')).toContainText('Food cover');

    expectOwnOrigin(requests);
    expect(errors).toEqual([]);
  });

  test('could not read leads to typing, and the photo is gone', async ({ page, context }) => {
    test.setTimeout(240_000);
    const requests = record(context);
    await open(page, 'label-blank');
    await expect(visible(page, 'page-dashboard')).toBeVisible();
    await serviceWorkerReady(page);
    await emptyCheckPhone(page, 'Bolachas');
    await visible(page, 'read-label').click();
    await downloadFirst(page);
    await shoot(page);

    // Artboard 53: nothing found, nothing changed, the photo already deleted.
    const failed = sheet(page).getByTestId('read-failed');
    await expect(failed).toBeVisible({ timeout: 30_000 });
    await expect(failed.getByRole('heading', { name: 'The label could not be read' })).toBeVisible();
    await expect(failed).toContainText('Nothing was changed, and the photo is already deleted.');
    await expect(sheet(page).locator('img[src^="blob:"]')).toHaveCount(0);
    // Another alphabet is offered (Cyrillic would need its own data).
    await failed.getByTestId('read-other-script').click();
    await expect(sheet(page).getByTestId('read-script')).toBeVisible();
    await sheet(page).getByTestId('read-back').click();

    await sheet(page).getByTestId('read-type').click();
    await expect(sheet(page)).toHaveCount(0);
    // "Type it instead" opens the size field of the card.
    await expect(visible(page, 'chk-edit-size')).toBeVisible();
    await visible(page, 'chk-input-size').fill('200 g');
    await visible(page, 'chk-done-size').click();
    await expect(visible(page, 'chk-size')).toContainText('200 gTyped by you');
    expectOwnOrigin(requests);
  });

  test('offline at first use: the check step says why and offers typing; the download screen says it too', async ({ page, context }) => {
    test.setTimeout(180_000);
    const requests = record(context);
    await open(page, 'label-en-rice');
    await expect(visible(page, 'page-dashboard')).toBeVisible();
    await serviceWorkerReady(page);
    await emptyCheckPhone(page);

    // The reader was never loaded and nothing is cached: offline, the card explains in place.
    await context.setOffline(true);
    await visible(page, 'read-label').click();
    const unavailable = visible(page, 'read-label-unavailable');
    await expect(unavailable).toBeVisible({ timeout: 20_000 });
    await expect(unavailable).toContainText('Reading labels needs a one-time download, and this phone is offline.');
    await unavailable.getByTestId('read-label-type').click();
    await expect(visible(page, 'chk-edit-size')).toBeVisible();
    await visible(page, 'chk-input-size').fill('1 kg');
    await visible(page, 'chk-done-size').click();

    // Online, the screen opens and shows the size; "Not now" (close). Offline again later, the
    // download screen itself says that it needs a connection once, and offers typing.
    await context.setOffline(false);
    await visible(page, 'read-label').click();
    await expect(sheet(page).getByTestId('read-download')).toBeVisible({ timeout: 20_000 });
    await sheet(page).getByTestId('read-close').click();
    await expect(sheet(page)).toHaveCount(0);
    await context.setOffline(true);
    await visible(page, 'read-label').click();
    await expect(sheet(page).getByRole('heading', { name: 'Needs internet once' })).toBeVisible({ timeout: 20_000 });
    await expect(sheet(page).getByTestId('read-download-start')).toHaveCount(0);
    await sheet(page).getByTestId('read-type').click();
    await expect(visible(page, 'chk-edit-energy')).toBeVisible();
    expectOwnOrigin(requests, false);
  });
});

/* ------------------------------------------------------------------ desktop */

test.describe('desktop, 1440', () => {
  test.use(DESKTOP);

  test('in the add dialog: download, a clean read into the card, offline reuse, no request off this origin', async ({ page, context }) => {
    test.setTimeout(240_000);
    const requests = record(context);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await open(page, 'label-en-rice', '/tabs/inventory', '');
    await expect(page.getByTestId('inventory-table')).toBeVisible();
    await serviceWorkerReady(page);

    await emptyCheckDesktop(page);
    await visible(page, 'read-label').click();
    await downloadFirst(page);
    // The desktop has no camera of its own here: the stub stands in; "choose a photo" is present.
    await expect(sheet(page).getByTestId('read-pick')).toBeVisible();
    await shoot(page);
    await expect(sheet(page).getByTestId('read-result')).toBeVisible({ timeout: 30_000 });
    await expect(sheet(page).getByTestId('read-row-energy')).toContainText('351 kcal per 100 g');
    await sheet(page).getByTestId('read-use').click();
    await expect(visible(page, 'chk-size')).toContainText('1 kgRead from the label');

    // Offline: a picked photo is read too (the file picker path of a desktop without a camera).
    await context.setOffline(true);
    await visible(page, 'read-label').click();
    await expect(sheet(page).getByTestId('read-capture')).toBeVisible({ timeout: 20_000 });
    await sheet(page).getByTestId('read-file').setInputFiles('tests/fixtures/labels/label-pt-beans.png');
    await expect(sheet(page).getByTestId('read-result')).toBeVisible({ timeout: 30_000 });
    await expect(sheet(page).getByTestId('read-row-size')).toContainText('400 g');
    await page.keyboard.press('Escape');
    await expect(sheet(page)).toHaveCount(0);
    // Closing changes nothing.
    await expect(visible(page, 'chk-size')).toContainText('1 kgRead from the label');

    expectOwnOrigin(requests);
    expect(errors).toEqual([]);
  });
});

/* ------------------------------------------------------------------ screenshots */

test.describe('screenshots', () => {
  test.beforeAll(() => mkdirSync(SHOTS, { recursive: true }));

  for (const theme of ['light', 'dark'] as const) {
    test(`phone ${theme}`, async ({ browser }) => {
      test.setTimeout(240_000);
      const context = await browser.newContext({ ...PHONE, colorScheme: theme });
      const page = await context.newPage();
      await page.addInitScript((t) => window.localStorage.setItem('mp.appearance', t), theme);
      await open(page, 'label-pt-beans-photo');
      await expect(visible(page, 'page-dashboard')).toBeVisible();
      await serviceWorkerReady(page);
      const shot = async (name: string) => {
        await settle(page);
        await page.screenshot({ path: `${SHOTS}/phone-${theme}-${name}.png` });
      };
      await emptyCheckPhone(page, 'Feijão vermelho');
      await shot('1-check-empty');
      await visible(page, 'read-label').click();
      await expect(sheet(page).getByTestId('read-download')).toBeVisible();
      await shot('2-download');
      await sheet(page).getByTestId('read-download-start').click();
      await expect(sheet(page).getByTestId('read-capture')).toBeVisible({ timeout: 60_000 });
      await expect(sheet(page).getByTestId('read-shutter')).toBeEnabled();
      await shot('3-capture');
      await shoot(page);
      await expect(sheet(page).getByTestId('read-result')).toBeVisible({ timeout: 30_000 });
      await shot('4-result');
      await sheet(page).getByTestId('read-use').click();
      await expect(page.getByRole('heading', { name: 'Does this match the pack?' })).toBeVisible();
      await shot('5-check-filled');
      await usePhoto(page, 'label-blank');
      await visible(page, 'read-label').click();
      await shoot(page);
      await expect(sheet(page).getByTestId('read-failed')).toBeVisible({ timeout: 30_000 });
      await shot('6-could-not-read');
      await context.setOffline(true);
      await sheet(page).getByTestId('read-close').click();
      await context.close();
    });

    test(`desktop ${theme}`, async ({ browser }) => {
      test.setTimeout(240_000);
      const context = await browser.newContext({ ...DESKTOP, colorScheme: theme });
      const page = await context.newPage();
      await page.addInitScript((t) => window.localStorage.setItem('mp.appearance', t), theme);
      await open(page, 'label-en-rice-photo', '/tabs/inventory', '');
      await expect(page.getByTestId('inventory-table')).toBeVisible();
      await serviceWorkerReady(page);
      const shot = async (name: string) => {
        await settle(page);
        await page.screenshot({ path: `${SHOTS}/desktop-${theme}-${name}.png` });
      };
      await emptyCheckDesktop(page);
      await visible(page, 'read-label').click();
      await expect(sheet(page).getByTestId('read-download')).toBeVisible();
      await shot('1-download');
      await sheet(page).getByTestId('read-download-start').click();
      await expect(sheet(page).getByTestId('read-shutter')).toBeEnabled({ timeout: 60_000 });
      await shot('2-capture');
      await shoot(page);
      await expect(sheet(page).getByTestId('read-result')).toBeVisible({ timeout: 30_000 });
      await shot('3-result');
      await context.close();
    });
  }

  test('phone pt-PT', async ({ browser }) => {
    test.setTimeout(240_000);
    const context = await browser.newContext({ ...PHONE, locale: 'pt-PT' });
    const page = await context.newPage();
    await page.addInitScript(() => window.localStorage.setItem('mp.appearance', 'light'));
    await open(page, 'label-pt-beans-photo', '/tabs/dashboard', '&mode=ios&lang=pt-PT');
    await expect(visible(page, 'page-dashboard')).toBeVisible();
    await serviceWorkerReady(page);
    const shot = async (name: string) => {
      await settle(page);
      await page.screenshot({ path: `${SHOTS}/phone-pt-PT-${name}.png` });
    };
    await visible(page, 'tab-scan').click();
    await visible(page, 'scan-no-barcode').click();
    await page.getByRole('button', { name: 'Um artigo' }).click();
    await visible(page, 'add-name').fill('Feijão vermelho');
    await visible(page, 'add-continue').click();
    await visible(page, 'cat-cat_food').click();
    await visible(page, 'read-label').click();
    await expect(sheet(page).getByTestId('read-download')).toBeVisible();
    await shot('1-download');
    await sheet(page).getByTestId('read-download-start').click();
    await expect(sheet(page).getByTestId('read-shutter')).toBeEnabled({ timeout: 60_000 });
    await shoot(page);
    await expect(sheet(page).getByTestId('read-result')).toBeVisible({ timeout: 30_000 });
    await expect(sheet(page).getByTestId('read-row-energy')).toContainText('98 kcal por 100 g');
    await shot('2-result');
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
      `<style>body{margin:0;padding:24px;background:#d5ddd8;font:600 16px system-ui;display:grid;grid-template-columns:repeat(6,1fr);gap:20px;align-items:start}figure{margin:0}img{width:100%;display:block;border-radius:8px;box-shadow:0 2px 8px rgba(0,0,0,.2)}figcaption{padding:6px 2px}</style>${tiles}`,
    );
    await page.waitForFunction(() => [...document.images].every((i) => i.complete));
    await page.screenshot({ path: `${SHOTS}/contact-sheet.png`, fullPage: true });
    await page.close();
  });
});
