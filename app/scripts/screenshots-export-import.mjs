// SPDX-License-Identifier: GPL-3.0-only
// Review screenshots of Export & import (T18): 390 x 844, scale 1, iOS mode, on the canvas sample
// household (`?seed=sample`): the page (artboard Export-Import), the preview of the fixture file with
// its 2 conflicts (light and dark), and the error state for a file made by a newer version (E8).
// Uses the dev server because `?mode=`, `?seed=` exist only in development builds.
// Output: tests/screenshots/t18/*.png
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const root = fileURLToPath(new URL('..', import.meta.url));
const outDir = `${root}tests/screenshots/t18`;
const fixtures = `${root}tests/fixtures/import`;
const port = 5178;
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

async function shoot(browser, { name, theme, after }) {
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
  await page.clock.setFixedTime(new Date('2026-11-24T10:00:00Z'));
  await page.goto(`${base}/?seed=sample&fake=platform,off&platform=web&mode=ios`);
  await page.getByTestId('page-dashboard').waitFor();
  await page.getByTestId('tab-settings').click();
  await page.getByTestId('row-export').click();
  await page.getByTestId('page-data').waitFor();
  await page.getByTestId('last-backup').waitFor();
  if (after) await after(page);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${outDir}/${name}.png` });
  await context.close();
}

const choose = async (page, file) => {
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    page.getByTestId('import-choose').click(),
  ]);
  await chooser.setFiles(`${fixtures}/${file}`);
};

const scrollTo = async (page, testId) => {
  await page.getByTestId(testId).waitFor();
  await page.evaluate(() => {
    const content = document.querySelector('[data-testid=page-data] ion-content');
    return content?.scrollToBottom?.(0);
  });
  await page.waitForTimeout(500);
};

try {
  await waitForServer();
  const browser = await chromium.launch({
    executablePath: process.env.PW_CHROMIUM_PATH || undefined,
  });
  await shoot(browser, { name: 'page-ios-light', theme: 'light' });
  await shoot(browser, {
    name: 'preview-conflicts-ios-light',
    theme: 'light',
    after: async (page) => {
      await choose(page, 'fixture-backup.json');
      await scrollTo(page, 'import-apply');
    },
  });
  await shoot(browser, {
    name: 'preview-conflicts-ios-dark',
    theme: 'dark',
    after: async (page) => {
      await choose(page, 'fixture-backup.json');
      await scrollTo(page, 'import-apply');
    },
  });
  await shoot(browser, {
    name: 'error-newer-version-ios-light',
    theme: 'light',
    after: async (page) => {
      await choose(page, 'newer-version.json');
      await scrollTo(page, 'import-error');
    },
  });
  await browser.close();
} finally {
  server.kill();
}
