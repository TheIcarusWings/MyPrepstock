// SPDX-License-Identifier: GPL-3.0-only
// Tab labels in a real long language (T20, for T32). The `de` locale is still an English placeholder,
// so its common.json is served with German-length navigation labels, and the tab bar (iOS) and the
// navigation bar (md) are checked at 360 px: every label on one line, inside its button, never cut
// or broken inside a word. Screenshots at 390×844 go to tests/screenshots/t20/.
import { expect, test, type Page } from '@playwright/test';
import { freezeClock } from './clock';
import { FLAGS } from './ports';

const SHOTS = 'tests/screenshots/t20';

// The pack files are fetched by the page, not served from the service worker's cache.
test.use({ serviceWorkers: 'block', deviceScaleFactor: 1 });

/** Plausible German labels, longest first: what a translator would write for the full keys. */
const GERMAN_NAV = {
  dashboard: 'Übersicht',
  inventory: 'Inventar',
  scan: 'Scannen',
  expiring: 'Ablaufende Artikel',
  settings: 'Einstellungen',
};
/**
 * The short keys (`nav.tabShort.*`) a translator fills for the bar. With the full names above the
 * iOS bar broke "Ablaufende" and "Einstellungen" over lines and cut them off at the bottom (before
 * screenshots: tests/screenshots/t20/tab-labels-de-before-*-360.png).
 */
const GERMAN_TAB_SHORT = {
  dashboard: 'Übersicht',
  inventory: 'Inventar',
  scan: 'Scannen',
  expiring: 'Ablauf',
  settings: 'Optionen',
};

async function germanLabels(page: Page): Promise<void> {
  // Placeholder packs share their (identical) hashed files, so de's common.json may live under
  // another language's folder: only `de` is loaded in these tests (en is bundled).
  await page.route('**/assets/i18n/*/common-*.json', async (route) => {
    const response = await route.fetch();
    const data = (await response.json()) as { nav: Record<string, unknown> };
    data.nav = { ...data.nav, ...GERMAN_NAV };
    data.nav.tabShort = GERMAN_TAB_SHORT;
    await route.fulfill({ response, json: data });
  });
}

interface LabelBox {
  tab: string;
  text: string;
  lines: number;
  fits: boolean;
  ariaLabel: string | null;
}

function measureLabels(): LabelBox[] {
  return Array.from(document.querySelectorAll<HTMLElement>('ion-tab-button')).map((button) => {
    const label = button.querySelector<HTMLElement>('ion-label');
    if (!label) return { tab: '', text: '', lines: 0, fits: false, ariaLabel: null };
    const lineHeight = parseFloat(getComputedStyle(label).lineHeight) || label.offsetHeight;
    const rect = label.getBoundingClientRect();
    const box = button.getBoundingClientRect();
    return {
      tab: button.getAttribute('tab') ?? '',
      text: (label.textContent ?? '').trim(),
      lines: Math.round(rect.height / lineHeight),
      fits: rect.left >= box.left - 0.5 && rect.right <= box.right + 0.5 && label.scrollWidth <= label.clientWidth + 1,
      // Ionic moves the host's aria-label onto the anchor in its shadow root.
      ariaLabel:
        button.shadowRoot?.querySelector('a, button')?.getAttribute('aria-label') ??
        button.getAttribute('aria-label'),
    };
  });
}

for (const mode of ['ios', 'md'] as const) {
  test.describe(`tab labels in German, ${mode}`, () => {
    test('at 360 px every short label sits on one line; the full name is the accessible name', async ({ page }) => {
      await page.setViewportSize({ width: 360, height: 800 });
      await freezeClock(page);
      await germanLabels(page);
      await page.goto(`${FLAGS}/?seed=sample&fake=off&lang=de&mode=${mode}`);
      await expect(page.getByTestId('page-dashboard')).toBeVisible();
      const bar = page.getByTestId(mode === 'ios' ? 'tab-bar' : 'nav-bar');
      await expect(bar).toContainText(GERMAN_TAB_SHORT.settings);
      const labels = await page.evaluate(measureLabels);
      expect(labels.length).toBe(mode === 'ios' ? 5 : 4);
      for (const label of labels) {
        const tab = label.tab as keyof typeof GERMAN_NAV;
        expect(label.text, label.tab).toBe(GERMAN_TAB_SHORT[tab]);
        expect(label.lines, `${label.tab} "${label.text}" lines`).toBe(1);
        expect(label.fits, `${label.tab} "${label.text}" fits its button`).toBe(true);
        // Screen readers hear the full name.
        // (Expiring adds its badge: "Ablaufende Artikel, 3 to act on".)
        expect(label.ariaLabel?.split(', ')[0], label.tab).toBe(GERMAN_NAV[tab]);
      }
    });

    test('screenshot at 390×844', async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await freezeClock(page);
      await germanLabels(page);
      await page.goto(`${FLAGS}/?seed=sample&fake=off&lang=de&mode=${mode}`);
      await expect(page.getByTestId('page-dashboard')).toBeVisible();
      await expect(page.getByTestId(mode === 'ios' ? 'tab-bar' : 'nav-bar')).toContainText(
        GERMAN_TAB_SHORT.settings,
      );
      await page.waitForTimeout(300);
      await page.screenshot({ path: `${SHOTS}/tab-labels-de-${mode}.png` });
    });
  });
}

// pt-PT (T23 review): "Definições" touched the right edge of the iOS tab bar.
for (const mode of ['ios', 'md'] as const) {
  test(`pt-PT tab labels keep clear of the screen edges at 360 px, ${mode}`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await freezeClock(page);
    await page.goto(`${FLAGS}/?seed=sample&fake=off&lang=pt-PT&mode=${mode}`);
    await expect(page.getByTestId('page-dashboard')).toBeVisible();
    await expect(page.getByTestId(mode === 'ios' ? 'tab-bar' : 'nav-bar')).toContainText('Definições');
    const edges = await page.evaluate(() =>
      Array.from(document.querySelectorAll('ion-tab-button ion-label')).map((label) => {
        const r = label.getBoundingClientRect();
        return { text: label.textContent, left: r.left, right: document.documentElement.clientWidth - r.right };
      }),
    );
    for (const edge of edges) {
      expect(edge.left, `${edge.text} left`).toBeGreaterThanOrEqual(3.5);
      expect(edge.right, `${edge.text} right`).toBeGreaterThanOrEqual(3.5);
    }
    if (mode === 'ios') await page.screenshot({ path: `${SHOTS}/tab-labels-pt-ios-360.png` });
  });
}
