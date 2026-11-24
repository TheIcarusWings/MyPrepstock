// SPDX-License-Identifier: GPL-3.0-only
// Offline smoke test against the production build (docs/architecture.md 15.1, 17, 19 T2):
// the PWA loads, goes offline, reloads and still renders the shell, and during the whole test no
// request leaves localhost.
import { expect, test } from '@playwright/test';
import { completeOnboarding } from './onboarding-helper';
import { PROD_HOST } from './ports';

const ALLOWED_HOSTS = new Set([PROD_HOST]);

test('the PWA shell loads offline and never talks to another host', async ({ page, context }) => {
  const hosts = new Set<string>();
  context.on('request', (request) => {
    const url = new URL(request.url());
    // data: and blob: URLs never leave the device.
    if (
      url.protocol === 'http:' ||
      url.protocol === 'https:' ||
      url.protocol === 'ws:' ||
      url.protocol === 'wss:'
    ) {
      hosts.add(url.host);
    }
  });

  // CSP violations and script errors show up as console errors / page errors.
  const problems: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(message.text());
  });
  page.on('pageerror', (error) => problems.push(error.message));

  // `/` goes to Welcome on an empty database (start-up gate): finish the setup to reach the tabs.
  await completeOnboarding(page);
  await expect(page.getByTestId('page-dashboard')).toBeVisible();

  // Wait until the service worker is active (the install step precached the shell and fonts).
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null, undefined, {
    timeout: 10_000,
  });

  await context.setOffline(true);
  await page.reload();

  await expect(page.getByTestId('page-dashboard')).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Inventory' })).toBeVisible();
  await page.getByRole('tab', { name: 'Settings' }).click();
  await expect(page.getByTestId('page-settings')).toBeVisible();
  await expect(page.getByTestId('row-household')).toBeVisible();

  expect([...hosts].filter((host) => !ALLOWED_HOSTS.has(host))).toEqual([]);
  expect(problems).toEqual([]);
});

test('a stored Dark appearance is applied before the app script runs', async ({ page }) => {
  await page.addInitScript(() => window.localStorage.setItem('mp.appearance', 'dark'));
  // Without the bundle there is no app code that could have set the class: only theme-init.js.
  await page.route('**/assets/*.js', (route) => route.abort());
  await page.goto('/');
  const state = await page.evaluate(() => ({
    classes: document.documentElement.className,
    background: getComputedStyle(document.body).backgroundColor,
  }));
  expect(state.classes).toContain('theme-dark');
  expect(state.background).toBe('rgb(14, 20, 18)'); // --mp-bg, dark
});

test('System appearance follows the OS scheme with no class on <html>', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.route('**/assets/*.js', (route) => route.abort());
  await page.goto('/');
  const state = await page.evaluate(() => ({
    classes: document.documentElement.className,
    background: getComputedStyle(document.body).backgroundColor,
  }));
  expect(state.classes).not.toContain('theme-');
  expect(state.background).toBe('rgb(14, 20, 18)');
});
