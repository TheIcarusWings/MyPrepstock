// SPDX-License-Identifier: GPL-3.0-only
// Review screenshots of Settings (T12): 390 x 844, scale 1, on the canvas sample household
// (`?seed=sample`): iOS light and dark and Material light (artboards Settings, Settings-Android), the
// bottom of the iOS list, About, and the Reminders layout (artboard Reminders). Uses the dev server
// because `?mode=`, `?seed=` and `?platform=` exist only in development builds; the Android shot sets
// VITE_DONATION_URL so the Support row shows, as in the artboard.
// Output: tests/screenshots/t12/*.png
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const root = fileURLToPath(new URL('..', import.meta.url));
const outDir = `${root}tests/screenshots/t12`;
const port = 5177;
const base = `http://localhost:${port}`;
mkdirSync(outDir, { recursive: true });

const server = spawn(
  process.execPath,
  ['node_modules/vite/bin/vite.js', '--port', String(port), '--strictPort'],
  {
    cwd: root,
    stdio: 'ignore',
    env: { ...process.env, VITE_DONATION_URL: 'https://example.org/donate' },
  },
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

async function shoot(browser, { name, mode, platform, theme, after, keepScroll = false }) {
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
  await page.goto(`${base}/?seed=sample&fake=platform,off&platform=${platform}&mode=${mode}`);
  await page.getByTestId('page-dashboard').waitFor();
  await page.getByTestId('tab-settings').click();
  await page.getByTestId('page-settings').waitFor();
  await page.getByTestId('row-household').waitFor();
  if (after) await after(page);
  if (!keepScroll) {
    await page.evaluate(() =>
      document.querySelectorAll('ion-content').forEach((c) => c.scrollToTop?.(0)),
    );
  }
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${outDir}/${name}.png` });
  await context.close();
}

/** Turns the reminders on (the artboard shows the schedule) and comes back to the list. */
const remindersOn = async (page) => {
  await page.getByTestId('row-reminders').click();
  await page.getByTestId('page-reminders').waitFor();
  const allow = page.getByRole('switch', { name: 'Allow reminders' });
  if ((await allow.getAttribute('aria-checked')) !== 'true') await allow.click();
  await page.waitForTimeout(300);
  await page.getByTestId('settings-back').click();
  await page.getByTestId('row-household').waitFor();
  await page.waitForTimeout(500);
};

const scrollBottom = async (page) => {
  await page.evaluate(() => {
    const content = document.querySelector('[data-testid=page-settings] ion-content');
    return content?.scrollToBottom?.(0);
  });
  await page.waitForTimeout(500);
};

const openAbout = async (page) => {
  await page.getByTestId('row-licence').click();
  await page.getByTestId('page-about').waitFor();
  await page.getByTestId('licence-list').waitFor();
  await page.waitForTimeout(600);
};

const openReminders = async (page) => {
  await remindersOn(page);
  await page.getByTestId('row-reminders').click();
  await page.getByTestId('page-reminders').waitFor();
  await page.waitForTimeout(600);
};

try {
  await waitForServer();
  const browser = await chromium.launch({
    executablePath: process.env.PW_CHROMIUM_PATH || undefined,
  });
  await shoot(browser, {
    name: 'settings-ios-light',
    mode: 'ios',
    platform: 'ios',
    theme: 'light',
    after: remindersOn,
  });
  await shoot(browser, {
    name: 'settings-ios-dark',
    mode: 'ios',
    platform: 'ios',
    theme: 'dark',
    after: remindersOn,
  });
  await shoot(browser, {
    name: 'settings-ios-light-bottom',
    mode: 'ios',
    platform: 'ios',
    theme: 'light',
    after: scrollBottom,
    keepScroll: true,
  });
  await shoot(browser, {
    name: 'settings-md-light',
    mode: 'md',
    platform: 'android',
    theme: 'light',
    after: remindersOn,
  });
  await shoot(browser, {
    name: 'about-ios-light',
    mode: 'ios',
    platform: 'ios',
    theme: 'light',
    after: openAbout,
  });
  await shoot(browser, {
    name: 'reminders-ios-light',
    mode: 'ios',
    platform: 'ios',
    theme: 'light',
    after: openReminders,
  });
  await browser.close();
  console.log(`screenshots written to ${outDir}`);
} finally {
  server.kill();
}
