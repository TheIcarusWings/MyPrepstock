// SPDX-License-Identifier: GPL-3.0-only
// The photographs (docs/architecture.md 13.6, docs/design/photo-tiles.md) are bundled and precached: after one visit they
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
  const img = page.locator(`img.mp-slot--photo[data-photo="${id}"]`).filter({ visible: true }).first();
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
  expect(precached.length).toBe(16);
  for (const id of ['welcome', 'goBag', 'water', 'riceBucket', 'clipboard', 'headlamp', 'firstAidKit']) {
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

const DESKTOP = {
  isMobile: false,
  hasTouch: false,
  deviceScaleFactor: 1,
  userAgent:
    'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36',
};

/** No photograph in rows, chips, buttons or the desktop table (docs/design/photo-tiles.md section 1). */
async function expectNoPhotosInControls(page: Page): Promise<void> {
  const inControls = page.locator(
    '[data-testid="inventory-row"] img[data-photo], .mp-chip img[data-photo], button img[data-photo], [role="tab"] img[data-photo], table img[data-photo]',
  );
  await expect(inControls).toHaveCount(0);
}

test('photo tiles on the phone load offline: cards, group headers, item detail, Product found', async ({
  page,
  context,
}) => {
  const hosts = recordHosts(context);
  await freezeClock(page);
  await page.goto(`${FLAGS}/?seed=sample&fake=off&mode=ios`);
  await expect(page.getByTestId('page-dashboard')).toBeVisible();
  await serviceWorkerControls(page);
  await context.setOffline(true);

  // Dashboard: the Water and Food cards, 56 px; the pet food row has none.
  await expectPhoto(page, 'bottledWater', 56);
  await expect(page.getByTestId('cover-water').locator('img[data-photo="bottledWater"]')).toHaveCount(1);
  await expect(page.getByTestId('cover-food').locator('img[data-photo="cans"]')).toHaveCount(1);
  await expect(page.getByTestId('cover-petfood-dog').locator('img')).toHaveCount(0);
  await expect(page.locator('img.mp-slot--photo[data-photo]').first()).toHaveAttribute('alt', '');

  // Inventory: a tile per category header, hidden while searching; rows keep the drawings.
  await page.getByRole('tab', { name: 'Inventory' }).click();
  await expect(page.getByTestId('inventory-row').first()).toBeVisible();
  const headerTiles = page.locator('.mp-inv-sec img[data-photo]');
  await expect(headerTiles).toHaveCount(6);
  await expect(page.locator('.mp-inv-sec--tile').first().getByRole('heading', { level: 2 })).toBeVisible();
  await expectPhoto(page, 'bottledWater', 56);
  await expectNoPhotosInControls(page);
  await page.getByTestId('inventory-search').fill('agua');
  await expect(page.getByTestId('inventory-row').first()).toBeVisible();
  await expect(headerTiles).toHaveCount(0);
  await expect(page.locator('.mp-inv-sec').first()).toBeVisible();
  await page.getByTestId('inventory-search').fill('');
  await expect(headerTiles).toHaveCount(6);

  // The Tools & other drawing: no category in the sample has it, so check it through the registry
  // fallback in the unit tests; here the item detail of a product shows its category's photograph.
  await page.goto(`${FLAGS}/tabs/inventory/p_atum?seed=sample&fake=off&mode=ios`);
  await expect(page.getByTestId('item-content')).toBeVisible();
  await expectPhoto(page, 'cans', 72);
  await expectNoPhotosInControls(page);

  expect([...hosts].filter((host) => host !== FLAGS_HOST)).toEqual([]);
});

test('Product found shows a 72 px photograph, offline', async ({ page, context }) => {
  const hosts = recordHosts(context);
  await freezeClock(page);
  await page.goto(`${FLAGS}/?seed=sample&fake=off&mode=ios`);
  await expect(page.getByTestId('page-dashboard')).toBeVisible();
  await serviceWorkerControls(page);
  await page.getByTestId('tab-scan').click();
  await expect(page.getByTestId('page-scan')).toBeVisible();
  await context.setOffline(true);
  await page.getByTestId('scan-manual').click();
  await page.getByLabel('Barcode number').fill('5601045300150');
  await page.getByRole('button', { name: 'Continue' }).click();
  const anyway = page.getByRole('button', { name: 'Use it anyway' });
  if (await anyway.isVisible().catch(() => false)) await anyway.click();
  await expect(page.getByTestId('found-next')).toBeVisible();
  await expectPhoto(page, 'bottledWater', 72);
  await expect(page.locator('.mp-add__tile img[data-photo="bottledWater"]')).toHaveAttribute('alt', '');
  expect([...hosts].filter((host) => host !== FLAGS_HOST)).toEqual([]);
});

test.describe('desktop', () => {
  test.use({ ...DESKTOP, viewport: { width: 1440, height: 900 } });

  test('photo tiles on the desktop load offline: cards and the 96 px detail pane, none in the table', async ({
    page,
    context,
  }) => {
    const hosts = recordHosts(context);
    await freezeClock(page);
    await page.goto(`${FLAGS}/tabs/dashboard?seed=sample&fake=off`);
    await expect(page.getByTestId('side-nav')).toBeVisible();
    await serviceWorkerControls(page);
    await context.setOffline(true);

    await expect(page.getByTestId('cover-water').locator('img[data-photo="bottledWater"]')).toHaveCount(1);
    await expectPhoto(page, 'bottledWater', 56);

    await page.getByTestId('side-inventory').click();
    await expect(page.getByTestId('inventory-table')).toBeVisible();
    await page.locator('[data-testid="inventory-row"][data-product-id="p_jerrican"]').click();
    await expect(page.getByTestId('pane-heading')).toHaveText('Jerrican 10 L');
    await expectPhoto(page, 'waterTank', 96);
    await expect(page.getByTestId('detail-pane').locator('img[data-photo="waterTank"]')).toHaveAttribute('alt', '');
    await expectNoPhotosInControls(page);
    await expect(page.getByTestId('inventory-table').locator('img[data-photo]')).toHaveCount(0);

    expect([...hosts].filter((host) => host !== FLAGS_HOST)).toEqual([]);
  });
});
