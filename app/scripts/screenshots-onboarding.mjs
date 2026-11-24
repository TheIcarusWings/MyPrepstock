// SPDX-License-Identifier: GPL-3.0-only
// Review screenshots of the onboarding screens (task T7): 390 x 844, scale 1, empty database.
// Welcome, Household and Preferences in iOS light and dark, and Preferences in Material light.
// The Household screen is shown with the artboard's household (2 adults, 1 child, 1 dog), set up by
// tapping the real controls. Uses the dev server (the `?mode=` flag exists only in development
// builds, src/devFlags.ts). Output: tests/screenshots/t7/
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const root = fileURLToPath(new URL('..', import.meta.url));
const outDir = `${root}tests/screenshots/t7`;
const port = 5175;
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
      const res = await fetch(base);
      if (res.ok) return;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error('dev server did not start');
}

async function run(browser, mode, theme, shots) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 1,
    isMobile: true,
    hasTouch: true,
    colorScheme: 'light',
    locale: 'en-GB',
  });
  const page = await context.newPage();
  await page.addInitScript((appearance) => window.localStorage.setItem('mp.appearance', appearance), theme);
  await page.goto(`${base}/?mode=${mode}`);
  await page.getByTestId('page-welcome').waitFor();
  const settle = async () => {
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(900); // let the page transition settle
  };
  const shot = async (name) => {
    await settle();
    await page.screenshot({ path: `${outDir}/${mode}-${theme}-${name}.png` });
  };
  if (shots.includes('welcome')) await shot('welcome');

  await page.getByTestId('get-started').click();
  await page.getByTestId('page-household').waitFor();
  await page.getByRole('button', { name: 'One child more' }).click();
  await page.getByTestId('add-pet').click();
  await page.getByTestId('pet-1').waitFor();
  await page.getByTestId('target-water').filter({ hasText: '70 L' }).waitFor();
  if (shots.includes('household')) await shot('household');

  await page.getByTestId('continue').click();
  await page.getByTestId('page-preferences').waitFor();
  if (shots.includes('preferences')) await shot('preferences');
  await context.close();
}

try {
  await waitForServer();
  const browser = await chromium.launch({
    executablePath: process.env.PW_CHROMIUM_PATH || undefined,
  });
  for (const theme of ['light', 'dark']) {
    await run(browser, 'ios', theme, ['welcome', 'household', 'preferences']);
  }
  await run(browser, 'md', 'light', ['preferences']);
  await browser.close();
  console.log(`screenshots written to ${outDir}`);
} finally {
  server.kill();
}
