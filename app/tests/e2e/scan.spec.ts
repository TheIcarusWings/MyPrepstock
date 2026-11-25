// SPDX-License-Identifier: GPL-3.0-only
// Scan screen against the production build (docs/architecture.md 10.1 rule 2, 19 T14): the engine
// initialises from the app's own .wasm, never from a CDN, also with the PWA offline; manual entry
// (E1) works in a real browser. This browser has no camera, so the screen shows R3 (or R2).
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { completeOnboarding } from './onboarding-helper';
import { freezeClock } from './clock';
import { FLAGS, PROD_HOST } from './ports';

const ORIGIN_HOST = PROD_HOST;

/** Every http(s)/ws host the context talks to, and every .wasm URL requested. */
function recordNetwork(context: BrowserContext) {
  const hosts = new Set<string>();
  const wasm: string[] = [];
  context.on('request', (request) => {
    const url = new URL(request.url());
    if (['http:', 'https:', 'ws:', 'wss:'].includes(url.protocol)) hosts.add(url.host);
    if (url.pathname.endsWith('.wasm')) wasm.push(request.url());
  });
  return { hosts, wasm };
}

function recordProblems(page: Page): string[] {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(message.text());
  });
  return problems;
}

async function engineReady(page: Page) {
  const screen = page.locator('.mp-scan');
  await expect(screen).toHaveAttribute('data-engine', 'ready', { timeout: 15_000 });
}

test('the production build loads Scan and the engine from localhost only', async ({
  page,
  context,
}) => {
  const net = recordNetwork(context);
  const problems = recordProblems(page);

  await completeOnboarding(page);
  await freezeClock(page);
  await page.goto('/scan');
  await expect(page.getByTestId('page-scan')).toBeVisible();
  await engineReady(page);

  // Rule 11: the two secondary actions are there whatever the camera state.
  await expect(page.getByTestId('scan-manual')).toBeVisible();
  await expect(page.getByTestId('scan-no-barcode')).toBeVisible();

  expect(net.wasm.length).toBeGreaterThan(0);
  for (const url of net.wasm) expect(new URL(url).host).toBe(ORIGIN_HOST);
  expect([...net.hosts].filter((h) => h !== ORIGIN_HOST)).toEqual([]);
  // A headless browser without a camera may log the getUserMedia failure; nothing else.
  expect(problems.filter((p) => !/getUserMedia|Requested device not found/i.test(p))).toEqual([]);
});

test('the engine is not part of the initial page load', async ({ page }) => {
  // `/` goes to Welcome on an empty database (start-up gate): finish the setup to reach the tabs.
  await completeOnboarding(page);
  await expect(page.getByTestId('page-dashboard')).toBeVisible();
  await page.waitForLoadState('networkidle');
  // The service worker precaches it in the background; the page itself never loads it.
  const scripts = await page.evaluate(() =>
    performance
      .getEntriesByType('resource')
      .map((e) => e.name)
      .filter((n) => /zxing/.test(n)),
  );
  expect(scripts).toEqual([]);
});

test('with the PWA offline after one visit, the scanner still initialises', async ({
  page,
  context,
}) => {
  const net = recordNetwork(context);
  // `/` goes to Welcome on an empty database (start-up gate): finish the setup to reach the tabs.
  await completeOnboarding(page);
  await expect(page.getByTestId('page-dashboard')).toBeVisible();
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null, undefined, {
    timeout: 10_000,
  });

  await context.setOffline(true);
  await freezeClock(page);
  await page.goto('/scan');
  await expect(page.getByTestId('page-scan')).toBeVisible();
  await engineReady(page);
  // The app knows it is offline (the O2 card itself is covered by the UI tests; this headless
  // browser has no camera, so the screen shows R3, which replaces the viewfinder and the card).
  expect(await page.evaluate(() => navigator.onLine)).toBe(false);

  expect([...net.hosts].filter((h) => h !== ORIGIN_HOST)).toEqual([]);
  for (const url of net.wasm) expect(new URL(url).host).toBe(ORIGIN_HOST);
});

test('E1: a bad check digit can be used anyway; a valid code goes straight to the add flow', async ({
  page,
}) => {
  // The test-flag build with the fake Open Food Facts transport: a code that reaches the add flow
  // is looked up, and nothing may leave localhost.
  await freezeClock(page);
  await page.goto(`${FLAGS}/?seed=sample&fake=off&mode=ios`);
  await expect(page.getByTestId('page-dashboard')).toBeVisible();
  await page.getByTestId('tab-scan').click();
  await expect(page.getByTestId('page-scan')).toBeVisible();

  await page.getByTestId('scan-manual').click();
  const field = page.getByLabel('Barcode number');
  await expect(field).toBeVisible();
  await field.fill('4006381333932');
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('alert')).toHaveText(
    'That does not look like a barcode. Check the number under the bars.',
  );
  await page.getByRole('button', { name: 'Use it anyway' }).click();
  await expect(page.getByTestId('page-add')).toBeVisible();
  await expect(page.getByTestId('nf-name-it')).toBeVisible();

  // Back to the scanner (Scan again), then a valid code goes through without the alert.
  await page.getByTestId('nf-scan-again').click();
  await expect(page.getByTestId('page-scan')).toBeVisible();
  await page.getByTestId('scan-manual').click();
  await page.getByLabel('Barcode number').fill('96385074');
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByTestId('page-add')).toBeVisible();
  await expect(page.getByTestId('nf-name-it')).toBeVisible();
});

test('"Add without barcode" offers an item or a self-filled water container', async ({ page }) => {
  await completeOnboarding(page);
  await freezeClock(page);
  await page.goto('/scan');
  await page.getByTestId('scan-no-barcode').click();
  await expect(page.getByRole('button', { name: 'An item' })).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'A water container you fill yourself' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByRole('button', { name: 'An item' })).toBeHidden();
});
