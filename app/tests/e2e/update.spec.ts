// SPDX-License-Identifier: GPL-3.0-only
// E18 (docs/architecture.md 16.4): a new service worker waits, the app offers "Update ready", and
// nothing reloads until the person taps Reload. The new worker is made by changing the bytes of
// dist/sw.js between two visits (restored afterwards).
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { completeOnboarding } from './onboarding-helper';

const SW = join(process.cwd(), 'dist', 'sw.js');
type Marked = { __noReload?: boolean };

test('E18: a waiting service worker shows Update ready; Reload applies it', async ({ page }) => {
  const original = readFileSync(SW, 'utf-8');
  try {
    await completeOnboarding(page);
    await expect(page.getByTestId('page-dashboard')).toBeVisible();
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    // A first install activates at once: no prompt.
    await expect(page.getByTestId('update-prompt')).toHaveCount(0);

    // A later visit, already controlled by the first worker (how a real update arrives).
    await page.reload();
    await expect(page.getByTestId('page-dashboard')).toBeVisible();
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    // Mark the page so a reload is detectable.
    await page.evaluate(() => {
      (window as unknown as Marked).__noReload = true;
    });

    writeFileSync(SW, `${original}\n// e2e new version ${Date.now()}\n`);
    await page.evaluate(async () => {
      const reg = await navigator.serviceWorker.getRegistration();
      await reg?.update();
    });

    const prompt = page.getByTestId('update-prompt');
    await expect(prompt).toBeVisible({ timeout: 15_000 });
    await expect(prompt).toContainText('Update ready');
    // Never auto-reloaded mid-task.
    await page.waitForTimeout(500);
    expect(await page.evaluate(() => (window as unknown as Marked).__noReload)).toBe(true);

    await prompt.getByRole('button', { name: 'Reload' }).click();
    await page.waitForFunction(() => (window as unknown as Marked).__noReload === undefined, undefined, {
      timeout: 15_000,
    });
    await expect(page.getByTestId('page-dashboard')).toBeVisible();
    await expect(page.getByTestId('update-prompt')).toHaveCount(0);
  } finally {
    writeFileSync(SW, original);
  }
});
