// SPDX-License-Identifier: GPL-3.0-only
// Go-bags end to end (docs/design/go-bag.md G 11 "End to end") on the test-flag build with the
// go-bag fixture (`?seed=bag`, Appendix B) and the clock frozen at its day, at 390×844 and 1440,
// offline: onboarding "Do you keep a go-bag?", the Dashboard switch, the bag readiness numbers,
// adding into the bag, Include pets, Home cover off, a car kit that is not counted, "Move items from
// home" with Undo, the Inventory and Expiring scopes, the kit review, pt-PT segments at 360 px,
// export and import; then the review screenshots for the owner (tests/screenshots/gobag/, phone and
// desktop, light and dark, and a contact sheet).
import { mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { devices, expect, test, type BrowserContext, type Page } from '@playwright/test';
import { freezeClock } from './clock';
import { completeOnboarding } from './onboarding-helper';
import { findProblems } from './layout-check';
import { FLAGS, LOCAL_HOSTS } from './ports';

const SHOTS = 'tests/screenshots/gobag';
const BAG = 'seed=bag&fake=off';
const { defaultBrowserType: _browserType, ...PIXEL } = devices['Pixel 7'];
void _browserType;
const PHONE = { ...PIXEL, viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true };
const DESKTOP = {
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
  // A page loaded before the worker took over is not controlled: reload it once, so the lazy chunks
  // come from the precache when the network goes away.
  if (!(await page.evaluate(() => navigator.serviceWorker.controller !== null))) {
    await page.reload();
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null, undefined, { timeout: 15_000 });
  }
}

async function openBag(page: Page, path = '/tabs/dashboard', extra = ''): Promise<void> {
  await freezeClock(page);
  await page.goto(`${FLAGS}${path}?${BAG}${extra}`);
}

const visible = (page: Page, testId: string) => page.locator(`[data-testid="${testId}"]:visible`).first();

test.describe('phone, 390×844, offline', () => {
  test.use(PHONE);

  test('switch, bag numbers, add into the bag, pets, home cover off, car kit, move with Undo, scopes', async ({ page, context }) => {
    test.setTimeout(180_000);
    const hosts = recordHosts(context);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await openBag(page, '/tabs/dashboard', '&mode=ios');
    await expect(page.getByTestId('page-dashboard')).toBeVisible();
    await serviceWorkerReady(page);
    await context.setOffline(true);

    // At home with the switch and the meter notes (G 8.1 items 1–2, G 3.3).
    const scope = page.getByRole('radiogroup', { name: 'Show readiness for' });
    await expect(scope.getByRole('radio')).toHaveText(['At home', 'Go bag']);
    await expect(page.getByTestId('headline')).toHaveText('Covered for 5 days');
    await expect(page.getByTestId('note-water')).toHaveText('Includes 3 L in the Go bag');

    // The bag view (G 4 B1–B15).
    await scope.getByRole('radio', { name: 'Go bag' }).click();
    await expect(page.getByTestId('bag-headline')).toHaveText('Covered for 8 hours');
    await expect(page.getByTestId('bag-of-target')).toHaveText('of the 72-hour target');
    await expect(page.getByTestId('bag-water')).toContainText('3 L of 27 L');
    await expect(page.getByTestId('bag-water')).toContainText('24 L short');
    await expect(page.getByTestId('bag-food')).toContainText('2,700 of 16,200 kcal');
    await expect(page.getByTestId('bag-food')).toContainText('13,500 kcal short');
    await expect(page.getByTestId('bag-weight-full')).toHaveText('About 27.6 kg');
    await expect(page.getByTestId('bag-split')).toContainText("That's about 13.8 kg for each adult.");
    await expect(page.getByTestId('bag-kit-count')).toHaveText('3 of 11');

    // Inventory scope (G 8.4): At home hides the bag's items; the bag shows its own.
    await page.getByTestId('tab-inventory').click();
    const inv = page.getByRole('radiogroup', { name: 'Show items in' }).first();
    await inv.getByRole('radio', { name: 'At home' }).click();
    await expect(page.getByTestId('inventory-counts').first()).toContainText('21 batches');
    await expect(page.getByTestId('page-inventory').getByText('Barras energéticas 50 g')).toHaveCount(0);
    await inv.getByRole('radio', { name: 'Go bag' }).click();
    await expect(page.getByTestId('inventory-counts').first()).toContainText('6 batches');
    await expect(page.getByTestId('inventory-bag-link')).toContainText('Go bag: 8 of 72 hours');

    // Expiring under All: bag batches carry the bag tag.
    await page.getByTestId('tab-expiring').click();
    await expect(visible(page, 'expiring-bag-tag')).toBeVisible();

    // Add 6 × Água 0.5 L, Jun 2027, into the bag (G 8.5, B11, B12).
    await page.getByTestId('tab-inventory').click();
    await page.locator('[data-testid="inventory-row"][data-product-id="p_agua05"]:visible').click();
    await page.getByTestId('add-batch').click();
    await page.getByTestId('found-next').click();
    // The label check, once for this water (docs/design/label-check.md §3.1), before the date.
    await page.getByTestId('chk-looks-right').click();
    for (let i = 0; i < 3 && (await page.getByTestId('year').textContent()) !== '2027'; i++) {
      await page.getByRole('button', { name: 'Next year' }).click();
    }
    await expect(page.getByTestId('year')).toHaveText('2027');
    await page.getByTestId('month-06').click();
    const qty = page.getByTestId('qty-value');
    for (let i = 0; i < 20; i++) {
      const n = Number(await qty.textContent());
      if (n === 6) break;
      await page.getByTestId(n < 6 ? 'qty-plus' : 'qty-minus').click();
    }
    await page.getByTestId('qty-done').click();
    await expect(page.getByTestId('loc-loc_go_bag')).toContainText('Bag · 72 h');
    await page.getByTestId('loc-loc_go_bag').click();
    await expect(page.getByTestId('add-saved')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Added to the Go bag' })).toBeVisible();
    await expect(page.getByTestId('saved-bag-cover')).toHaveText('Go bag: 8 → 12 hours of 72');
    await expect(page.getByTestId('saved-bag-sub')).toContainText('Food is now the limit at 12 h');
    await expect(page.getByTestId('saved-cover')).toHaveText('Home water: 5.2 → 5.5 days');
    await expect(page.getByTestId('scan-next')).toHaveText('Scan next into Go bag');
    await page.getByTestId('saved-done').click();

    // Bag setup: Include pets on (B17) and Home cover off (B19).
    await page.getByTestId('tab-dashboard').click();
    await page.getByRole('radio', { name: 'Go bag' }).click();
    await page.getByTestId('nav-edit-bag').click();
    await expect(page.getByTestId('bag-setup')).toBeVisible();
    await page.getByTestId('bag-pets').click();
    await expect(page.getByTestId('bag-needs-water')).toHaveText('30 L');
    await expect(page.getByTestId('bag-needs-dog')).toHaveText('750 g');
    await page.getByTestId('bag-home').click();
    await expect(page.getByTestId('bag-home-foot')).toContainText('Off:');
    await page.getByTestId('bag-save').click();
    await expect(page.getByTestId('bag-headline')).toHaveText('Covered for 0 hours');
    await expect(page.getByTestId('bag-limiting')).toHaveText('Dog food runs out first.');
    await expect(page.getByTestId('bag-counted')).toHaveText('Not counted at home');
    await page.getByRole('radio', { name: 'At home' }).click();
    await expect(page.getByTestId('cover-water')).toContainText('4.9 days');
    await expect(page.getByTestId('note-water')).toHaveCount(0);

    // A car kit: not counted at home by default (C1); move 2 bottles from home, then Undo.
    await page.getByTestId('scope-add-bag').click();
    await expect(page.getByTestId('bag-setup')).toBeVisible();
    await page.getByTestId('bag-name-input').fill('Car kit');
    await page.getByTestId('bag-type-car').click();
    await expect(page.getByTestId('bag-home')).toHaveAttribute('aria-checked', 'false');
    await page.getByTestId('bag-save').click();
    await expect(page.getByTestId('bag-empty')).toBeVisible();
    await expect(page.getByTestId('bag-headline')).toHaveText('Nothing packed yet');
    await expect(page.getByTestId('bag-empty-targets')).toContainText('0 of 27 L');
    await page.getByTestId('bag-move').click();
    const sheet = page.getByTestId('move-sheet');
    await expect(sheet).toBeVisible();
    await sheet.getByRole('button', { name: 'One more: Água mineral 1.5 L' }).first().click();
    await sheet.getByRole('button', { name: 'One more: Água mineral 1.5 L' }).first().click();
    await sheet.getByTestId('move-confirm').click();
    await expect(page.getByTestId('bag-water')).toContainText('3 L of 27 L');
    await page.getByTestId('undo-toast').getByRole('button', { name: 'Undo' }).click();
    await expect(page.getByTestId('bag-empty')).toBeVisible();
    await page.getByRole('radio', { name: 'At home' }).click();
    await expect(page.getByTestId('cover-water')).toContainText('4.9 days');

    expect([...hosts].filter((h) => !LOCAL_HOSTS.has(h))).toEqual([]);
    expect(errors).toEqual([]);
  });

  test('onboarding with "Do you keep a go-bag?" on: the empty Dashboard shows the switch', async ({ page }) => {
    await freezeClock(page);
    await page.goto(`${FLAGS}/?mode=ios`);
    await page.getByTestId('get-started').click();
    await page.getByTestId('continue').click();
    await expect(page.getByTestId('switch-gobag')).toHaveAttribute('aria-checked', 'false');
    await page.getByTestId('switch-gobag').click();
    await expect(page.getByTestId('switch-gobag')).toHaveAttribute('aria-checked', 'true');
    await expect(page.getByTestId('finish')).toBeInViewport();
    await page.getByTestId('finish').click();
    await expect(page.getByTestId('page-dashboard')).toBeVisible();
    await expect(page.getByRole('radiogroup', { name: 'Show readiness for' })).toBeVisible();
    await page.getByRole('radio', { name: 'Go bag' }).click();
    await expect(page.getByTestId('bag-empty')).toBeVisible();
    await expect(page.getByTestId('bag-empty-targets')).toContainText('0 of 18 L');
  });

  test('kit review: the bag row reads its kit and hours and opens the bag view', async ({ page }) => {
    await openBag(page, '/kit-review', '&mode=ios');
    const row = page.locator('[data-testid="kit-check"][data-check="loc:loc_go_bag"]');
    await expect(row).toContainText('Kit 3 of 11 · 8 of 72 hours · 1 to rotate');
    await row.getByTestId('kit-check-open').click();
    await expect(page.getByTestId('bag-headline')).toHaveText('Covered for 8 hours');
  });

  test('pt-PT: "Em casa | Mochila de emergência" fits at 360 px without truncation', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await openBag(page, '/tabs/dashboard', '&mode=ios&lang=pt-PT');
    const scope = page.getByRole('radiogroup', { name: 'Mostrar a preparação de' });
    await expect(scope.getByRole('radio')).toHaveText(['Em casa', 'Mochila de emergência']);
    await settle(page);
    const problems = await page.evaluate(findProblems);
    expect(problems.map((p) => `${p.kind}: ${p.what} ${p.detail}`)).toEqual([]);
    await scope.getByRole('radio', { name: 'Mochila de emergência' }).click();
    await expect(page.getByTestId('bag-headline')).toHaveText('Coberto para 8 horas');
    await settle(page);
    expect((await page.evaluate(findProblems)).map((p) => `${p.kind}: ${p.what} ${p.detail}`)).toEqual([]);
  });

  test('export → import on a fresh profile restores the bag; a version 1 file imports', async ({ browser }, testInfo) => {
    test.setTimeout(120_000);
    const a = await browser.newContext(PHONE);
    const pageA = await a.newPage();
    await openBag(pageA, '/tabs/settings/locations/loc_go_bag');
    await expect(pageA.getByTestId('bag-setup')).toBeVisible();
    // An edit stamps the bag, so Keep newest takes it from the file on the other profile.
    await pageA.getByTestId('bag-target-d7').click();
    await pageA.getByTestId('bag-save').click();
    await pageA.getByTestId('tab-settings').click();
    await pageA.getByTestId('row-export').click();
    const downloading = pageA.waitForEvent('download');
    await pageA.getByTestId('export-json').click();
    // An ASCII path: the test output folder has a × in its name.
    const file = join(tmpdir(), `gobag-backup-${testInfo.workerIndex}.json`);
    await (await downloading).saveAs(file);
    const exported = JSON.parse(readFileSync(file, 'utf-8')) as { schemaVersion: number; data: { locations: Array<{ id: string; isBag: boolean }> } };
    expect(exported.schemaVersion).toBe(3);
    expect(exported.data.locations.find((l) => l.id === 'loc_go_bag')?.isBag).toBe(true);
    await a.close();

    const fresh = async () => {
      const context = await browser.newContext(PHONE);
      const page = await context.newPage();
      await completeOnboarding(page);
      await expect(page.getByTestId('dashboard-scope')).toHaveCount(0);
      return { context, page };
    };
    const importFile = async (page: Page, path: string) => {
      await page.getByTestId('tab-settings').click();
      await page.getByTestId('row-export').click();
      const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByTestId('import-choose').click()]);
      await chooser.setFiles(path);
      await expect(page.getByTestId('import-preview')).toBeVisible();
      await page.getByTestId('import-apply').click();
      await expect(page.getByTestId('import-done')).toBeVisible();
    };
    const b = await fresh();
    await importFile(b.page, file);
    await b.page.getByTestId('tab-dashboard').click();
    await b.page.getByRole('radio', { name: 'Go bag' }).click();
    await expect(b.page.getByTestId('bag-of-target')).toHaveText('of the 7-day target');
    await b.context.close();

    // A file written before go-bags (schema version 1) imports.
    const c = await fresh();
    await importFile(c.page, 'tests/fixtures/import/v1-backup.json');
    await expect(c.page.getByTestId('import-done')).toContainText('Imported 22 new');
    await c.context.close();
  });
});

test.describe('desktop, 1440', () => {
  test.use(DESKTOP);

  test('the switch sits in the header end slot; scopes in the Inventory and Expiring toolbars', async ({ page, context }) => {
    await openBag(page, '/tabs/dashboard');
    await expect(page.getByTestId('side-nav')).toBeVisible();
    await serviceWorkerReady(page);
    await context.setOffline(true);
    const end = page.locator('.mp-desk-head__end');
    await expect(end.getByRole('radiogroup', { name: 'Show readiness for' })).toBeVisible();
    const before = await page.getByTestId('headline').boundingBox();
    await end.getByRole('radio', { name: 'Go bag' }).click();
    await expect(page.getByTestId('bag-headline')).toHaveText('Covered for 8 hours');
    await end.getByRole('radio', { name: 'At home' }).click();
    expect(await page.getByTestId('headline').boundingBox()).toEqual(before);

    await page.getByTestId('side-inventory').click();
    const inv = page.locator('.mp-desk-toolbar').getByRole('radiogroup', { name: 'Show items in' });
    await inv.getByRole('radio', { name: 'Go bag' }).click();
    await expect(page.getByTestId('page-inventory').getByTestId('inventory-counts')).toContainText('6 batches');
    await page.getByTestId('side-expiring').click();
    const expPage = page.getByTestId('page-expiring');
    await expect(expPage.getByTestId('expiring-bag-tag').first()).toBeVisible();
    const exp = expPage.getByRole('radiogroup', { name: 'Show items in' });
    await exp.getByRole('radio', { name: 'At home' }).click();
    await expect(exp.getByRole('radio', { name: 'At home' })).toHaveAttribute('aria-checked', 'true');
    await expect(expPage.getByTestId('expiring-bag-tag')).toHaveCount(0);
    await settle(page);
    expect((await page.evaluate(findProblems)).map((p) => `${p.kind}: ${p.what} ${p.detail}`)).toEqual([]);
  });
});

/* ------------------------------------------------------------------ screenshots for the owner */

test.describe('screenshots', () => {
  test.beforeAll(() => mkdirSync(SHOTS, { recursive: true }));

  for (const theme of ['light', 'dark'] as const) {
    for (const mode of ['ios', 'md'] as const) {
      test(`phone ${mode} ${theme}`, async ({ browser }) => {
        test.setTimeout(120_000);
        const context = await browser.newContext({ ...PHONE, colorScheme: theme });
        const page = await context.newPage();
        await page.addInitScript((t) => window.localStorage.setItem('mp.appearance', t), theme);
        await openBag(page, '/tabs/dashboard', `&mode=${mode}`);
        const shot = async (name: string, fullPage = true) => {
          await settle(page);
          await page.screenshot({ path: `${SHOTS}/${mode}-${theme}-${name}.png`, fullPage });
        };
        const scroll = async () => {
          await settle(page);
          await page.evaluate(async () => {
            const content = [...document.querySelectorAll('ion-content')].find((c) => c.closest('.ion-page:not(.ion-page-hidden)'));
            const el = await (content as unknown as { getScrollElement?: () => Promise<HTMLElement> })?.getScrollElement?.();
            el?.scrollTo(0, 0);
          });
        };
        await expect(page.getByTestId('headline')).toBeVisible();
        await shot('1-dashboard-home', false);
        await page.getByRole('radio', { name: 'Go bag' }).click();
        await expect(page.getByTestId('bag-headline')).toBeVisible();
        await shot('2-dashboard-bag', false);
        await page.evaluate(async () => {
          const content = [...document.querySelectorAll('ion-content')].find((c) => c.closest('.ion-page:not(.ion-page-hidden)'));
          const el = await (content as unknown as { getScrollElement?: () => Promise<HTMLElement> })?.getScrollElement?.();
          el?.scrollTo(0, 620);
        });
        await shot('3-dashboard-bag-weight-kit', false);
        await scroll();
        await page.getByTestId('nav-edit-bag').click();
        await expect(page.getByTestId('bag-setup')).toBeVisible();
        await shot('4-bag-setup', false);
        await page.getByTestId('bag-pets').click();
        await page.evaluate(async () => {
          const content = [...document.querySelectorAll('ion-content')].find((c) => c.closest('.ion-page:not(.ion-page-hidden)'));
          const el = await (content as unknown as { getScrollElement?: () => Promise<HTMLElement> })?.getScrollElement?.();
          el?.scrollTo(0, 560);
        });
        await shot('5-bag-setup-pets', false);
        await page.getByTestId('bag-cancel').click();
        await page.getByTestId('scope-add-bag').click();
        await page.getByTestId('bag-name-input').fill('Car kit');
        await page.getByTestId('bag-kept-input').fill('Car');
        await page.getByTestId('bag-type-car').click();
        await shot('6-bag-setup-car', false);
        await page.getByTestId('bag-save').click();
        await expect(page.getByTestId('bag-empty')).toBeVisible();
        await shot('7-dashboard-car-kit-empty', false);
        await page.goto(`${FLAGS}/tabs/settings/locations?fake=off&mode=${mode}`);
        await expect(page.getByTestId('page-settings-locations')).toBeVisible();
        await shot('8-settings-locations', false);
        await page.getByTestId('tab-inventory').click();
        await page.getByRole('radiogroup', { name: 'Show items in' }).first().getByRole('radio', { name: 'Go bag' }).click();
        await expect(page.getByTestId('inventory-bag-link')).toBeVisible();
        await shot('9-inventory-bag', false);
        await page.getByTestId('tab-expiring').click();
        await shot('10-expiring-all', false);
        await context.close();
      });
    }

    test(`desktop ${theme}`, async ({ browser }) => {
      const context = await browser.newContext({ ...DESKTOP, colorScheme: theme });
      const page = await context.newPage();
      await page.addInitScript((t) => window.localStorage.setItem('mp.appearance', t), theme);
      await openBag(page, '/tabs/dashboard');
      await expect(page.getByTestId('headline')).toBeVisible();
      const shot = async (name: string) => {
        await settle(page);
        await page.screenshot({ path: `${SHOTS}/desktop-${theme}-${name}.png` });
      };
      await shot('1-dashboard-home');
      await page.locator('.mp-desk-head__end').getByRole('radio', { name: 'Go bag' }).click();
      await expect(page.getByTestId('bag-headline')).toBeVisible();
      await shot('2-dashboard-bag');
      await page.getByTestId('side-inventory').click();
      await page.locator('.mp-desk-toolbar').getByRole('radio', { name: 'Go bag' }).click();
      await shot('3-inventory-bag');
      await page.getByTestId('side-expiring').click();
      await shot('4-expiring-all');
      await context.close();
    });
  }

  test('contact sheet', async ({ browser }) => {
    const files = readdirSync(SHOTS)
      .filter((f) => f.endsWith('.png') && f !== 'contact-sheet.png')
      .sort();
    expect(files.length).toBeGreaterThanOrEqual(40);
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
