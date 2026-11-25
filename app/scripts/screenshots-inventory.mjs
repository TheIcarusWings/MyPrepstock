// SPDX-License-Identifier: GPL-3.0-only
// Review screenshots of the Inventory screen (T9): 390 x 844, scale 1, with the canvas sample
// household (`?seed=sample`) on 24 Nov 2026. iOS light and dark, Material light, the filter sheet,
// the empty state and the "no results" state. Uses the dev server because `?mode=` and `?seed=`
// exist only in development and test builds. Output: tests/screenshots/t9/*.png
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const root = fileURLToPath(new URL('..', import.meta.url));
const outDir = `${root}tests/screenshots/t9`;
const port = 5176;
const base = `http://localhost:${port}`;
mkdirSync(outDir, { recursive: true });

const server = spawn(
  process.execPath,
  ['node_modules/vite/bin/vite.js', '--port', String(port), '--strictPort'],
  { cwd: root, stdio: 'ignore' },
);

async function waitForServer() {
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(base)).ok) return;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error('dev server did not start');
}

async function open(browser, { mode, theme, seed }) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 1,
    isMobile: true,
    hasTouch: true,
    colorScheme: 'light',
  });
  const page = await context.newPage();
  await page.clock.setFixedTime(new Date('2026-11-24T10:00:00Z'));
  await page.addInitScript((appearance) => window.localStorage.setItem('mp.appearance', appearance), theme);
  if (seed) {
    await page.goto(`${base}/tabs/inventory?mode=${mode}&seed=sample`);
  } else {
    // An empty database starts on onboarding (T7): finish it with the defaults, then open the tab.
    await page.goto(`${base}/?mode=${mode}`);
    await page.getByTestId('get-started').click();
    await page.getByTestId('continue').click();
    await page.getByTestId('finish').click();
    await page.getByTestId('page-dashboard').waitFor();
    await page.getByRole('tab', { name: 'Inventory' }).click();
  }
  await page.getByTestId('page-inventory').waitFor();
  await page.getByTestId(seed ? 'inventory-row' : 'inventory-empty').first().waitFor();
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(700);
  return { context, page };
}

async function shot(page, name) {
  await page.screenshot({ path: `${outDir}/${name}.png` });
}

try {
  await waitForServer();
  const browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM_PATH || undefined });

  for (const [name, mode, theme] of [
    ['ios-light', 'ios', 'light'],
    ['ios-dark', 'ios', 'dark'],
    ['md-light', 'md', 'light'],
  ]) {
    const { context, page } = await open(browser, { mode, theme, seed: true });
    await shot(page, name);
    if (name === 'ios-light') {
      await page.getByTestId('filter-button').click();
      await page.getByTestId('filter-sheet').waitFor();
      await page.getByTestId('filter-location-loc_go_bag').click();
      await page.waitForTimeout(700);
      await shot(page, 'filter-sheet');
      await page.getByTestId('filter-done').click();
      await page.waitForTimeout(500);
      await page.getByTestId('inventory-search').fill('radio');
      await page.getByTestId('inventory-no-results').waitFor();
      await page.waitForTimeout(300);
      await shot(page, 'no-results');
    }
    await context.close();
  }

  const empty = await open(browser, { mode: 'ios', theme: 'light', seed: false });
  await shot(empty.page, 'empty');
  await empty.context.close();

  await browser.close();
  console.log(`screenshots written to ${outDir}`);
} finally {
  server.kill();
}
