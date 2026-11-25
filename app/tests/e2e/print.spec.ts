// SPDX-License-Identifier: GPL-3.0-only
// The printable inventory sheet in a real browser on the test-flag build (docs/architecture.md 19
// T19): Settings > Print inventory sheet builds the A4 PDF on the device and downloads it, with no
// request to any host but localhost.
import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { FLAGS, FLAGS_HOST } from './ports';

test('Settings > Print inventory sheet downloads an A4 PDF, with no third-party request', async ({
  page,
  context,
}) => {
  const hosts = new Set<string>();
  context.on('request', (request) => {
    const url = new URL(request.url());
    if (['http:', 'https:', 'ws:', 'wss:'].includes(url.protocol)) hosts.add(url.host);
  });
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  // The system share sheet is not what this test is about: take the download path.
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'share', { value: undefined, configurable: true });
  });

  await page.goto(`${FLAGS}/?seed=sample&fake=off,backup`);
  await expect(page.getByTestId('page-dashboard')).toBeVisible();
  await page.getByTestId('tab-settings').click();
  await page.getByTestId('row-print').click();
  await expect(page.getByTestId('page-print')).toBeVisible();
  await expect(page.getByTestId('print-intro')).toContainText('A4 PDF');

  const download = page.waitForEvent('download');
  await page.getByTestId('print-create').click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^MyPrepstock-inventory-\d{4}-\d{2}-\d{2}\.pdf$/);
  const path = await file.path();
  const bytes = readFileSync(path);
  expect(bytes.subarray(0, 5).toString('latin1')).toBe('%PDF-');
  expect(bytes.length).toBeGreaterThan(10_000);
  await expect(page.getByTestId('print-status')).toContainText('saved to your downloads');

  expect(problems).toEqual([]);
  expect([...hosts].filter((h) => h !== FLAGS_HOST)).toEqual([]);
});
