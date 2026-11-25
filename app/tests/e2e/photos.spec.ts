// SPDX-License-Identifier: GPL-3.0-only
// The hero photographs (docs/architecture.md 13.6) are bundled and precached: after one visit they
// load with the network off, and showing them never sends a request to another host.
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { freezeClock } from './clock';
import { FLAGS, FLAGS_HOST, PROD_HOST } from './ports';

function recordHosts(context: BrowserContext): Set<string> {
  const hosts = new Set<string>();
  context.on('request', (request) => {
    const url = new URL(request.url());
    // data: and blob: URLs never leave the device.
    if (['http:', 'https:', 'ws:', 'wss:'].includes(url.protocol)) hosts.add(url.host);
  });
  return hosts;
}

async function serviceWorkerControls(page: Page): Promise<void> {
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null, undefined, {
    timeout: 10_000,
  });
}

/** The photograph `id` is on screen, decoded, square, and came from this origin as a WebP file.
 * (`naturalWidth` of a `srcset` image is density-corrected: it equals the slot edge, not the file.) */
async function expectPhoto(page: Page, id: string, edge: number): Promise<void> {
  const img = page.locator(`img.mp-slot--photo[data-photo="${id}"]`).first();
  await expect(img).toBeVisible();
  await img.scrollIntoViewIfNeeded();
  await expect
    .poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0))
    .toBe(true);
  const info = await img.evaluate((el: HTMLImageElement) => ({
    src: el.currentSrc,
    origin: location.origin,
    box: [el.getBoundingClientRect().width, el.getBoundingClientRect().height],
    attrs: [el.getAttribute('width'), el.getAttribute('height'), el.getAttribute('decoding')],
  }));
  expect(info.src.startsWith(`${info.origin}/assets/`)).toBe(true);
  expect(info.src).toMatch(/\.webp$/);
  expect(info.box).toEqual([edge, edge]);
  expect(info.attrs).toEqual([String(edge), String(edge), 'async']);
}

test('hero photographs load offline after one visit: Welcome and the empty states', async ({
  page,
  context,
}) => {
  const hosts = recordHosts(context);
  await freezeClock(page);
  await page.goto('/');
  await expect(page.getByTestId('page-welcome')).toBeVisible();
  await expectPhoto(page, 'welcome', 240);
  await expect(
    page.getByRole('img', {
      name: 'A packed go bag beside stacked water jerricans and a first aid kit',
    }),
  ).toBeVisible();
  await serviceWorkerControls(page);

  // Every photograph file is in the precache, also the ones no screen has shown yet.
  const precached = await page.evaluate(async () => {
    const name = (await caches.keys()).find((k) => k.includes('precache'))!;
    const keys = await (await caches.open(name)).keys();
    return keys.map((r) => new URL(r.url).pathname).filter((p) => p.endsWith('.webp'));
  });
  expect(precached.length).toBe(15);
  for (const id of ['welcome', 'water', 'riceBucket', 'clipboard', 'headlamp', 'firstAidKit']) {
    expect(precached.some((p) => p.startsWith(`/assets/${id}-320-`))).toBe(true);
  }

  await context.setOffline(true);
  await page.reload();
  await expect(page.getByTestId('page-welcome')).toBeVisible();
  await expectPhoto(page, 'welcome', 240);

  // Still offline: finish the setup and visit the three empty states, never seen before.
  await page.getByTestId('get-started').click();
  await page.getByTestId('continue').click();
  await page.getByTestId('finish').click();
  await expect(page.getByTestId('page-dashboard')).toBeVisible();
  await expectPhoto(page, 'water', 160);
  await page.getByRole('tab', { name: 'Inventory' }).click();
  await expect(page.getByTestId('inventory-empty')).toBeVisible();
  await expectPhoto(page, 'riceBucket', 160);
  await page.getByRole('tab', { name: 'Expiring' }).click();
  await expect(page.getByTestId('expiring-empty')).toBeVisible();
  await expectPhoto(page, 'clipboard', 160);

  expect([...hosts].filter((host) => host !== PROD_HOST)).toEqual([]);
});

test('hero photographs load offline in the sample household: no results and Kit review', async ({
  page,
  context,
}) => {
  const hosts = recordHosts(context);
  await freezeClock(page);
  await page.goto(`${FLAGS}/tabs/inventory?seed=sample&fake=off`);
  await expect(page.getByTestId('inventory-row').first()).toBeVisible();
  await serviceWorkerControls(page);
  await context.setOffline(true);

  await page.getByTestId('inventory-search').fill('radio');
  await expect(page.getByTestId('inventory-no-results')).toBeVisible();
  await expectPhoto(page, 'headlamp', 72);
  // Rows keep the flat drawings: no photograph at 40 px.
  await page.getByTestId('inventory-search').fill('');
  await expect(page.getByTestId('inventory-row').first()).toBeVisible();
  expect(await page.locator('img.mp-slot--row.mp-slot--photo').count()).toBe(0);

  await page.goto(`${FLAGS}/kit-review`);
  await expect(page.getByTestId('page-kit-review')).toBeVisible();
  await expectPhoto(page, 'firstAidKit', 72);

  expect([...hosts].filter((host) => host !== FLAGS_HOST)).toEqual([]);
});
