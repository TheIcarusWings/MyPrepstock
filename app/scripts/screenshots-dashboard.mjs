// SPDX-License-Identifier: GPL-3.0-only
// Review screenshots of the Dashboard (T8): 390 x 844, scale 1, against the canvas artboards.
//   ios-light, ios-dark, pt-light (iOS, pt-PT), md-light, empty-light.
// Uses the dev server because `?mode=` and `?seed=sample` exist only in development builds
// (src/devFlags.ts). The language is switched in the page after the sample household has loaded.
// Output: tests/screenshots/t8/*.png
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const root = fileURLToPath(new URL('..', import.meta.url));
const outDir = `${root}tests/screenshots/t8`;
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

async function newPage(browser, theme) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 1,
    isMobile: true,
    hasTouch: true,
    colorScheme: 'light',
  });
  const page = await context.newPage();
  await page.addInitScript((appearance) => window.localStorage.setItem('mp.appearance', appearance), theme);
  return { context, page };
}

async function settle(page) {
  await page.getByTestId('page-dashboard').waitFor();
  await page.getByTestId('dashboard').waitFor();
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(900); // let the page transition settle
}

async function shoot(browser, { name, mode, theme, language, empty }) {
  const { context, page } = await newPage(browser, theme);
  await page.goto(`${base}/?seed=sample&mode=${mode}`);
  await settle(page);
  if (empty) {
    // Keep the household and settings, drop the stock: reopening without the seed flag shows S1.
    await page.evaluate(
      () =>
        new Promise((resolve, reject) => {
          const open = indexedDB.open('myprepstock');
          open.onerror = () => reject(open.error);
          open.onsuccess = () => {
            const db = open.result;
            const tx = db.transaction(['batches', 'products'], 'readwrite');
            tx.objectStore('batches').clear();
            tx.objectStore('products').clear();
            tx.oncomplete = () => {
              db.close();
              resolve();
            };
            tx.onerror = () => reject(tx.error);
          };
        }),
    );
    await page.goto(`${base}/?mode=${mode}`);
    await settle(page);
  }
  if (language) {
    await page.evaluate(async (lng) => {
      const i18n = await import('/src/i18n/index.ts');
      await i18n.setLanguage(lng);
    }, language);
    await page.waitForTimeout(300);
  }
  await page.screenshot({ path: `${outDir}/${name}.png` });
  await context.close();
}

try {
  await waitForServer();
  const browser = await chromium.launch({
    executablePath: process.env.PW_CHROMIUM_PATH || undefined,
  });
  await shoot(browser, { name: 'ios-light', mode: 'ios', theme: 'light' });
  await shoot(browser, { name: 'ios-dark', mode: 'ios', theme: 'dark' });
  await shoot(browser, { name: 'pt-light', mode: 'ios', theme: 'light', language: 'pt-PT' });
  await shoot(browser, { name: 'md-light', mode: 'md', theme: 'light' });
  await shoot(browser, { name: 'empty-light', mode: 'ios', theme: 'light', empty: true });
  await browser.close();
  console.log(`screenshots written to ${outDir}`);
} finally {
  server.kill();
}
