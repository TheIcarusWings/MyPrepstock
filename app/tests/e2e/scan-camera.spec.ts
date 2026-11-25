// SPDX-License-Identifier: GPL-3.0-only
// End-to-end decode (docs/architecture.md 10.1, 19 T14): Chromium's fake camera plays a generated
// video of an EAN-13; the production build reads it through getUserMedia + the zxing-wasm ponyfill.
import { existsSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { FAKE_CAMERA_BARCODE, FAKE_CAMERA_Y4M } from './fake-camera';
import { freezeClock } from './clock';
import { FLAGS, FLAGS_HOST } from './ports';

test('a barcode in front of the (fake) camera is read', async ({ page, context }) => {
  test.skip(!existsSync(FAKE_CAMERA_Y4M), 'ffmpeg is not installed: no fake camera video');
  const hosts = new Set<string>();
  context.on('request', (r) => {
    const url = new URL(r.url());
    if (url.protocol.startsWith('http')) hosts.add(url.host);
  });

  // The test-flag build with the fake Open Food Facts transport: a decoded code opens the add flow,
  // which looks it up, and nothing may leave localhost.
  await freezeClock(page);
  await page.goto(`${FLAGS}/?seed=sample&fake=off&mode=md`);
  await expect(page.getByTestId('page-dashboard')).toBeVisible();
  const started = Date.now();
  await page.getByTestId('scan-fab').click();
  await expect(page.locator('.mp-scan')).toHaveAttribute('data-camera', 'scanning', {
    timeout: 15_000,
  });
  await expect(page.getByTestId('page-add')).toBeVisible({ timeout: 15_000 });
  await expect(page.getByTestId('add-sheet')).toContainText(FAKE_CAMERA_BARCODE);
  console.log(`time from navigation to decode: ${Date.now() - started} ms`);

  expect([...hosts].filter((h) => h !== FLAGS_HOST)).toEqual([]);
});
