// SPDX-License-Identifier: GPL-3.0-only
// Browser check for the self-hosted image: the service worker installs, the app reloads with the
// network off, and loading it requests nothing from any other host (ADR-0012).
// Start the image on 127.0.0.1:18080 first (http://localhost is a secure context), then:
//   node selfhost/test/offline.mjs [baseUrl]
import { createRequire } from 'node:module';

// require() so a global Playwright works too (NODE_PATH="$(npm root -g)"), or app/'s @playwright/test.
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const base = process.argv[2] ?? 'http://localhost:18080';
const origin = new URL(base).origin;
const foreign = new Set();

const browser = await chromium.launch();
const context = await browser.newContext();
context.on('request', (req) => {
  const url = new URL(req.url());
  if (!['data:', 'blob:'].includes(url.protocol) && url.origin !== origin) foreign.add(url.origin);
});
const page = await context.newPage();
await page.goto(base, { waitUntil: 'networkidle' });
await page.evaluate(async () => {
  await navigator.serviceWorker.ready;
});
// Let the precache finish, then make sure the page is controlled (clientsClaim).
await page.waitForFunction(() => navigator.serviceWorker.controller !== null, null, { timeout: 30_000 });
const precached = await page.evaluate(async () => {
  let n = 0;
  for (const name of await caches.keys()) n += (await (await caches.open(name)).keys()).length;
  return n;
});

await context.setOffline(true);
await page.reload({ waitUntil: 'load' });
await page.waitForSelector('ion-app', { timeout: 15_000 });
const title = await page.title();
await context.setOffline(false);
await browser.close();

console.log(`precached entries: ${precached}`);
console.log(`offline reload title: ${title}`);
if (foreign.size > 0) {
  console.error(`FAIL requests to other origins: ${[...foreign].join(', ')}`);
  process.exit(1);
}
if (precached < 50) {
  console.error('FAIL precache looks incomplete');
  process.exit(1);
}
console.log('offline check passed');
