// SPDX-License-Identifier: GPL-3.0-only
// Review screenshots of the Expiring screen (T11): 390 x 844, scale 1, on the canvas sample household
// (`?seed=sample`, 24 Nov 2026): iOS light, iOS dark, Material light (artboard Expiring), a swiped row
// and the empty state. Uses the dev server because `?mode=` and `?seed=` exist only in development
// builds. Output: tests/screenshots/t11/*.png
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const root = fileURLToPath(new URL('..', import.meta.url));
const outDir = `${root}tests/screenshots/t11`;
const port = 5177;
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

async function shoot(browser, { name, mode, theme, empty = false, after }) {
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
  if (empty) {
    // A new install: go through the real setup screens, then open the tab.
    await page.goto(`${base}/?mode=${mode}`);
    await page.getByTestId('get-started').click();
    await page.getByTestId('continue').click();
    await page.getByTestId('finish').click();
  } else {
    await page.goto(`${base}/?seed=sample&mode=${mode}`);
  }
  await page.getByTestId('page-dashboard').waitFor();
  await page.getByTestId('tab-expiring').click();
  await page.getByTestId(empty ? 'expiring-empty' : 'expiring-count').waitFor();
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(700);
  if (after) await after(page);
  await page.screenshot({ path: `${outDir}/${name}.png` });
  await context.close();
}

/** Drags the Leite row left with the mouse: Used / Replaced / More show behind it. */
const swipe = async (page) => {
  const fg = page.locator('[data-batch-id="b_leite_a"] [data-testid="expiring-row-fg"]');
  const box = await fg.boundingBox();
  if (!box) throw new Error('no row');
  const y = box.y + box.height / 2;
  await page.mouse.move(box.x + box.width - 40, y);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width - 120, y, { steps: 6 });
  await page.mouse.move(box.x + box.width - 260, y, { steps: 6 });
  await page.mouse.up();
  await page.waitForTimeout(500);
};

try {
  await waitForServer();
  const browser = await chromium.launch({
    executablePath: process.env.PW_CHROMIUM_PATH || undefined,
  });
  await shoot(browser, { name: 'ios-light', mode: 'ios', theme: 'light' });
  await shoot(browser, { name: 'ios-dark', mode: 'ios', theme: 'dark' });
  await shoot(browser, { name: 'md-light', mode: 'md', theme: 'light' });
  await shoot(browser, { name: 'ios-swiped', mode: 'ios', theme: 'light', after: swipe });
  await shoot(browser, { name: 'ios-empty', mode: 'ios', theme: 'light', empty: true });
  await browser.close();
  console.log(`screenshots written to ${outDir}`);
} finally {
  server.kill();
}
