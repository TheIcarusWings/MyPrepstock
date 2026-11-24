// SPDX-License-Identifier: GPL-3.0-only
// End-to-end decode (docs/architecture.md 10.1, 19 T14): Chromium's fake camera plays a generated
// video of an EAN-13; the production build reads it through getUserMedia + the zxing-wasm ponyfill.
import { existsSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { FAKE_CAMERA_BARCODE, FAKE_CAMERA_Y4M } from './fake-camera';
import { completeOnboarding } from './onboarding-helper';

test('a barcode in front of the (fake) camera is read', async ({ page, context }) => {
  test.skip(!existsSync(FAKE_CAMERA_Y4M), 'ffmpeg is not installed: no fake camera video');
  const hosts = new Set<string>();
  context.on('request', (r) => {
    const url = new URL(r.url());
    if (url.protocol.startsWith('http')) hosts.add(url.host);
  });

  await completeOnboarding(page);
  const started = Date.now();
  await page.goto('/scan');
  await expect(page.locator('.mp-scan')).toHaveAttribute('data-camera', 'scanning', {
    timeout: 15_000,
  });
  await expect(page.getByTestId('scan-result')).toContainText(
    `Barcode read: ${FAKE_CAMERA_BARCODE}`,
    { timeout: 15_000 },
  );
  console.log(`time from navigation to decode: ${Date.now() - started} ms`);

  // Scan again: decoding resumes (the same code is suppressed for 3 s, then read again).
  await page.getByRole('button', { name: 'Scan again' }).click();
  await expect(page.getByTestId('scan-result')).toContainText(FAKE_CAMERA_BARCODE, {
    timeout: 10_000,
  });
  expect([...hosts].filter((h) => h !== 'localhost:4173')).toEqual([]);
});
