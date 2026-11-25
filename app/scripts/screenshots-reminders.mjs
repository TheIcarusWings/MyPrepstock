// SPDX-License-Identifier: GPL-3.0-only
// Review screenshots of the reminders (T17): 390 x 844, scale 1, iOS mode, light. The reminder ask
// over Saved (artboard Notif-Prepermission), Settings > Reminders allowed (artboard Reminders) and
// with notifications refused (artboard Reminders-Denied), and the Dashboard's in-app reminders
// (§10.3.7). Uses the dev server because `?seed=`, `?fake=` and `?platform=` exist only in
// development builds; the native target is a fake platform with the fake notification backend.
// Output: tests/screenshots/t17/*.png
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const root = fileURLToPath(new URL('..', import.meta.url));
const outDir = `${root}tests/screenshots/t17`;
const port = Number(process.env.SHOT_PORT || 5683);
const base = `http://localhost:${port}`;
const NATIVE = 'fake=platform,notifications,off&platform=ios&mode=ios';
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

async function shoot(browser, name, { query, init, run }) {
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
    if (options) window.__mpFakeNotificationsOptions = options;
  }, init ?? null);
  await page.goto(`${base}/?${query}`);
  await run(page);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${outDir}/${name}.png` });
  await context.close();
}

const pad = (n) => String(n).padStart(2, '0');

/** Onboarding, then Água mineral 1.5 L by hand: Water, Mar 2027, 8 bottles, Pantry. */
async function firstDatedSave(page) {
  await page.getByTestId('get-started').click();
  await page.getByTestId('continue').click();
  await page.getByTestId('finish').click();
  await page.getByTestId('page-dashboard').waitFor();
  await page.getByTestId('tab-scan').click();
  await page.getByTestId('scan-no-barcode').click();
  await page.getByRole('button', { name: 'An item' }).click();
  await page.getByTestId('add-name').fill('Água mineral 1.5 L');
  await page.getByTestId('add-continue').click();
  await page.getByTestId('cat-cat_water').click();
  const shown = Number(await page.getByTestId('year').textContent());
  for (let y = shown; y < 2027; y++) await page.getByRole('button', { name: 'Next year' }).click();
  for (let y = shown; y > 2027; y--) await page.getByRole('button', { name: 'Previous year' }).click();
  await page.getByTestId(`month-${pad(3)}`).click();
  for (let i = 1; i < 8; i++) await page.getByTestId('qty-plus').click();
  await page.getByTestId('qty-done').click();
  await page.getByTestId('loc-loc_pantry').click();
  await page.getByTestId('prepermission-sheet').waitFor();
}

async function openReminders(page) {
  await page.getByTestId('page-dashboard').waitFor();
  await page.getByTestId('tab-settings').click();
  await page.getByTestId('row-reminders').click();
  await page.getByTestId('page-reminders').waitFor();
  await page.getByTestId('thresholds').waitFor();
}

try {
  await waitForServer();
  const browser = await chromium.launch({
    executablePath: process.env.PW_CHROMIUM_PATH || undefined,
  });

  await shoot(browser, '1-prepermission-ios', { query: NATIVE, run: firstDatedSave });

  await shoot(browser, '2-reminders-ios', {
    query: `seed=sample&${NATIVE}`,
    run: async (page) => {
      await openReminders(page);
      const allow = page.getByRole('switch', { name: 'Allow reminders' });
      await allow.click();
      await page.waitForFunction(
        () => document.querySelector('[data-testid="switch-allow"]')?.getAttribute('aria-checked') === 'true',
      );
    },
  });

  await shoot(browser, '3-reminders-denied-ios', {
    query: `seed=sample&${NATIVE}`,
    init: { permission: 'denied' },
    run: async (page) => {
      await openReminders(page);
      await page.getByTestId('denied-banner').waitFor();
    },
  });

  await shoot(browser, '4-dashboard-in-app-ios', {
    query: 'seed=sample&fake=off&mode=ios',
    run: async (page) => {
      await page.getByTestId('page-dashboard').waitFor();
      await page.getByTestId('reminder-row').first().waitFor();
      // The card sits under the headline and the actions: bring it to the top of the screen.
      await page.evaluate(async () => {
        const content = document.querySelector('ion-content');
        const card = document.querySelector('[data-testid="dashboard-reminders"]');
        if (content && card) await content.scrollToPoint?.(0, card.getBoundingClientRect().top - 120, 0);
      });
    },
  });

  await browser.close();
  console.log(`Screenshots written to ${outDir}`);
} finally {
  server.kill();
}
