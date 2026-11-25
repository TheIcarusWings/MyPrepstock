// SPDX-License-Identifier: GPL-3.0-only
// The start-up gate in a real browser (docs/architecture.md 11.4, 15.1, 18.1):
//   - the production build (port 4173) opens an empty database and routes to onboarding, also
//     offline, and ignores `?seed=sample`: the dev seed is not in a production build;
//   - the test-flag build (port 4174, VITE_TEST_FLAGS=1) loads the sample household with
//     `?seed=sample` and reaches the tabs, also offline;
//   - no request ever leaves localhost.
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { freezeClock } from './clock';
import { FLAGS, LOCAL_HOSTS, PROD } from './ports';

function recordHosts(context: BrowserContext) {
  const hosts = new Set<string>();
  const urls: string[] = [];
  context.on('request', (request) => {
    const url = new URL(request.url());
    if (['http:', 'https:', 'ws:', 'wss:'].includes(url.protocol)) {
      hosts.add(url.host);
      urls.push(request.url());
    }
  });
  return { hosts, urls };
}

function recordProblems(page: Page): string[] {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(message.text());
  });
  return problems;
}

async function serviceWorkerReady(page: Page) {
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null, undefined, {
    timeout: 10_000,
  });
}

test('production build: an empty database reaches onboarding, also offline', async ({
  page,
  context,
}) => {
  const net = recordHosts(context);
  const problems = recordProblems(page);

  await freezeClock(page);
  await page.goto(`${PROD}/`);
  await expect(page.getByTestId('page-welcome')).toBeVisible();
  await expect(page).toHaveURL(`${PROD}/welcome`);
  await serviceWorkerReady(page);

  await context.setOffline(true);
  await page.goto(`${PROD}/`);
  await expect(page.getByTestId('page-welcome')).toBeVisible();

  expect([...net.hosts].filter((h) => !LOCAL_HOSTS.has(h))).toEqual([]);
  expect(problems).toEqual([]);
});

test('production build: ?seed=sample is ignored and the seed is not shipped', async ({
  page,
  context,
}) => {
  const net = recordHosts(context);
  await freezeClock(page);
  await page.goto(`${PROD}/?seed=sample`);
  await expect(page.getByTestId('page-welcome')).toBeVisible();
  await page.waitForLoadState('networkidle');
  expect(net.urls.filter((u) => /devSeed|sample-household/.test(u))).toEqual([]);

  // No file of the production build carries the fixture (the canvas sample's product names).
  const scripts = await page.evaluate(() =>
    performance
      .getEntriesByType('resource')
      .map((e) => e.name)
      .filter((n) => n.endsWith('.js')),
  );
  const precached = await page.evaluate(async () => {
    const cache = await caches.open((await caches.keys()).find((k) => k.includes('precache'))!);
    return (await cache.keys()).map((r) => r.url).filter((u) => u.split('?')[0]!.endsWith('.js'));
  });
  for (const url of new Set([...scripts, ...precached])) {
    const body = await (await page.request.get(url)).text();
    expect(body, url).not.toContain('Kit de primeiros socorros');
  }
});

test('test-flag build: ?seed=sample loads the sample household and reaches the tabs, also offline', async ({
  page,
  context,
}) => {
  const net = recordHosts(context);
  const problems = recordProblems(page);

  await freezeClock(page);
  await page.goto(`${FLAGS}/?seed=sample&fake=off`);
  await expect(page.getByTestId('page-dashboard')).toBeVisible();
  await expect(page).toHaveURL(`${FLAGS}/tabs/dashboard`);
  await serviceWorkerReady(page);

  // Without the seed flag the stored household is opened again: still the tabs, offline too.
  await context.setOffline(true);
  await page.goto(`${FLAGS}/`);
  await expect(page.getByTestId('page-dashboard')).toBeVisible();
  await page.getByRole('tab', { name: 'Inventory' }).click();
  await expect(page.getByTestId('page-inventory')).toBeVisible();

  expect([...net.hosts].filter((h) => !LOCAL_HOSTS.has(h))).toEqual([]);
  expect(problems).toEqual([]);
});
