// SPDX-License-Identifier: GPL-3.0-only
// Review screenshots of item detail (T10): 390 x 844, scale 1, on the canvas sample household
// (`?seed=sample`, 24 Nov 2026). Água mineral in iOS light, iOS dark and Material light (artboard
// Item-Detail), Atum with the Undo toast in iOS and Material (artboard Item-Detail-Undo), and the
// edit sheet. Uses the dev server because `?mode=` and `?seed=` exist only in development builds.
// Output: tests/screenshots/t10/*.png
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const root = fileURLToPath(new URL('..', import.meta.url));
const outDir = `${root}tests/screenshots/t10`;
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

async function shoot(browser, { name, mode, theme, productId, after }) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 1,
    isMobile: true,
    hasTouch: true,
    colorScheme: theme,
    locale: 'en-GB',
  });
  const page = await context.newPage();
  await page.addInitScript((appearance) => {
    window.localStorage.setItem('mp.appearance', appearance);
  }, theme);
  // The first load seeds the sample household; the item is then opened by its own URL.
  await page.goto(`${base}/?seed=sample&mode=${mode}`);
  await page.getByTestId('page-dashboard').waitFor();
  await page.goto(`${base}/tabs/inventory/${productId}?mode=${mode}`);
  await page.getByTestId('page-item').waitFor();
  await page.getByTestId('item-tiles').waitFor();
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(600);
  if (after) await after(page);
  await page.screenshot({ path: `${outDir}/${name}.png` });
  await context.close();
}

const use = async (page) => {
  await page.getByTestId('use-button').click();
  await page.getByTestId('undo-toast').waitFor();
  await page.waitForTimeout(400);
};

const openEdit = async (page) => {
  await page.getByTestId('item-edit').click();
  await page.getByTestId('edit-form').waitFor();
  await page.waitForTimeout(900); // the sheet slides in
};

try {
  await waitForServer();
  const browser = await chromium.launch({
    executablePath: process.env.PW_CHROMIUM_PATH || undefined,
  });
  await shoot(browser, { name: 'ios-light', mode: 'ios', theme: 'light', productId: 'p_agua15' });
  await shoot(browser, { name: 'ios-dark', mode: 'ios', theme: 'dark', productId: 'p_agua15' });
  await shoot(browser, { name: 'md-light', mode: 'md', theme: 'light', productId: 'p_agua15' });
  await shoot(browser, {
    name: 'ios-undo',
    mode: 'ios',
    theme: 'dark',
    productId: 'p_atum',
    after: use,
  });
  await shoot(browser, {
    name: 'md-undo',
    mode: 'md',
    theme: 'light',
    productId: 'p_atum',
    after: use,
  });
  await shoot(browser, {
    name: 'ios-edit',
    mode: 'ios',
    theme: 'light',
    productId: 'p_agua15',
    after: openEdit,
  });
  await browser.close();
  console.log(`screenshots written to ${outDir}`);
} finally {
  server.kill();
}
