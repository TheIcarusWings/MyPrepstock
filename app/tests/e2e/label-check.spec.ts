// SPDX-License-Identifier: GPL-3.0-only
// The label check and batches with several dates end to end (docs/design/label-check.md §10 "End to
// end"; canvas rows "Add flow: check and read the label" and "Batches and dates") on the test-flag
// build with the sample household (`?seed=sample`), the Open Food Facts fixtures of the fake
// transport (`?fake=off`: services/off/fixtures.fake.ts) and the clock frozen, at 390×844 and 1440,
// offline once the barcodes are cached: the check card clean and flagged, the owner's products, a
// correction remembered on rescan, several dates in one add, use from another batch with Undo, an
// edit that joins two batches with Undo, the Inventory dates indicator and the "Not checked yet"
// filter; then the review screenshots for the owner (tests/screenshots/label-check/, phone and
// desktop, light and dark, and a contact sheet).
import { mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { devices, expect, test, type BrowserContext, type Page } from '@playwright/test';
import { freezeClock } from './clock';
import { findProblems } from './layout-check';
import { FLAGS, LOCAL_HOSTS } from './ports';

const SHOTS = 'tests/screenshots/label-check';
const SAMPLE = 'seed=sample&fake=off';
const WATER_PACK = '5601045399991';
const TOSTAS = '5601312178866';
const NOT_ON_OFF = '5601312109990';
const { defaultBrowserType: _browserType, ...PIXEL } = devices['Pixel 7'];
void _browserType;
// An English (UK) device: dates read "24 Nov 2026" (docs/architecture.md 14.4).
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

async function openSample(page: Page, path = '/tabs/dashboard', extra = ''): Promise<void> {
  await freezeClock(page);
  await page.goto(`${FLAGS}${path}?${SAMPLE}${extra}`);
}

const visible = (page: Page, testId: string) => page.locator(`[data-testid="${testId}"]:visible`).first();

/** Phone: Scan tab, manual barcode entry (a bad check digit is used anyway). */
async function scanPhone(page: Page, barcode: string): Promise<void> {
  await visible(page, 'tab-scan').click();
  await expect(visible(page, 'page-scan')).toBeVisible();
  await visible(page, 'scan-manual').click();
  await page.getByLabel('Barcode number').fill(barcode);
  await page.getByRole('button', { name: 'Continue' }).click();
  const anyway = page.getByRole('button', { name: 'Use it anyway' });
  if (await anyway.isVisible().catch(() => false)) await anyway.click();
  await expect(visible(page, 'add-flow')).toBeVisible();
}

/** Desktop: the add dialog's barcode field. */
async function scanDesktop(page: Page, barcode: string): Promise<void> {
  await page.getByTestId('side-add').click();
  await expect(page.getByTestId('desktop-scan-step')).toBeVisible();
  await page.getByTestId('desktop-barcode').fill(barcode);
  await page.getByTestId('desktop-barcode').press('Enter');
  const anyway = page.getByTestId('desktop-use-anyway');
  if (await anyway.isVisible().catch(() => false)) await anyway.click();
  await expect(visible(page, 'add-flow')).toBeVisible();
}

const step = (page: Page) => visible(page, 'add-flow').getAttribute('data-step');

async function pickMonth(page: Page, year: number, month: string): Promise<void> {
  for (let i = 0; i < 4 && (await visible(page, 'year').textContent()) !== String(year); i++) {
    await page.getByRole('button', { name: 'Next year' }).click();
  }
  await expect(visible(page, 'year')).toHaveText(String(year));
  await visible(page, `month-${month}`).click();
}

async function setQuantity(page: Page, n: number): Promise<void> {
  const qty = visible(page, 'qty-value');
  for (let i = 0; i < 40; i++) {
    const value = Number(await qty.textContent());
    if (value === n) return;
    await visible(page, value < n ? 'qty-plus' : 'qty-minus').click();
  }
  await expect(qty).toHaveText(String(n));
}

/** Tombstones a product in IndexedDB, as a backup restored without it would leave it. */
async function forgetProduct(page: Page, barcode: string): Promise<void> {
  await page.evaluate(async (code) => {
    await new Promise<void>((resolve, reject) => {
      const open = indexedDB.open('myprepstock');
      open.onsuccess = () => {
        const db = open.result;
        const tx = db.transaction(['products', 'batches'], 'readwrite');
        const now = new Date().toISOString();
        const products = tx.objectStore('products');
        const batches = tx.objectStore('batches');
        products.index('barcode').getAll(code).onsuccess = (e) => {
          for (const p of (e.target as IDBRequest<Array<Record<string, unknown>>>).result) {
            products.put({ ...p, deletedAt: now, updatedAt: now });
            batches.index('productId').getAll(p.id as string).onsuccess = (b) => {
              for (const row of (b.target as IDBRequest<Array<Record<string, unknown>>>).result)
                batches.put({ ...row, quantity: 0, deletedAt: now, updatedAt: now });
            };
          }
        };
        tx.oncomplete = () => {
          db.close();
          resolve();
        };
        tx.onerror = () => reject(tx.error);
      };
      open.onerror = () => reject(open.error);
    });
  }, barcode);
}

const offHost = (hosts: Set<string>) => [...hosts].filter((h) => !LOCAL_HOSTS.has(h));

/** Phone: the filter sheet opens at 80 %; scroll its content to the switches before tapping. */
async function tapNotChecked(page: Page): Promise<void> {
  const sheet = visible(page, 'filter-sheet');
  await expect(sheet).toBeVisible();
  await settle(page);
  await sheet.evaluate(async (el) => {
    const content = el.querySelector('ion-content') as unknown as { scrollToBottom?: (ms: number) => Promise<void> } | null;
    await content?.scrollToBottom?.(0);
  });
  await settle(page);
  await sheet.getByTestId('filter-not-checked').click();
}

/* ------------------------------------------------------------------ phone */

test.describe('phone, 390×844', () => {
  test.use(PHONE);

  test('check card flagged (a 6-bottle pack), "single ones" pre-selects 6, the correction is remembered on rescan', async ({ page, context }) => {
    test.setTimeout(180_000);
    const hosts = recordHosts(context);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await openSample(page, '/tabs/dashboard', '&mode=ios');
    await expect(visible(page, 'page-dashboard')).toBeVisible();
    await serviceWorkerReady(page);

    // Found in Open Food Facts (the fake transport answers; nothing leaves localhost).
    await scanPhone(page, WATER_PACK);
    await expect(visible(page, 'add-sheet')).toContainText('Found in Open Food Facts');
    await visible(page, 'found-next').click();

    // The check (artboard 48): the pack of 6, the listing text, two fixes; no "Looks right".
    await expect(page.getByRole('heading', { name: 'Does this match the pack?' })).toBeVisible();
    const flag = page.getByRole('group', { name: 'This looks like a pack of 6' });
    await expect(flag).toContainText('9 L is the whole pack; each one is 1.5 L.');
    await expect(visible(page, 'chk-size')).toContainText('From Open Food Facts · listed as “6 x 1,5 l”');
    await expect(visible(page, 'chk-looks-right')).toHaveCount(0);
    await flag.getByRole('button', { name: 'Single ones · 1.5 L each' }).click();

    // The fix answers the step; the quantity step pre-selects the pack size (owner decision 8).
    await expect(page.getByRole('heading', { name: 'When does it expire?' })).toBeVisible();
    await visible(page, 'quick-plus12').click();
    await expect(visible(page, 'qty-value')).toHaveText('6');
    await expect(page.locator('[data-testid^="pack-"]:visible').first()).toHaveText('6');
    await visible(page, 'qty-done').click();
    await visible(page, 'loc-loc_pantry').click();
    await expect(visible(page, 'add-saved')).toBeVisible();
    await expect(visible(page, 'saved-cover')).toContainText('Water cover');
    await visible(page, 'saved-done').click();

    // From here on, offline: the barcode is in the scan cache and the correction on the phone.
    await context.setOffline(true);

    // A rescan while the product is live: it is known, already checked, no check step.
    await scanPhone(page, WATER_PACK);
    await expect(visible(page, 'add-sheet')).toContainText('Recognised from this phone');
    await expect(visible(page, 'found-check-details')).toBeVisible();
    await visible(page, 'found-next').click();
    await expect.poll(() => step(page)).toBe('exp');
    await visible(page, 'add-start-over').click();

    // The product is gone (a restored backup without it): the correction still answers the scan.
    await forgetProduct(page, WATER_PACK);
    // Without `seed`: the database stays as it is (offline, from the service worker).
    await page.goto(`${FLAGS}/tabs/dashboard?fake=off&mode=ios`);
    await expect(visible(page, 'page-dashboard')).toBeVisible();
    await scanPhone(page, WATER_PACK);
    const correction = visible(page, 'found-correction');
    await expect(correction).toContainText('Using your correction');
    await expect(correction).toContainText('1.5 L each');
    await expect(correction).toContainText('You checked this on 24 Nov 2026. Open Food Facts lists 9 L.');
    await visible(page, 'found-next').click();
    await expect.poll(() => step(page)).toBe('exp');
    // "Check details" reopens the card with the user's numbers.
    await visible(page, 'summary-chips').getByText('Água mineral natural').click();
    await visible(page, 'found-check-details').click();
    await expect(visible(page, 'chk-size')).toContainText('1.5 LTyped by you');
    await expect(visible(page, 'chk-result')).toContainText('Counts as 1.5 L each');

    expect(offHost(hosts)).toEqual([]);
    expect(errors).toEqual([]);
  });

  // One lookup per test: with the clock frozen, the Open Food Facts rate limiter (1 s between
  // requests) would hold a second lookup in the same page past the add flow's 4 s deadline.
  test('the owner’s product not on Open Food Facts: 490 g and 59 kcal per 100 g, typed, raise nothing', async ({ page, context }) => {
    test.setTimeout(150_000);
    const hosts = recordHosts(context);
    await openSample(page, '/tabs/dashboard', '&mode=ios');
    await serviceWorkerReady(page);

    // 5601312109990: no entry, so the numbers are typed; 490 g and 59 kcal per 100 g raise nothing.
    await scanPhone(page, NOT_ON_OFF);
    await expect(visible(page, 'nf-title')).toHaveText('We don’t know this product yet');
    await visible(page, 'nf-name-it').click();
    await visible(page, 'add-name').fill('Feijão vermelho');
    await visible(page, 'add-continue').click();
    await visible(page, 'cat-cat_food').click();
    await expect(page.getByRole('heading', { name: 'What does the label say?' })).toBeVisible();
    await expect(page.getByRole('group', { name: 'No size yet' })).toBeVisible();
    await visible(page, 'chk-size').click();
    await visible(page, 'chk-input-size').fill('490 g');
    await visible(page, 'chk-done-size').click();
    await expect(page.getByRole('group', { name: 'No energy yet' })).toBeVisible();
    await visible(page, 'energy-row').click();
    await visible(page, 'chk-input-energy').fill('59');
    await expect(visible(page, 'chk-edit-energy')).toContainText('59 × 490 g ÷ 100 = 289 kcal each');
    await visible(page, 'chk-done-energy').click();
    await expect(page.getByRole('heading', { name: 'Does this match the pack?' })).toBeVisible();
    await expect(visible(page, 'chk-result')).toHaveText('Counts as 289 kcal each');
    await expect(page.locator('[data-testid^="chk-flag-"]:visible')).toHaveCount(0);
    await visible(page, 'chk-looks-right').click();
    await visible(page, 'no-expiry').click();
    await visible(page, 'qty-done').click();
    await visible(page, 'loc-loc_pantry').click();
    await expect(visible(page, 'saved-cover')).toContainText('Food cover');
    await visible(page, 'saved-done').click();
    expect(offHost(hosts)).toEqual([]);
  });

  test('the owner’s "Tostas de trigo": Open Food Facts has no size and no nutrition, and Skip never blocks', async ({ page, context }) => {
    test.setTimeout(150_000);
    const hosts = recordHosts(context);
    await openSample(page, '/tabs/dashboard', '&mode=ios');
    await serviceWorkerReady(page);

    // 5601312178866: found, but with no size and no energy: the card opens empty.
    await scanPhone(page, TOSTAS);
    await expect(visible(page, 'add-sheet')).toContainText('Tostas de trigo');
    await visible(page, 'found-next').click();
    await expect(page.getByRole('heading', { name: 'What does the label say?' })).toBeVisible();
    await expect(visible(page, 'chk-size')).toContainText('Not set');
    await expect(visible(page, 'chk-result')).toHaveText('Not counted in food cover yet');
    // Flags never block: Skip for now saves it as not counted.
    await visible(page, 'chk-skip').click();
    await visible(page, 'no-expiry').click();
    await visible(page, 'qty-done').click();
    await visible(page, 'loc-loc_pantry').click();
    await expect(visible(page, 'saved-cover')).toHaveText('Not counted in food cover yet');
    expect(offHost(hosts)).toEqual([]);
  });

  test('clean check, several dates in one add, the dates indicator, use from another batch and an edit that joins, with Undo', async ({ page, context }) => {
    test.setTimeout(240_000);
    const hosts = recordHosts(context);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await openSample(page, '/tabs/inventory/p_atum', '&mode=ios');
    await expect(visible(page, 'item-content')).toBeVisible();
    await serviceWorkerReady(page);
    await context.setOffline(true);

    // The item screen: sources, "Not checked yet", the plain Open Food Facts link only with a barcode.
    await expect(visible(page, 'not-checked')).toHaveText('Not checked yet');
    await expect(visible(page, 'chk-size')).toContainText('120 gTyped on this phone');
    await expect(visible(page, 'label-fix-on-off')).toHaveCount(0);

    // Add batch → the check, clean (artboard 47): "Looks right".
    await visible(page, 'add-batch').click();
    await visible(page, 'found-next').click();
    await expect(page.getByRole('heading', { name: 'Does this match the pack?' })).toBeVisible();
    await expect(visible(page, 'chk-result')).toHaveText('Counts as 230 kcal each');
    await visible(page, 'chk-looks-right').click();

    // Several dates (artboards 59, 60): 4 × Mar 2028, then 2 × Jun 2028.
    await pickMonth(page, 2028, '03');
    await setQuantity(page, 4);
    await visible(page, 'qty-add-date').click();
    await expect(page.getByRole('heading', { name: 'When do the others expire?' })).toBeVisible();
    await pickMonth(page, 2028, '06');
    await expect(page.getByRole('heading', { name: 'How many expire in Jun 2028?' })).toBeVisible();
    await setQuantity(page, 2);
    await expect(visible(page, 'this-add-total')).toHaveText('6 cans · 2 dates');
    await expect(visible(page, 'summary-chips')).toContainText('4 × Mar 2028');
    await expect(visible(page, 'qty-done')).toHaveText('Done · add 6 cans');
    await visible(page, 'qty-done').click();
    await visible(page, 'loc-loc_pantry').click();
    await expect(visible(page, 'saved-split-header')).toHaveText('6 cans of Atum em azeite 120 g, in 2 batches');
    await expect(page.locator('[data-testid="saved-split-line"]:visible')).toHaveCount(2);
    await expect(page.locator('[data-testid="saved-split-line"]:visible').first()).toContainText('Mar 2028 · 4 cans');
    await visible(page, 'saved-done').click();

    // Item screen: checked now; three dates.
    await expect(visible(page, 'label-foot')).toHaveText('Checked by you on 24 Nov 2026');
    await expect(page.getByText('Batches · 3 dates').locator('visible=true')).toBeVisible();

    // "Use from another batch" (artboard 62) with Undo.
    await visible(page, 'use-from-another').click();
    const sheet = visible(page, 'use-from-sheet');
    await sheet.getByRole('radio').nth(1).click();
    await expect(sheet.getByTestId('use-from-older')).toContainText('The Mar 2028 cans in the Pantry stay in stock.');
    await sheet.getByTestId('use-from-confirm').click();
    const toast = visible(page, 'undo-toast');
    await expect(toast).toContainText('Used 1 can from the Jun 2028 batch');
    await expect(page.locator('[data-testid="batch-meta"]:visible').nth(1)).toContainText('1 can');
    await toast.getByRole('button', { name: 'Undo' }).click();
    await expect(page.locator('[data-testid="batch-meta"]:visible').nth(1)).toContainText('2 cans');

    // "Use" on a batch row with Undo.
    await page.locator('[data-testid="batch-use-one"]:visible').nth(2).click();
    await expect(visible(page, 'undo-toast')).toContainText('Used 1 can from the Sep 2029 batch');
    await visible(page, 'undo-toast').getByRole('button', { name: 'Undo' }).click();
    await expect(page.locator('[data-testid="batch-meta"]:visible').nth(2)).toContainText('10 cans');

    // Edit the Jun 2028 batch into Mar 2028: preview, "Save and join", Undo (artboard 63).
    await page.locator('[data-testid="batch-row"]:visible').nth(1).click();
    const form = visible(page, 'batch-sheet');
    await form.getByLabel('Month').fill('2028-03');
    await expect(form.getByTestId('batch-was')).toHaveText('Was Jun 2028.');
    await expect(form.getByTestId('batch-join-preview')).toContainText('The Pantry already has a Mar 2028 batch of 4 cans.');
    await expect(form.getByTestId('batch-save')).toHaveText('Save and join · 6 cans');
    await form.getByTestId('batch-save').click();
    await expect(visible(page, 'undo-toast')).toContainText('Joined into your Pantry batch (Mar 2028)');
    await expect(page.getByText('Batches · 2 dates').locator('visible=true')).toBeVisible();
    await visible(page, 'undo-toast').getByRole('button', { name: 'Undo' }).click();
    await expect(page.getByText('Batches · 3 dates').locator('visible=true')).toBeVisible();

    // Inventory: "3 dates · first Mar 2028" and the "Not checked yet" filter.
    await visible(page, 'item-back').click();
    const atum = page.locator('[data-testid="inventory-row"][data-product-id="p_atum"]:visible');
    await expect(atum.getByTestId('row-dates')).toContainText('3 dates · first Mar 2028');
    await visible(page, 'filter-button').click();
    await tapNotChecked(page);
    await expect(visible(page, 'filter-not-checked')).toHaveAttribute('aria-checked', 'true');
    await visible(page, 'filter-done').click();
    await expect(page.locator('[data-testid="inventory-row"][data-product-id="p_agua15"]:visible')).toBeVisible();
    await expect(atum).toHaveCount(0);
    await expect(page.locator('[data-testid="inventory-row"][data-product-id="p_paracetamol"]:visible')).toHaveCount(0);
    await settle(page);
    expect((await page.evaluate(findProblems)).map((p) => `${p.kind}: ${p.what} ${p.detail}`)).toEqual([]);

    expect(offHost(hosts)).toEqual([]);
    expect(errors).toEqual([]);
  });
});

/* ------------------------------------------------------------------ desktop */

test.describe('desktop, 1440', () => {
  test.use(DESKTOP);

  test('the check in the add dialog, several dates, the expiry column, the filter, use and join with Undo in the pane', async ({ page, context }) => {
    test.setTimeout(240_000);
    const hosts = recordHosts(context);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await openSample(page, '/tabs/inventory');
    await expect(page.getByTestId('inventory-table')).toBeVisible();
    await serviceWorkerReady(page);

    // The flagged card in the dialog.
    await scanDesktop(page, WATER_PACK);
    await visible(page, 'found-next').click();
    await expect(page.getByRole('group', { name: 'This looks like a pack of 6' })).toBeVisible();
    await page.getByRole('button', { name: 'Whole packs · 9 L each' }).click();
    await expect(page.getByRole('heading', { name: 'When does it expire?' })).toBeVisible();
    await visible(page, 'no-expiry').click();
    await visible(page, 'qty-done').click();
    await visible(page, 'loc-loc_garage').click();
    await expect(visible(page, 'add-saved')).toBeVisible();
    await visible(page, 'saved-done').click();
    await context.setOffline(true);

    // The expiry column: "2 dates · first Mar 2027" under the badge.
    const agua = page.locator('[data-testid="inventory-row"][data-product-id="p_agua15"]');
    await expect(agua.getByTestId('row-dates')).toContainText('2 dates · first Mar 2027');

    // The pane: the check card, the use sheet with Undo, the edit that joins with Undo.
    await agua.click();
    await expect(page.getByTestId('pane-heading')).toHaveText('Água mineral 1.5 L');
    const pane = page.getByTestId('detail-pane');
    await expect(pane.getByTestId('not-checked')).toBeVisible();
    await expect(pane.getByTestId('chk-size')).toContainText('1.5 LFrom Open Food Facts');
    await pane.getByTestId('label-looks-right').click();
    await expect(pane.getByTestId('label-foot')).toHaveText('Checked by you on 24 Nov 2026');

    await pane.getByTestId('use-from-another').click();
    const sheet = page.getByTestId('use-from-sheet');
    await sheet.getByRole('radio').nth(1).click();
    await sheet.getByTestId('use-from-confirm').click();
    await expect(page.getByTestId('undo-toast')).toContainText('Used 1 bottle from the Nov 2027 batch');
    await page.getByTestId('undo-toast').getByRole('button', { name: 'Undo' }).click();
    await expect(pane.getByTestId('batch-meta').nth(1)).toContainText('12 bottles');

    await pane.getByTestId('batch-row').first().click();
    const form = page.getByTestId('batch-sheet');
    await form.getByLabel('Month').fill('2027-11');
    await form.getByLabel('Location').selectOption('loc_garage');
    await expect(form.getByTestId('batch-save')).toHaveText('Save and join · 18 bottles');
    await form.getByTestId('batch-save').click();
    await expect(page.getByTestId('undo-toast')).toContainText('Joined into your Garage batch (Nov 2027)');
    await expect(agua.getByTestId('row-dates')).toHaveCount(0);
    await page.getByTestId('undo-toast').getByRole('button', { name: 'Undo' }).click();
    await expect(agua.getByTestId('row-dates')).toContainText('2 dates · first Mar 2027');

    // Several dates from the pane's "Add batch" (the check was answered: not asked again).
    await pane.getByTestId('add-batch').click();
    await visible(page, 'found-next').click();
    await expect.poll(() => step(page)).toBe('exp');
    await pickMonth(page, 2028, '01');
    await visible(page, 'qty-add-date').click();
    await pickMonth(page, 2028, '02');
    await visible(page, 'qty-done').click();
    await expect(visible(page, 'saved-split-header')).toContainText('in 2 batches');
    await visible(page, 'saved-done').click();
    await expect(agua.getByTestId('row-dates')).toContainText('4 dates · first Mar 2027');

    // The filter popover: "Not checked yet".
    await page.getByTestId('filter-button').click();
    await page.getByTestId('filter-not-checked').check();
    await page.keyboard.press('Escape');
    await expect(agua).toHaveCount(0);
    await expect(page.locator('[data-testid="inventory-row"][data-product-id="p_atum"]')).toBeVisible();
    await settle(page);
    expect((await page.evaluate(findProblems)).map((p) => `${p.kind}: ${p.what} ${p.detail}`)).toEqual([]);

    expect(offHost(hosts)).toEqual([]);
    expect(errors).toEqual([]);
  });
});

/* ------------------------------------------------------------------ screenshots for the owner */

test.describe('screenshots', () => {
  test.beforeAll(() => mkdirSync(SHOTS, { recursive: true }));

  for (const theme of ['light', 'dark'] as const) {
    test(`phone ${theme}`, async ({ browser }) => {
      test.setTimeout(180_000);
      const context = await browser.newContext({ ...PHONE, colorScheme: theme });
      const page = await context.newPage();
      await page.addInitScript((t) => window.localStorage.setItem('mp.appearance', t), theme);
      await openSample(page, '/tabs/dashboard', '&mode=ios');
      await expect(visible(page, 'page-dashboard')).toBeVisible();
      const shot = async (name: string, fullPage = false) => {
        await settle(page);
        await page.screenshot({ path: `${SHOTS}/phone-${theme}-${name}.png`, fullPage });
      };

      await scanPhone(page, WATER_PACK);
      await shot('01-found');
      await visible(page, 'found-next').click();
      await expect(page.getByRole('group', { name: 'This looks like a pack of 6' })).toBeVisible();
      await shot('02-check-flagged');
      await page.getByRole('button', { name: 'Single ones · 1.5 L each' }).click();
      await visible(page, 'quick-plus12').click();
      await shot('03-quantity-pack-preselected');
      await visible(page, 'add-start-over').click();

      // By hand (one lookup per page, see above): the empty card of a product with no match.
      await visible(page, 'tab-scan').click();
      await visible(page, 'scan-no-barcode').click();
      await page.getByRole('button', { name: 'An item' }).click();
      await visible(page, 'add-name').fill('Feijão vermelho');
      await visible(page, 'add-continue').click();
      await visible(page, 'cat-cat_food').click();
      await shot('04-check-empty');
      await visible(page, 'chk-size').click();
      await visible(page, 'chk-input-size').fill('490 g');
      await visible(page, 'chk-done-size').click();
      await visible(page, 'energy-row').click();
      await visible(page, 'chk-input-energy').fill('59');
      await shot('05-check-inline-edit');
      await visible(page, 'chk-done-energy').click();
      await shot('06-check-clean');
      await visible(page, 'add-start-over').click();

      await page.goto(`${FLAGS}/tabs/inventory/p_atum?${SAMPLE}&mode=ios`);
      await expect(visible(page, 'item-content')).toBeVisible();
      await visible(page, 'add-batch').click();
      await visible(page, 'found-next').click();
      await visible(page, 'chk-looks-right').click();
      await pickMonth(page, 2028, '03');
      await setQuantity(page, 4);
      await visible(page, 'qty-add-date').click();
      await pickMonth(page, 2028, '06');
      await setQuantity(page, 2);
      await shot('07-several-dates');
      await visible(page, 'qty-done').click();
      await visible(page, 'loc-loc_pantry').click();
      await expect(visible(page, 'saved-split-header')).toBeVisible();
      await shot('08-saved-two-batches');
      await visible(page, 'saved-done').click();
      await expect(visible(page, 'label-foot')).toBeVisible();
      await shot('09-item-batches-by-date', true);
      await visible(page, 'use-from-another').click();
      await visible(page, 'use-from-sheet').getByRole('radio').nth(1).click();
      await shot('10-use-from-another');
      await visible(page, 'use-from-sheet').getByText('Cancel').click();
      await page.locator('[data-testid="batch-row"]:visible').nth(1).click();
      await visible(page, 'batch-sheet').getByLabel('Month').fill('2028-03');
      await expect(visible(page, 'batch-join-preview')).toBeVisible();
      await shot('11-edit-batch-join');
      await visible(page, 'batch-sheet').getByText('Cancel').click();

      await page.goto(`${FLAGS}/tabs/inventory/p_agua15?${SAMPLE}&mode=ios`);
      await expect(visible(page, 'label-section')).toBeVisible();
      await shot('12-item-details-sources', true);
      // Opened directly: the back transition can be caught mid-slide under the frozen clock.
      await page.goto(`${FLAGS}/tabs/inventory?${SAMPLE}&mode=ios`);
      await expect(visible(page, 'row-dates').first()).toBeVisible();
      await shot('13-inventory-dates');
      await visible(page, 'filter-button').click();
      await tapNotChecked(page);
      await shot('14-filter-not-checked');
      await context.close();
    });

    test(`desktop ${theme}`, async ({ browser }) => {
      test.setTimeout(120_000);
      const context = await browser.newContext({ ...DESKTOP, colorScheme: theme });
      const page = await context.newPage();
      await page.addInitScript((t) => window.localStorage.setItem('mp.appearance', t), theme);
      await openSample(page, '/tabs/inventory');
      await expect(page.getByTestId('inventory-table')).toBeVisible();
      const shot = async (name: string) => {
        await settle(page);
        await page.screenshot({ path: `${SHOTS}/desktop-${theme}-${name}.png` });
      };
      await scanDesktop(page, WATER_PACK);
      await visible(page, 'found-next').click();
      await expect(page.getByRole('group', { name: 'This looks like a pack of 6' })).toBeVisible();
      await shot('1-add-dialog-check-flagged');
      await page.keyboard.press('Escape');
      await page.goto(`${FLAGS}/tabs/inventory/p_agua15?${SAMPLE}`);
      await expect(page.getByTestId('pane-heading')).toHaveText('Água mineral 1.5 L');
      await shot('2-inventory-dates-and-pane');
      await page.getByTestId('detail-pane').getByTestId('use-from-another').click();
      await page.getByTestId('use-from-sheet').getByRole('radio').nth(1).click();
      await shot('3-use-from-another');
      await page.getByTestId('use-from-sheet').getByText('Cancel').click();
      await page.getByTestId('detail-pane').getByTestId('batch-row').first().click();
      await page.getByTestId('batch-sheet').getByLabel('Month').fill('2027-11');
      await page.getByTestId('batch-sheet').getByLabel('Location').selectOption('loc_garage');
      await expect(page.getByTestId('batch-join-preview')).toBeVisible();
      await shot('4-edit-batch-join');
      await context.close();
    });
  }

  test('contact sheet', async ({ browser }) => {
    const files = readdirSync(SHOTS)
      .filter((f) => f.endsWith('.png') && f !== 'contact-sheet.png')
      .sort();
    expect(files.length).toBeGreaterThanOrEqual(36);
    const tiles = files
      .map((f) => {
        const data = readFileSync(`${SHOTS}/${f}`).toString('base64');
        return `<figure><img src="data:image/png;base64,${data}"><figcaption>${f.replace('.png', '')}</figcaption></figure>`;
      })
      .join('');
    const page = await browser.newPage({ viewport: { width: 2400, height: 800 }, deviceScaleFactor: 1 });
    await page.setContent(
      `<style>body{margin:0;padding:24px;background:#d5ddd8;font:600 16px system-ui;display:grid;grid-template-columns:repeat(7,1fr);gap:20px;align-items:start}figure{margin:0}img{width:100%;display:block;border-radius:8px;box-shadow:0 2px 8px rgba(0,0,0,.2)}figcaption{padding:6px 2px}</style>${tiles}`,
    );
    await page.waitForFunction(() => [...document.images].every((i) => i.complete));
    await page.screenshot({ path: `${SHOTS}/contact-sheet.png`, fullPage: true });
    await page.close();
  });
});
