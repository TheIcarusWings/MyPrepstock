// SPDX-License-Identifier: GPL-3.0-only
// Review screenshots of the shell: 390 x 844, scale 1, iOS and Material mode, light and dark.
// Uses the dev server because the `?mode=` flag exists only in development builds
// (src/devFlags.ts). Output: tests/screenshots/t2/{ios,md}-{light,dark}.png
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const root = fileURLToPath(new URL('..', import.meta.url));
const outDir = `${root}tests/screenshots/t2`;
const port = 5174;
const base = `http://localhost:${port}`;

mkdirSync(outDir, { recursive: true });

const server = spawn(
  process.execPath,
  ['node_modules/vite/bin/vite.js', '--port', String(port), '--strictPort'],
  {
    cwd: root,
    stdio: 'ignore',
  },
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

try {
  await waitForServer();
  const browser = await chromium.launch({
    executablePath: process.env.PW_CHROMIUM_PATH || undefined,
  });
  for (const mode of ['ios', 'md']) {
    for (const theme of ['light', 'dark']) {
      const context = await browser.newContext({
        viewport: { width: 390, height: 844 },
        deviceScaleFactor: 1,
        isMobile: true,
        hasTouch: true,
        colorScheme: 'light',
      });
      const page = await context.newPage();
      await page.addInitScript(
        (appearance) => window.localStorage.setItem('mp.appearance', appearance),
        theme,
      );
      await page.goto(`${base}/?mode=${mode}`);
      await page.getByTestId('page-dashboard').waitFor();
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(800); // let the page transition settle
      await page.screenshot({ path: `${outDir}/${mode}-${theme}.png` });
      await context.close();
    }
  }
  await browser.close();
  console.log(`screenshots written to ${outDir}`);
} finally {
  server.kill();
}
