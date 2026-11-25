// SPDX-License-Identifier: GPL-3.0-only
// Native polish (docs/architecture.md 10.8, 12.2, 19 T20), as far as a browser can show it. The
// Android back button, haptics, status bar and splash go through the fake platform
// (`?fake=platform&platform=android|ios`, window.__mpFakePlatform), which records every call; the
// native plugins behind them are checked on devices (docs/release/test-matrix.md, Polish).
import { expect, test, type Page } from '@playwright/test';
import { freezeClock } from './clock';
import { FLAGS, PROD } from './ports';

const SHOTS = 'tests/screenshots/t20';

test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });

interface FakeCalls {
  haptics: string[];
  opened: string[];
  statusBar: ('light' | 'dark')[];
  splashHidden: number;
}

const press = (page: Page) =>
  page.evaluate(() =>
    (window as unknown as { __mpFakePlatform: { pressBack(): boolean } }).__mpFakePlatform.pressBack(),
  );
const calls = (page: Page) =>
  page.evaluate(
    () => (window as unknown as { __mpFakePlatform: { calls: FakeCalls } }).__mpFakePlatform.calls,
  );
const settle = (page: Page) =>
  page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'));

const ANDROID = 'seed=sample&fake=off,platform&platform=android&mode=md';

async function openAndroid(page: Page, path = '/'): Promise<void> {
  await freezeClock(page);
  await page.goto(`${FLAGS}${path}?${ANDROID}`);
}

/**
 * The Android back behaviour table (§10.8 rule 7): each row starts somewhere, presses back, and
 * says where the app is afterwards. `exit` rows expect the press not to be handled, which the
 * native platform turns into "minimise the app". The same table, per shell decision, is a unit
 * test in src/ui/components/AppShell/back.test.ts.
 */
const BACK_TABLE: Array<{
  row: string;
  setUp: (page: Page) => Promise<void>;
  handled: boolean;
  after: (page: Page) => Promise<void>;
}> = [
  {
    row: 'an Ionic sheet (inventory filters) closes first',
    setUp: async (page) => {
      await openAndroid(page, '/tabs/inventory');
      await page.getByTestId('filter-button').click();
      await expect(page.getByTestId('filter-sheet')).toBeVisible();
    },
    handled: true,
    after: async (page) => {
      await expect(page.getByTestId('filter-sheet')).toBeHidden();
      await expect(page.getByTestId('page-inventory')).toBeVisible();
    },
  },
  {
    row: 'an app sheet (Expiring row menu) closes first',
    setUp: async (page) => {
      await openAndroid(page, '/tabs/expiring');
      await page.getByTestId('expiring-row-fg').first().click({ button: 'right' });
      await expect(page.getByTestId('expiring-menu')).toBeVisible();
    },
    handled: true,
    after: async (page) => {
      await expect(page.getByTestId('expiring-menu')).toBeHidden();
      await expect(page.getByTestId('page-expiring')).toBeVisible();
    },
  },
  {
    row: 'a dialog (Delete all data) closes first',
    setUp: async (page) => {
      await openAndroid(page, '/tabs/settings');
      await page.getByTestId('delete-all').click();
      await expect(page.getByTestId('delete-sheet')).toBeVisible();
    },
    handled: true,
    after: async (page) => {
      await expect(page.getByTestId('delete-sheet')).toBeHidden();
      await expect(page.getByTestId('page-settings')).toBeVisible();
    },
  },
  {
    row: 'the add flow goes back one step',
    setUp: async (page) => {
      await openAndroid(page);
      await page.getByTestId('scan-fab').click();
      await page.getByTestId('scan-no-barcode').click();
      await page.getByTestId('no-barcode-item').click();
      await page.getByTestId('add-name').fill('Velas');
      await page.getByTestId('add-continue').click();
      await expect(page.getByTestId('add-flow')).toHaveAttribute('data-step', 'cat');
    },
    handled: true,
    after: async (page) => {
      await expect(page.getByTestId('add-flow')).toHaveAttribute('data-step', 'name');
    },
  },
  {
    row: 'the add flow on its first step leaves the flow',
    setUp: async (page) => {
      await openAndroid(page);
      await page.getByTestId('scan-fab').click();
      await page.getByTestId('scan-no-barcode').click();
      await page.getByTestId('no-barcode-item').click();
      await expect(page.getByTestId('add-flow')).toHaveAttribute('data-step', 'name');
    },
    handled: true,
    after: async (page) => {
      await expect(page.getByTestId('page-add')).toHaveCount(0);
      await expect(page.getByTestId('page-scan')).toBeVisible();
    },
  },
  {
    row: 'item detail goes back to Inventory',
    setUp: async (page) => {
      await openAndroid(page, '/tabs/inventory');
      await page.getByTestId('inventory-row').first().click();
      await expect(page.getByTestId('page-item')).toBeVisible();
    },
    handled: true,
    after: async (page) => {
      await expect(page).toHaveURL(/\/tabs\/inventory\?|\/tabs\/inventory$/);
      await expect(page.getByTestId('page-inventory')).toBeVisible();
    },
  },
  {
    row: 'a Settings sub-page goes back to Settings',
    setUp: async (page) => {
      await openAndroid(page, '/tabs/settings');
      await page.getByTestId('row-categories').click();
      await expect(page.getByTestId('page-settings-categories')).toBeVisible();
    },
    handled: true,
    after: async (page) => {
      await expect(page).toHaveURL(/\/tabs\/settings(\?|$)/);
    },
  },
  {
    row: 'a tab reached from the Dashboard goes back through the tabs',
    setUp: async (page) => {
      await openAndroid(page);
      await expect(page.getByTestId('page-dashboard')).toBeVisible();
      await page.getByTestId('tab-expiring').click();
      await expect(page).toHaveURL(/\/tabs\/expiring/);
    },
    handled: true,
    after: async (page) => {
      await expect(page).toHaveURL(/\/tabs\/dashboard/);
    },
  },
  {
    row: 'a tab with no history (deep link) goes to the Dashboard',
    setUp: async (page) => {
      await openAndroid(page, '/tabs/settings');
      await expect(page.getByTestId('page-settings')).toBeVisible();
    },
    handled: true,
    after: async (page) => {
      await expect(page).toHaveURL(/\/tabs\/dashboard/);
      await expect(page.getByTestId('page-dashboard')).toBeVisible();
    },
  },
  {
    row: 'the Dashboard root leaves the app',
    setUp: async (page) => {
      await openAndroid(page);
      await expect(page.getByTestId('page-dashboard')).toBeVisible();
    },
    handled: false,
    after: async (page) => {
      await expect(page).toHaveURL(/\/tabs\/dashboard/);
    },
  },
];

test.describe('Android back button: behaviour table (§10.8 rule 7)', () => {
  for (const { row, setUp, handled, after } of BACK_TABLE) {
    test(row, async ({ page }) => {
      await setUp(page);
      await settle(page);
      expect(await press(page)).toBe(handled);
      await after(page);
    });
  }

  test('a sequence: item → Inventory → Dashboard → leave', async ({ page }) => {
    await openAndroid(page);
    await expect(page.getByTestId('page-dashboard')).toBeVisible();
    await page.getByTestId('tab-inventory').click();
    await page.getByTestId('inventory-row').first().click();
    await expect(page.getByTestId('page-item')).toBeVisible();
    await settle(page);
    expect(await press(page)).toBe(true);
    await expect(page.getByTestId('page-inventory')).toBeVisible();
    await settle(page);
    expect(await press(page)).toBe(true);
    await expect(page).toHaveURL(/\/tabs\/dashboard/);
    await settle(page);
    expect(await press(page)).toBe(false);
  });
});

test.describe('haptics map (§10.8.3)', () => {
  test('selection on single-tap answers and steppers, success on Saved, nothing else', async ({ page }) => {
    await openAndroid(page);
    await page.getByTestId('scan-fab').click();
    await page.getByTestId('scan-no-barcode').click();
    await page.getByTestId('no-barcode-item').click();
    await page.getByTestId('add-name').fill('Velas');
    await page.getByTestId('add-continue').click();
    expect((await calls(page)).haptics).toEqual([]);
    await page.getByTestId('cat-cat_tools_other').click();
    await page.getByTestId('no-expiry').click();
    await page.getByTestId('qty-plus').click();
    await page.getByTestId('qty-done').click();
    await page.getByTestId('loc-loc_pantry').click();
    await expect(page.getByTestId('add-saved')).toBeVisible();
    await expect
      .poll(async () => (await calls(page)).haptics)
      .toEqual(['selection', 'selection', 'selection', 'selection', 'success']);
    // §13.3: the Saved screen's tile (toolbox for "Tools & other").
    await expect(page.getByTestId('saved-art')).toHaveAttribute('data-illustration', 'toolbox');
    await settle(page);
    await page.screenshot({ path: `${SHOTS}/saved-tile-md.png` });
  });

  test('Saved tile, iOS screenshot', async ({ page }) => {
    await freezeClock(page);
    await page.goto(`${FLAGS}/?seed=sample&fake=off&mode=ios`);
    await page.getByTestId('tab-scan').click();
    await page.getByTestId('scan-no-barcode').click();
    await page.getByTestId('no-barcode-item').click();
    await page.getByTestId('add-name').fill('Velas');
    await page.getByTestId('add-continue').click();
    await page.getByTestId('cat-cat_light_power').click();
    await page.getByTestId('no-expiry').click();
    await page.getByTestId('qty-done').click();
    await page.getByTestId('loc-loc_pantry').click();
    await expect(page.getByTestId('saved-art')).toHaveAttribute('data-illustration', 'headlamp');
    await settle(page);
    await page.screenshot({ path: `${SHOTS}/saved-tile-ios.png` });
  });
});

test.describe('status bar, splash and theme colour (§10.8 rule 8, §12.2)', () => {
  test('follows the theme; Scan keeps light text; the splash is hidden once', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'light' });
    await freezeClock(page);
    await page.goto(`${FLAGS}/?seed=sample&fake=off,platform&platform=ios&mode=ios`);
    await expect(page.getByTestId('page-dashboard')).toBeVisible();
    await expect.poll(async () => (await calls(page)).splashHidden).toBe(1);
    expect((await calls(page)).statusBar.at(-1)).toBe('light');
    const bg = await page.evaluate(() => document.querySelector('meta[name="theme-color"]')?.getAttribute('content'));
    await page.getByTestId('tab-scan').click();
    await expect(page.getByTestId('page-scan')).toBeVisible();
    await expect.poll(async () => (await calls(page)).statusBar.at(-1)).toBe('dark');
    expect(
      await page.evaluate(() => document.querySelector('meta[name="theme-color"]')?.getAttribute('content')),
    ).toBe('#0c1210');
    await settle(page);
    await page.screenshot({ path: `${SHOTS}/scan-status-bar-ios.png` });
    await page.getByTestId('tab-dashboard').click();
    await expect.poll(async () => (await calls(page)).statusBar.at(-1)).toBe('light');
    expect(
      await page.evaluate(() => document.querySelector('meta[name="theme-color"]')?.getAttribute('content')),
    ).toBe(bg);
    expect((await calls(page)).splashHidden).toBe(1);
  });

  test('the page background is the theme colour before the app paints (no white flash)', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    // Hold the app bundle back: only theme-init.js has run.
    await page.route('**/assets/index-*.js', (route) => route.abort());
    await page.goto(`${PROD}/`, { waitUntil: 'domcontentloaded' });
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor)).toBe(
      'rgb(14, 20, 18)',
    );
  });
});

test.describe('md: the Scan FAB never covers content', () => {
  test('the end of the Dashboard scrolls clear of the FAB', async ({ page }) => {
    await openAndroid(page);
    await expect(page.getByTestId('dashboard')).toBeVisible();
    await settle(page);
    await page.waitForTimeout(300);
    await page.evaluate(async () => {
      const content = document.querySelector<HTMLIonContentElement>('[data-testid="page-dashboard"] ion-content');
      await content?.scrollToBottom(0);
    });
    await page.waitForTimeout(200);
    const { fabTop, lastBottom } = await page.evaluate(() => {
      const fab = document.querySelector('[data-testid="scan-fab"]')!.getBoundingClientRect();
      const dash = document.querySelector('[data-testid="dashboard"]')!;
      const last = Array.from(dash.querySelectorAll('*'))
        .filter((el) => (el.textContent ?? '').trim() && el.getBoundingClientRect().height > 0)
        .map((el) => el.getBoundingClientRect().bottom);
      return { fabTop: fab.top, lastBottom: Math.max(...last) };
    });
    expect(lastBottom).toBeLessThanOrEqual(fabTop);
  });
});

test.describe('keyboard avoidance (Android resize; T20)', () => {
  // The software keyboard takes ~40 % of the screen; with adjustResize the WebView gets shorter.
  const KEYBOARD = 336;

  test('Name step: no layout jump, the input and Continue stay above the keyboard', async ({ page }) => {
    await openAndroid(page);
    await page.getByTestId('scan-fab').click();
    await page.getByTestId('scan-no-barcode').click();
    await page.getByTestId('no-barcode-item').click();
    const input = page.getByTestId('add-name');
    await input.focus();
    await settle(page);
    const headingBefore = await page.locator('[data-testid="add-flow"] h1').boundingBox();
    await page.setViewportSize({ width: 390, height: 844 - KEYBOARD });
    await page.waitForTimeout(250);
    const headingAfter = await page.locator('[data-testid="add-flow"] h1').boundingBox();
    expect(Math.abs((headingAfter?.y ?? 0) - (headingBefore?.y ?? 0))).toBeLessThanOrEqual(1);
    for (const target of [input, page.getByTestId('add-continue')]) {
      const box = await target.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.y).toBeGreaterThanOrEqual(0);
      expect(box!.y + box!.height).toBeLessThanOrEqual(844 - KEYBOARD);
    }
    await expect(input).toBeFocused();
  });

  test('edit form: the focused field and Save stay visible', async ({ page }) => {
    await openAndroid(page, '/tabs/inventory/p_leite');
    await page.getByTestId('item-edit').click();
    await expect(page.getByTestId('edit-sheet')).toBeVisible();
    await settle(page);
    const fields = page.locator('[data-testid="edit-form"] input[type="text"], [data-testid="edit-form"] input:not([type])');
    const last = fields.last();
    await last.focus();
    await page.setViewportSize({ width: 390, height: 844 - KEYBOARD });
    await page.waitForTimeout(250);
    await last.focus();
    await last.evaluate((el) => el.scrollIntoView({ block: 'nearest' }));
    const box = await last.boundingBox();
    expect(box!.y).toBeGreaterThanOrEqual(0);
    expect(box!.y + box!.height).toBeLessThanOrEqual(844 - KEYBOARD);
    const save = await page.getByTestId('edit-save').boundingBox();
    expect(save!.y).toBeGreaterThanOrEqual(0);
    expect(save!.y + save!.height).toBeLessThanOrEqual(844 - KEYBOARD);
  });
});

test.describe('openExternal (§10.8 rule 5)', () => {
  test('a link opens outside the app (fake platform records it)', async ({ page }) => {
    await openAndroid(page, '/tabs/settings/about');
    await page.getByTestId('about-source').click();
    await expect.poll(async () => (await calls(page)).opened.length).toBe(1);
    expect((await calls(page)).opened[0]).toMatch(/^https:\/\//);
    await expect(page.getByTestId('page-about')).toBeVisible();
  });

  test('web: the link opens a new browsing context, the app stays where it was', async ({ page, context }) => {
    await freezeClock(page);
    await page.goto(`${FLAGS}/tabs/settings/about?seed=sample&fake=off&mode=md`);
    await expect(page.getByTestId('page-about')).toBeVisible();
    // Answer the outside request locally: no test may reach another host.
    await context.route(/^https:\/\/(?!localhost)/, (route) => route.fulfill({ body: 'ok' }));
    const popup = context.waitForEvent('page');
    await page.getByTestId('about-source').click();
    const opened = await popup;
    expect(opened.url()).toMatch(/^https:\/\//);
    expect(page.url()).toContain('/tabs/settings/about');
    // noopener: the new page cannot reach back into the app.
    expect(await opened.evaluate(() => window.opener)).toBeNull();
  });
});

// T23 review: on Expiring the status badges wrapped one character per line (`overflow-wrap:
// anywhere` let the row squeeze them). They wrap between words only, so each keeps at least the
// width of its longest word.
for (const locale of ['pseudo=1', 'lang=de', 'lang=pt-PT'] as const) {
  test(`Expiring badges stay readable at 360 px (${locale})`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await freezeClock(page);
    await page.goto(`${FLAGS}/tabs/expiring?seed=sample&fake=off&mode=ios&${locale}`);
    await expect(page.getByTestId('expiring-row').first()).toBeVisible();
    await settle(page);
    const badges = await page.evaluate(() =>
      Array.from(document.querySelectorAll<HTMLElement>('[data-testid="page-expiring"] .mp-bd')).map((badge) => {
        const range = document.createRange();
        range.selectNodeContents(badge);
        // Each word must sit on a single line: no word is wider than the badge's text box.
        const words = (badge.textContent ?? '').trim().split(/\s+/);
        const probe = document.createElement('span');
        probe.style.cssText = 'position:absolute;visibility:hidden;white-space:nowrap;font:inherit';
        badge.append(probe);
        const longest = Math.max(...words.map((w) => ((probe.textContent = w), probe.getBoundingClientRect().width)));
        probe.remove();
        const style = getComputedStyle(badge);
        const inner = badge.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
        return { text: badge.textContent, longest, inner };
      }),
    );
    expect(badges.length).toBeGreaterThan(0);
    for (const b of badges) expect(b.inner, `"${b.text}"`).toBeGreaterThanOrEqual(Math.floor(b.longest));
    if (locale === 'pseudo=1') await page.screenshot({ path: `${SHOTS}/expiring-badges-pseudo-360.png` });
  });
}

// T23 review: iOS Settings scrolled showed an empty navigation bar.
test('iOS Settings: the large title collapses into the bar when scrolled', async ({ page }) => {
  await freezeClock(page);
  await page.goto(`${FLAGS}/tabs/settings?seed=sample&fake=off&mode=ios`);
  await expect(page.getByTestId('page-settings')).toBeVisible();
  const barTitle = page.getByTestId('page-settings').getByTestId('settings-bar-title');
  await expect(barTitle).toHaveAttribute('data-shown', 'false');
  // Scroll until the bar title shows (the first scroll may land before Ionic listens to it).
  await expect(async () => {
    await page.evaluate(async () => {
      const content = document.querySelector<HTMLIonContentElement>('[data-testid="page-settings"] ion-content');
      await content?.scrollToPoint(0, 300, 0);
      await content?.scrollToPoint(0, 310, 0);
    });
    await expect(barTitle).toHaveAttribute('data-shown', 'true', { timeout: 500 });
  }).toPass();
  await expect(barTitle).toHaveText('Settings');
  await expect(barTitle).toHaveCSS('opacity', '1');
  await page.evaluate(() => document.fonts.ready);
  // The Appearance segments keep whole words ("System", not "Syste m").
  for (const button of await page.locator('[data-testid="page-settings"] .mp-onb-seg button').all()) {
    expect(await button.evaluate((b) => b.getBoundingClientRect().height)).toBeLessThan(50);
  }
  await page.screenshot({ path: `${SHOTS}/settings-scrolled-ios.png` });
  await page.evaluate(async () => {
    const content = document.querySelector<HTMLIonContentElement>('[data-testid="page-settings"] ion-content');
    await content?.scrollToPoint(0, 0, 0);
  });
  await expect(barTitle).toHaveAttribute('data-shown', 'false');
});
