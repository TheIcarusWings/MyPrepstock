// SPDX-License-Identifier: GPL-3.0-only
// Review screenshot of Settings > Language in German, with the community review note under the
// list: 390 x 844, scale 1, on the sample household. Uses the dev server (`?seed=`, `?fake=` exist
// only in development builds).
// Output: tests/screenshots/languages/settings-language-de.png
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const root = fileURLToPath(new URL('..', import.meta.url));
const outDir = `${root}tests/screenshots/languages`;
const port = 5179;
const base = `http://localhost:${port}`;
mkdirSync(outDir, { recursive: true });

const server = spawn(
  process.execPath,
  ['node_modules/vite/bin/vite.js', '--port', String(port), '--strictPort'],
  { cwd: root, stdio: 'ignore' },
);

async function waitForServer() {
  for (let i = 0; i < 300; i++) {
    try {
      if ((await fetch(base)).ok) return;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error('dev server did not start');
}

try {
  await waitForServer();
  const browser = await chromium.launch({
    executablePath: process.env['PW_CHROMIUM_PATH'] || undefined,
  });
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 1,
    isMobile: true,
    hasTouch: true,
    colorScheme: 'light',
    locale: 'en-GB',
  });
  const page = await context.newPage();
  await page.goto(`${base}/?seed=sample&fake=platform,off&platform=ios&mode=ios`);
  await page.getByTestId('page-dashboard').waitFor();
  await page.getByTestId('tab-settings').click();
  await page.getByTestId('page-settings').waitFor();
  await page.getByTestId('row-language').click();
  await page.getByRole('radio', { name: 'Deutsch' }).click();
  await page.getByTestId('row-language').filter({ hasText: 'Deutsch' }).waitFor();
  await page.getByTestId('row-language').click();
  await page.getByTestId('language-review-note').waitFor();
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${outDir}/settings-language-de.png` });
  await browser.close();
} finally {
  server.kill();
}
