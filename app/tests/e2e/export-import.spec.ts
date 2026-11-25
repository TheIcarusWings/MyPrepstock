// SPDX-License-Identifier: GPL-3.0-only
// Export and import in a real browser (docs/architecture.md 19 T18): Settings > Export and import >
// export the JSON backup (a download), import that file onto a fresh profile (a new browser context
// with its own storage): the file picker accepts .json and .csv, the preview, Import, and the
// inventory matches; and no request to any host but the app's own.
import { readFileSync } from 'node:fs';
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { completeOnboarding } from './onboarding-helper';
import { FLAGS, LOCAL_HOSTS } from './ports';

function recordHosts(context: BrowserContext) {
  const hosts = new Set<string>();
  context.on('request', (request) => {
    const url = new URL(request.url());
    if (['http:', 'https:', 'ws:', 'wss:'].includes(url.protocol)) hosts.add(url.host);
  });
  return hosts;
}

async function openExportImport(page: Page) {
  await page.getByTestId('tab-settings').click();
  await expect(page.getByTestId('page-settings')).toBeVisible();
  await page.getByTestId('row-export').click();
  await expect(page.getByTestId('page-data')).toBeVisible();
  await expect(page.getByRole('heading', { level: 1, name: 'Export & import' })).toBeVisible();
}

async function inventoryRows(page: Page): Promise<{ counts: string; rows: string[] }> {
  await page.getByTestId('tab-inventory').click();
  await expect(page.getByTestId('page-inventory')).toBeVisible();
  const rows = page.getByTestId('inventory-row');
  await expect(rows).toHaveCount(20);
  await expect(page.getByTestId('inventory-counts')).toHaveText('20 products · 25 batches · 4 locations');
  const counts = ((await page.getByTestId('inventory-counts').textContent()) ?? '').trim();
  const texts = (await rows.allTextContents()).map((t) => t.replace(/\s+/g, ' ').trim()).sort();
  return { counts, rows: texts };
}

test('export the backup, import it on a fresh profile, and the inventory matches', async ({
  browser,
}, testInfo) => {
  test.setTimeout(120_000);
  const today = new Date('2026-11-24T10:00:00Z');
  const problems: string[] = [];

  // Profile A: the canvas sample household.
  const a = await browser.newContext();
  const hostsA = recordHosts(a);
  const pageA = await a.newPage();
  pageA.on('pageerror', (error) => problems.push(error.message));
  await pageA.clock.setFixedTime(today);
  await pageA.goto(`${FLAGS}/?seed=sample&fake=off`);
  await expect(pageA.getByTestId('page-dashboard')).toBeVisible();
  await openExportImport(pageA);
  await expect(pageA.getByTestId('last-backup')).toContainText('No backup yet');

  const downloading = pageA.waitForEvent('download');
  await pageA.getByTestId('export-json').click();
  const download = await downloading;
  expect(download.suggestedFilename()).toBe('MyPrepstock-backup-2026-11-24.json');
  const file = testInfo.outputPath('backup.json');
  await download.saveAs(file);
  const exported = JSON.parse(readFileSync(file, 'utf-8')) as {
    format: string;
    counts: Record<string, number>;
  };
  expect(exported.format).toBe('myprepstock-backup');
  expect(exported.counts).toMatchObject({ products: 20, batches: 25 });
  await expect(pageA.getByTestId('last-backup')).toContainText('Last backup');
  await expect(pageA.getByTestId('last-backup')).toContainText('today');
  const inventoryA = await inventoryRows(pageA);
  expect(inventoryA.counts).toBe('20 products · 25 batches · 4 locations');
  await a.close();

  // Profile B: a fresh browser context (new storage), set up with the defaults, then the import.
  const b = await browser.newContext();
  const hostsB = recordHosts(b);
  const pageB = await b.newPage();
  pageB.on('pageerror', (error) => problems.push(error.message));
  await pageB.clock.setFixedTime(today);
  await completeOnboarding(pageB);
  await openExportImport(pageB);

  const [chooser] = await Promise.all([
    pageB.waitForEvent('filechooser'),
    pageB.getByTestId('import-choose').click(),
  ]);
  const accept = (await chooser.element().getAttribute('accept')) ?? '';
  expect(accept).toContain('.json');
  expect(accept).toContain('.csv');
  await chooser.setFiles(file);

  await expect(pageB.getByTestId('import-preview')).toBeVisible();
  await expect(pageB.getByTestId('preview-file')).toHaveText('backup.json');
  await expect(pageB.getByTestId('count-new')).toHaveText('20');
  await expect(pageB.getByTestId('count-unchanged')).toHaveText('0');
  await expect(pageB.getByTestId('count-conflicts')).toHaveText('0');
  await expect(pageB.getByTestId('import-apply')).toHaveText('Import 20 new');
  // Nothing is written before Import: the inventory is still empty.
  await pageB.getByTestId('tab-inventory').click();
  await expect(pageB.getByTestId('inventory-empty')).toBeVisible();
  await pageB.getByTestId('tab-settings').click();
  await expect(pageB.getByTestId('page-data')).toBeVisible();
  await expect(pageB.getByTestId('import-apply')).toBeVisible();

  await pageB.getByTestId('import-apply').click();
  await expect(pageB.getByTestId('import-done')).toContainText('Imported 20 new and 0 updated.');

  const inventoryB = await inventoryRows(pageB);
  expect(inventoryB.counts).toBe(inventoryA.counts);
  expect(inventoryB.rows).toEqual(inventoryA.rows);
  await b.close();

  expect(problems).toEqual([]);
  expect([...hostsA].filter((h) => !LOCAL_HOSTS.has(h))).toEqual([]);
  expect([...hostsB].filter((h) => !LOCAL_HOSTS.has(h))).toEqual([]);
});
