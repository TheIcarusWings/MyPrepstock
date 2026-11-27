// SPDX-License-Identifier: GPL-3.0-only
// The desktop web layout (docs/design/desktop-web.md §11) on the test-flag build with the sample
// household and the clock frozen at its day: no sideways overflow from 1024 to 2560, the sidebar,
// master–detail URLs (Back, Forward, reload), adding an item by typing a barcode offline, the
// keyboard shortcuts (never while typing), long languages at 1024, the phone guard, and the review
// screenshots for the owner (tests/screenshots/desktop/, scale 2, light and dark, plus a contact sheet).
import { readFileSync, readdirSync } from 'node:fs';
import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test';
import { freezeClock } from './clock';
import { findProblems } from './layout-check';
import { FLAGS, FLAGS_HOST } from './ports';

const SHOTS = 'tests/screenshots/desktop';
const SAMPLE = 'seed=sample&fake=off';
const AGUA = '5601045300150';

const DESKTOP = {
  isMobile: false,
  hasTouch: false,
  deviceScaleFactor: 1,
  userAgent:
    'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36',
};

test.use({ ...DESKTOP, viewport: { width: 1440, height: 900 } });

async function settle(page: Page): Promise<void> {
  await page.waitForTimeout(250);
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'));
  await page.evaluate(() => document.fonts.ready);
}

/** No page scroll sideways, nothing outside the viewport, no clipped text (tests/e2e/layout-check.ts). */
async function expectNoOverflow(page: Page, name: string): Promise<void> {
  await settle(page);
  const problems = await page.evaluate(findProblems);
  expect(problems, `${name}:\n${problems.map((p) => `${p.kind}: ${p.what} ${p.detail}`).join('\n')}`).toEqual(
    [],
  );
}

async function openSample(page: Page, path: string, extra = ''): Promise<void> {
  await freezeClock(page);
  await page.goto(`${FLAGS}${path}?${SAMPLE}${extra}`);
}

function recordHosts(context: BrowserContext): Set<string> {
  const hosts = new Set<string>();
  context.on('request', (request) => {
    const url = new URL(request.url());
    if (['http:', 'https:', 'ws:', 'wss:'].includes(url.protocol)) hosts.add(url.host);
  });
  return hosts;
}

test.describe('no horizontal overflow', () => {
  for (const width of [1024, 1280, 1440, 1920, 2560]) {
    test(`at ${width} px: dashboard, inventory with the pane, expiring, settings, add dialog`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await openSample(page, '/tabs/dashboard');
      await expect(page.getByTestId('side-nav')).toBeVisible();
      await expect(page.getByTestId('headline')).toBeVisible();
      await expectNoOverflow(page, `dashboard-${width}`);

      await page.getByTestId('side-inventory').click();
      await expect(page.getByTestId('inventory-table')).toBeVisible();
      await page.locator('[data-testid="inventory-row"][data-product-id="p_jerrican"]').click();
      await expect(page.getByTestId('pane-heading')).toHaveText('Jerrican 10 L');
      await expectNoOverflow(page, `inventory-${width}`);

      await page.getByTestId('side-expiring').click();
      await expect(page.getByTestId('expiring-table')).toBeVisible();
      await expectNoOverflow(page, `expiring-${width}`);

      await page.getByTestId('side-settings').click();
      await expect(page.getByTestId('page-settings-household')).toBeVisible();
      await expectNoOverflow(page, `settings-${width}`);

      await page.getByTestId('side-add').click();
      await expect(page.getByTestId('desktop-scan-step')).toBeVisible();
      await expectNoOverflow(page, `add-${width}`);
    });
  }
});

test('sidebar navigation: links with aria-current, the Expiring badge and the layout per width', async ({ page }) => {
  await openSample(page, '/tabs/dashboard');
  const nav = page.getByRole('navigation', { name: 'Main navigation' });
  await expect(nav).toBeVisible();
  await expect(page.getByTestId('side-dashboard')).toHaveAttribute('aria-current', 'page');
  await expect(page.getByTestId('side-expiring')).toContainText('3');
  // The phone bar is mounted (Ionic's tab routing) but not shown; there is no Scan FAB.
  await expect(page.getByTestId('nav-bar')).toBeHidden();
  await expect(page.getByTestId('scan-fab')).toHaveCount(0);

  for (const [id, page_] of [
    ['side-inventory', 'page-inventory'],
    ['side-expiring', 'page-expiring'],
    ['side-settings', 'page-settings'],
    ['side-dashboard', 'page-dashboard'],
  ] as const) {
    await page.getByTestId(id).click();
    await expect(page.getByTestId(page_).first()).toBeVisible();
    await expect(page.getByTestId(id)).toHaveAttribute('aria-current', 'page');
  }
  await expect(page).toHaveURL(/\/tabs\/dashboard(\?[^#]*)?$/);

  // Sidebar at 1280+, rail below, the phone layout under 768 or under 500 high.
  await page.setViewportSize({ width: 1100, height: 800 });
  await expect(page.locator('.mp-side--rail')).toBeVisible();
  await page.setViewportSize({ width: 932, height: 430 });
  await expect(page.getByTestId('side-nav')).toHaveCount(0);
  await expect(page.getByTestId('nav-bar')).toBeVisible();
});

test('master–detail: a URL per selection, Back and Forward, reload, Close, unknown id', async ({ page }) => {
  await openSample(page, '/tabs/inventory');
  await expect(page.getByTestId('inventory-table')).toBeVisible();
  await expect(page.getByTestId('detail-pane')).toHaveCount(0);

  const row = (id: string) => page.locator(`[data-testid="inventory-row"][data-product-id="${id}"]`);
  await row('p_jerrican').click();
  await expect(page).toHaveURL(/\/tabs\/inventory\/p_jerrican(\?[^#]*)?$/);
  await expect(page.getByTestId('pane-heading')).toHaveText('Jerrican 10 L');
  await expect(row('p_jerrican')).toHaveAttribute('aria-current', 'true');

  const second = await row('p_jerrican').locator('xpath=following-sibling::tr[1]').getAttribute('data-product-id');
  expect(second).toBeTruthy();
  await row(second as string).click();
  await expect(page).toHaveURL(new RegExp(`/tabs/inventory/${second}(\\?[^#]*)?$`));

  await page.goBack();
  await expect(page).toHaveURL(/\/tabs\/inventory\/p_jerrican(\?[^#]*)?$/);
  await expect(page.getByTestId('pane-heading')).toHaveText('Jerrican 10 L');
  await page.goBack();
  await expect(page).toHaveURL(/\/tabs\/inventory(\?[^#]*)?$/);
  await expect(page.getByTestId('detail-pane')).toHaveCount(0);
  await page.goForward();
  await expect(page.getByTestId('pane-heading')).toHaveText('Jerrican 10 L');

  // Reload keeps the selection.
  await page.reload();
  await expect(page.getByTestId('pane-heading')).toHaveText('Jerrican 10 L');
  await expect(row('p_jerrican')).toHaveAttribute('aria-current', 'true');

  // Close: the bare list, focus back on the row.
  await page.getByTestId('item-close').click();
  await expect(page).toHaveURL(/\/tabs\/inventory(\?[^#]*)?$/);
  await expect(page.getByTestId('detail-pane')).toHaveCount(0);
  await expect(row('p_jerrican').locator('a')).toBeFocused();

  // Resizing across the breakpoints keeps the URL and the item.
  await row('p_jerrican').click();
  await page.setViewportSize({ width: 800, height: 900 });
  await expect(page.locator('[data-testid="page-item"]:not(.ion-page-invisible):not(.ion-page-hidden)')).toBeVisible();
  await expect(page).toHaveURL(/\/tabs\/inventory\/p_jerrican(\?[^#]*)?$/);
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(page.getByTestId('pane-heading')).toHaveText('Jerrican 10 L');

  // An unknown id: the list, a notice, and the bare URL.
  await page.goto(`${FLAGS}/tabs/inventory/p_nope?${SAMPLE}`);
  await expect(page.getByTestId('undo-toast')).toHaveCount(1);
  await expect(page.getByTestId('undo-toast')).toContainText('That item is no longer in your inventory');
  await expect(page).toHaveURL(/\/tabs\/inventory(\?[^#]*)?$/);

  // On the phone the same URL is today's full-screen detail.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${FLAGS}/tabs/inventory/p_jerrican?${SAMPLE}`);
  await expect(page.locator('[data-testid="page-item"]:not(.ion-page-invisible):not(.ion-page-hidden)')).toBeVisible();
  await expect(page.getByTestId('item-back')).toBeVisible();
  await expect(page.getByTestId('side-nav')).toHaveCount(0);
});

test('the Inventory table: real table semantics, grouped by category, sort remembered per device', async ({
  page,
}) => {
  await openSample(page, '/tabs/inventory');
  const table = page.getByRole('table', { name: 'Inventory' });
  await expect(table).toBeVisible();
  await expect(page.getByRole('columnheader', { name: 'Item' })).toBeVisible();
  // Grouped by category like the phone: a header row per category.
  await expect(page.getByTestId('inventory-group').first()).toContainText('Water');
  await expect(page.getByTestId('group-by-category')).toHaveAttribute('aria-pressed', 'true');

  // One click sorts by expiry; aria-sort says so; the groups go.
  await page.getByTestId('sort-expiry').click();
  await expect(page.locator('th:has([data-testid="sort-expiry"])')).toHaveAttribute('aria-sort', 'ascending');
  await expect(page.getByTestId('inventory-group')).toHaveCount(0);
  await page.getByTestId('sort-expiry').click();
  await expect(page.locator('th:has([data-testid="sort-expiry"])')).toHaveAttribute('aria-sort', 'descending');
  await page.getByTestId('sort-name').click();
  await expect(page.locator('th:has([data-testid="sort-name"])')).toHaveAttribute('aria-sort', 'ascending');
  await expect(page.getByTestId('inventory-row').first()).toContainText('Água 0.5 L');

  // Remembered on this device.
  await page.reload();
  await expect(page.locator('th:has([data-testid="sort-name"])')).toHaveAttribute('aria-sort', 'ascending');
  await page.getByTestId('group-by-category').click();
  await expect(page.getByTestId('inventory-group').first()).toBeVisible();
});

test('add an item by typing a barcode, offline, in the add dialog', async ({ page, context }) => {
  const hosts = recordHosts(context);
  // Counts camera requests: the webcam must not start unasked.
  await page.addInitScript(() => {
    const w = window as unknown as { __gum: number };
    w.__gum = 0;
    const devices = navigator.mediaDevices;
    if (devices?.getUserMedia) {
      const real = devices.getUserMedia.bind(devices);
      devices.getUserMedia = (c) => {
        w.__gum += 1;
        return real(c);
      };
    }
  });
  await openSample(page, '/tabs/inventory');
  await expect(page.getByTestId('inventory-table')).toBeVisible();
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await context.setOffline(true);

  await page.getByTestId('side-add').click();
  await expect(page).toHaveURL(/\/tabs\/inventory\?(.*&)?add=scan$/);
  const field = page.getByTestId('desktop-barcode');
  // The typed field has focus first; the webcam stays off (owner decision 2).
  await expect(field).toBeFocused();
  const toggle = page.getByTestId('desktop-camera-toggle');
  if ((await toggle.count()) > 0) await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  expect(await page.evaluate(() => (window as unknown as { __gum: number }).__gum)).toBe(0);
  await page.keyboard.type(AGUA);
  await page.keyboard.press('Enter');
  // The sample's water carries a store code without a valid check digit: "Use it anyway".
  await page.getByTestId('desktop-use-anyway').click();

  await expect(page.getByTestId('found-next')).toHaveText('Yes, add more');
  await page.getByTestId('found-next').click();
  // The label check (docs/design/label-check.md §3.1): the sample water was never checked.
  await expect(page.getByRole('heading', { name: 'Does this match the pack?' })).toBeVisible();
  await page.getByTestId('chk-looks-right').click();
  await page.getByTestId('quick-plus12').click();
  await page.getByTestId('pack-12').click();
  await page.getByTestId('qty-done').click();
  await expect(page.getByTestId('add-saved')).toBeVisible();
  await expect(page.getByTestId('saved-batch')).toHaveText('Added to your Garage batch (Nov 2027): 12 → 24 bottles');
  // The page under the dialog stayed mounted.
  await expect(page.getByTestId('inventory-table')).toBeAttached();

  // Done closes the dialog and goes back to the list.
  await page.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByTestId('add-dialog')).toHaveCount(0);
  await expect(page).toHaveURL(/\/tabs\/inventory(\?[^#]*)?$/);
  expect([...hosts].filter((h) => h !== FLAGS_HOST)).toEqual([]);
});

test('pasting a barcode with spaces and hyphens is taken at once', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await openSample(page, '/tabs/dashboard', '&add=scan');
  const field = page.getByTestId('desktop-barcode');
  await expect(field).toBeFocused();
  // A valid EAN-13 written the way people copy it, with a space and a hyphen.
  await page.evaluate(() => navigator.clipboard.writeText('4 006381-333931'));
  await page.keyboard.press('ControlOrMeta+V');
  // Taken at once: the scan step gives way to the add flow for that barcode (offline: not found).
  await expect(page.getByTestId('desktop-scan-step')).toHaveCount(0);
  await expect(page.getByTestId('add-dialog')).toContainText('4006381333931');
});

test('/add, /scan and /kit-review deep links open as dialogs over a tab', async ({ page }) => {
  await freezeClock(page);
  await page.goto(`${FLAGS}/add?kind=item&${SAMPLE}`);
  await expect(page.getByTestId('add-dialog')).toBeVisible();
  await expect(page).toHaveURL(/\/tabs\/dashboard\?(.*&)?add=item$/);
  await expect(page.getByTestId('add-name')).toBeVisible();
  await page.goto(`${FLAGS}/scan?${SAMPLE}`);
  await expect(page.getByTestId('desktop-scan-step')).toBeVisible();
  await expect(page).toHaveURL(/[?&]add=scan$/);
});

test('keyboard shortcuts, and none while typing', async ({ page }) => {
  await openSample(page, '/tabs/dashboard');
  await expect(page.getByTestId('side-nav')).toBeVisible();
  await page.locator('body').click({ position: { x: 700, y: 20 } });

  await page.keyboard.press('2');
  await expect(page).toHaveURL(/\/tabs\/inventory(\?[^#]*)?$/);
  await page.keyboard.press('3');
  await expect(page).toHaveURL(/\/tabs\/expiring(\?[^#]*)?$/);
  await page.keyboard.press('1');
  await expect(page).toHaveURL(/\/tabs\/dashboard(\?[^#]*)?$/);

  // ? opens the shortcuts dialog; Esc closes it.
  await page.keyboard.press('?');
  await expect(page.getByTestId('shortcuts-dialog')).toBeVisible();
  await expect(page.getByTestId('shortcuts-dialog')).toContainText('Use 1 from the oldest batch');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('shortcuts-dialog')).toHaveCount(0);

  // / goes to the inventory search and focuses it; typing there fires nothing.
  await page.keyboard.press('/');
  const search = page.getByTestId('inventory-search');
  await expect(search).toBeFocused();
  await page.keyboard.type('n2?1');
  await expect(search).toHaveValue('n2?1');
  await expect(page).toHaveURL(/\/tabs\/inventory(\?[^#]*)?$/);
  await expect(page.getByTestId('add-dialog')).toHaveCount(0);
  await expect(page.getByTestId('shortcuts-dialog')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(search).toHaveValue('');

  // J / K and Enter: the selection, with focus on the pane heading; Esc closes and returns focus.
  await page.locator('[data-testid="inventory-row"] a').first().focus();
  await page.keyboard.press('j');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('pane-heading')).toBeFocused();
  const url = page.url();
  await page.keyboard.press('j');
  await expect(page).not.toHaveURL(url);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('detail-pane')).toHaveCount(0);

  // N opens the add dialog with the barcode field focused; letters typed there stay in it.
  await page.keyboard.press('n');
  await expect(page.getByTestId('desktop-barcode')).toBeFocused();
  await page.keyboard.type('12');
  await expect(page.getByTestId('desktop-barcode')).toHaveValue('12');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('add-dialog')).toHaveCount(0);

  // The switch turns them off (and it is remembered).
  await page.keyboard.press('?');
  await page.getByTestId('shortcuts-switch').click();
  await expect(page.getByTestId('shortcuts-switch')).toHaveAttribute('aria-checked', 'false');
  await page.getByTestId('dialog-close').click();
  await page.locator('body').click({ position: { x: 700, y: 20 } });
  await page.keyboard.press('1');
  await expect(page).toHaveURL(/\/tabs\/inventory/);
});

test('Tab from page load reaches the skip link first', async ({ page }) => {
  await openSample(page, '/tabs/dashboard');
  await expect(page.getByTestId('headline')).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(page.getByTestId('skip-link')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeFocused();
});

test('Expiring: row actions reachable with the keyboard, the batch pane and its URL', async ({ page }) => {
  await openSample(page, '/tabs/expiring');
  await expect(page.getByTestId('expiring-table')).toBeVisible();
  const first = page.getByTestId('expiring-table').getByTestId('expiring-row').first();
  // The actions are real buttons in the tab order even before hover.
  await first.locator('a').focus();
  await page.keyboard.press('Tab');
  await expect(first.getByTestId('row-used')).toBeFocused();
  const other = await page
    .getByTestId('expiring-table')
    .getByTestId('expiring-row')
    .nth(3)
    .getAttribute('data-batch-id');
  const rows = page.getByTestId('expiring-table').getByTestId('expiring-row');
  const initial = await rows.count();
  await first.locator('a').click();
  await expect(page).toHaveURL(/\/tabs\/expiring\/[^/?]+(\?[^#]*)?$/);
  await expect(page.getByTestId('detail-pane')).toBeVisible();
  await expect(page.getByTestId('pane-used')).toBeVisible();
  await page.getByTestId('pane-used').click();
  // Exactly one toast, the action's own: the pane closes quietly (no "no longer here" notice).
  await expect(page.getByTestId('undo-toast')).toHaveCount(1);
  await expect(page.getByTestId('undo-toast')).toContainText('Used');
  await expect(page.getByTestId('undo-toast')).not.toContainText('no longer');
  // Wait for the list to settle after the first action before counting.
  await expect(rows).toHaveCount(initial - 1);
  // A second action replaces the toast; the first stays done.
  await rows.first().hover();
  await rows.first().getByTestId('row-used').click();
  await expect(rows).toHaveCount(initial - 2);
  await expect(page.getByTestId('undo-toast')).toHaveCount(1);
  await expect(page.getByTestId('undo-toast')).toContainText('Used');
  await expect(page).toHaveURL(/\/tabs\/expiring(\?[^#]*)?$/);
  // On the phone layout, a batch URL opens its item.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${FLAGS}/tabs/expiring/${other}`);
  await expect(page).toHaveURL(/\/tabs\/inventory\/[^/?]+$/);
  await expect(page.locator('[data-testid="page-item"]:not(.ion-page-invisible):not(.ion-page-hidden)')).toBeVisible();
});

test.describe('long languages at 1024', () => {
  test.use({ viewport: { width: 1024, height: 768 } });
  for (const locale of [
    { name: 'pseudo', query: '&pseudo=1' },
    { name: 'de', query: '&lang=de' },
    { name: 'ru', query: '&lang=ru' },
  ]) {
    test(`${locale.name}: dashboard, inventory, expiring, settings and the add dialog fit`, async ({ page }) => {
      await openSample(page, '/tabs/dashboard', locale.query);
      await expect(page.getByTestId('headline')).toBeVisible();
      await expectNoOverflow(page, `${locale.name}-dashboard`);
      await page.getByTestId('side-inventory').click();
      await expect(page.getByTestId('inventory-table')).toBeVisible();
      await page.getByTestId('inventory-row').first().click();
      await expect(page.getByTestId('pane-heading')).toBeVisible();
      await expectNoOverflow(page, `${locale.name}-inventory`);
      await page.getByTestId('side-expiring').click();
      await expect(page.getByTestId('expiring-table')).toBeVisible();
      await expectNoOverflow(page, `${locale.name}-expiring`);
      await page.getByTestId('side-settings').click();
      await expect(page.getByTestId('page-settings-household')).toBeVisible();
      await expectNoOverflow(page, `${locale.name}-settings`);
      await page.getByTestId('side-add').click();
      await expect(page.getByTestId('desktop-scan-step')).toBeVisible();
      await expectNoOverflow(page, `${locale.name}-add`);
    });
  }
});

test.describe('phone guard', () => {
  test('at 390 px there is no sidebar; a native build at 1440 keeps the tab bar', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openSample(page, '/tabs/dashboard');
    await expect(page.getByTestId('nav-bar')).toBeVisible();
    await expect(page.getByTestId('side-nav')).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.hasAttribute('data-layout'))).toBe(false);

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`${FLAGS}/tabs/dashboard?seed=sample&fake=off,platform&platform=ios&mode=ios`);
    await expect(page.getByTestId('tab-bar')).toBeVisible();
    await page.waitForTimeout(500);
    await expect(page.getByTestId('side-nav')).toHaveCount(0);
  });
});

/* ------------------------------------------------------------------ review screenshots */

async function shotsFor(
  browser: Browser,
  theme: 'light' | 'dark',
  width: number,
  run: (page: Page, shot: (name: string) => Promise<void>) => Promise<void>,
): Promise<void> {
  const context = await browser.newContext({
    ...DESKTOP,
    deviceScaleFactor: 2,
    viewport: { width, height: 900 },
    colorScheme: theme,
  });
  const page = await context.newPage();
  await freezeClock(page);
  await run(page, async (name) => {
    await settle(page);
    await page.waitForTimeout(250);
    await page.screenshot({ path: `${SHOTS}/${name}-${theme}.png` });
  });
  await context.close();
}

test.describe('review screenshots', () => {
  test.describe.configure({ mode: 'serial' });

  for (const theme of ['light', 'dark'] as const) {
    test(`screens at 1440, ${theme}`, async ({ browser }) => {
      test.setTimeout(120_000);
      await shotsFor(browser, theme, 1440, async (page, shot) => {
        await page.goto(`${FLAGS}/tabs/dashboard?${SAMPLE}`);
        await page.getByTestId('headline').waitFor();
        await shot('dashboard');
        await page.getByTestId('side-inventory').click();
        await page.locator('[data-testid="inventory-row"][data-product-id="p_jerrican"]').click();
        await page.getByTestId('pane-heading').waitFor();
        await shot('inventory-detail');
        await page.getByTestId('side-expiring').click();
        await page.getByTestId('expiring-table').getByTestId('expiring-row').nth(1).locator('a').click();
        await page.getByTestId('pane-heading').waitFor();
        await page.getByTestId('expiring-table').getByTestId('expiring-row').nth(2).hover();
        await shot('expiring');
        await page.mouse.move(0, 0);
        await page.getByTestId('side-settings').click();
        await page.getByTestId('page-settings-household').waitFor();
        await shot('settings');
        await page.getByTestId('side-inventory').click();
        await page.getByTestId('side-add').click();
        await page.getByTestId('desktop-scan-step').waitFor();
        await page.getByTestId('desktop-barcode').fill(AGUA);
        await shot('add-dialog');
      });
      await shotsFor(browser, theme, 1440, async (page, shot) => {
        await page.goto(`${FLAGS}/tabs/dashboard?${SAMPLE}&lang=de`);
        await page.getByTestId('headline').waitFor();
        await shot('dashboard-de');
      });
      await shotsFor(browser, theme, 1440, async (page, shot) => {
        await page.goto(`${FLAGS}/?fake=off`);
        await page.getByTestId('get-started').waitFor();
        await shot('welcome');
        await page.getByTestId('get-started').click();
        await page.getByTestId('continue').click();
        await page.getByTestId('finish').click();
        await page.getByTestId('page-dashboard').waitFor();
        await page.getByTestId('empty-readiness').waitFor();
        await shot('dashboard-empty');
      });
    });
  }

  test('inventory at 1024, light and dark', async ({ browser }) => {
    for (const theme of ['light', 'dark'] as const) {
      await shotsFor(browser, theme, 1024, async (page, shot) => {
        await page.goto(`${FLAGS}/tabs/inventory/p_jerrican?${SAMPLE}`);
        await page.getByTestId('pane-heading').waitFor();
        await shot('inventory-1024');
      });
    }
  });

  test('contact sheet', async ({ browser }) => {
    const files = readdirSync(SHOTS)
      .filter((f) => f.endsWith('.png') && f !== 'contact-sheet.png')
      .sort();
    expect(files.length).toBeGreaterThanOrEqual(18);
    const tiles = files
      .map((f) => {
        const data = readFileSync(`${SHOTS}/${f}`).toString('base64');
        return `<figure><img src="data:image/png;base64,${data}"><figcaption>${f.replace('.png', '')}</figcaption></figure>`;
      })
      .join('');
    const page = await browser.newPage({ viewport: { width: 2400, height: 800 }, deviceScaleFactor: 1 });
    await page.setContent(
      `<style>body{margin:0;padding:24px;background:#d5ddd8;font:600 18px system-ui;display:grid;grid-template-columns:repeat(4,1fr);gap:24px}figure{margin:0}img{width:100%;display:block;border-radius:8px;box-shadow:0 2px 8px rgba(0,0,0,.2)}figcaption{padding:8px 2px}</style>${tiles}`,
    );
    await page.waitForFunction(() => [...document.images].every((i) => i.complete));
    await page.screenshot({ path: `${SHOTS}/contact-sheet.png`, fullPage: true });
    await page.close();
  });
});
