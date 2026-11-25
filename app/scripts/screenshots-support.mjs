// SPDX-License-Identifier: GPL-3.0-only
// Review screenshots of the iOS tip jar (T21, artboard Support-Sheet): 390 x 844, scale 1, iOS mode,
// light, on the fake iOS platform (`?fake=platform&platform=ios`), which brings the fake
// PurchasesService (src/services/purchases/index.ts). The prices shown are the fake's; the real app
// shows what StoreKit returns. Uses the dev server because `?fake=` exists only in development builds.
// Output: tests/screenshots/t21/{support-prices,support-thanks,support-unavailable}.png
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const root = fileURLToPath(new URL('..', import.meta.url));
const outDir = `${root}tests/screenshots/t21`;
const port = Number(process.env.SHOT_PORT || 5179);
const base = `http://localhost:${port}`;
mkdirSync(outDir, { recursive: true });

const server = spawn(
  process.execPath,
  ['node_modules/vite/bin/vite.js', '--port', String(port), '--strictPort'],
  { cwd: root, stdio: 'ignore' },
);

async function waitForServer() {
  for (let i = 0; i < 150; i++) {
    try {
      if ((await fetch(base)).ok) return;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error('dev server did not start');
}

async function shoot(browser, { name, purchases = {}, after }) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 1,
    isMobile: true,
    hasTouch: true,
    colorScheme: 'light',
    locale: 'en-GB',
  });
  const page = await context.newPage();
  await page.addInitScript((options) => {
    window.localStorage.setItem('mp.appearance', 'light');
    window.__mpFakePurchasesOptions = options;
  }, purchases);
  await page.goto(`${base}/?seed=sample&fake=platform,off&platform=ios&mode=ios`);
  await page.getByTestId('page-dashboard').waitFor();
  await page.getByTestId('tab-settings').click();
  await page.getByTestId('row-household').waitFor();
  await page.evaluate(() => {
    const content = document.querySelector('[data-testid=page-settings] ion-content');
    return content?.scrollToBottom?.(0);
  });
  await page.waitForTimeout(400);
  await page.getByTestId('row-support').click();
  await page.getByTestId('support-sheet').waitFor();
  if (after) await after(page);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${outDir}/${name}.png` });
  await context.close();
}

try {
  await waitForServer();
  const browser = await chromium.launch({
    executablePath: process.env.PW_CHROMIUM_PATH || undefined,
  });
  await shoot(browser, {
    name: 'support-prices',
    after: (page) => page.getByTestId('support-price-small').getByText('€0.99').waitFor(),
  });
  await shoot(browser, {
    name: 'support-thanks',
    after: async (page) => {
      await page.getByTestId('support-buy-medium').click();
      await page.getByTestId('support-thanks').waitFor();
    },
  });
  await shoot(browser, {
    name: 'support-unavailable',
    purchases: { load: 'unavailable' },
    after: (page) => page.getByTestId('support-unavailable').waitFor(),
  });
  await browser.close();
  console.log(`screenshots written to ${outDir}`);
} finally {
  server.kill();
}
