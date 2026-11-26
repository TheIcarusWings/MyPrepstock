// SPDX-License-Identifier: GPL-3.0-only
// Review screenshots of the photo tiles (docs/design/photo-tiles.md). Output: tests/screenshots/photo-tiles/
//   <screen>-light.png / <screen>-dark.png: phone, 390 x 844 at scale 2:
//     dashboard, inventory, item, found
//   desktop-inventory-light.png: 1440 x 900, the table with the 96 px detail pane
//   contact-sheet.png: all of them side by side
// Uses the dev server because `?mode=`, `?seed=sample` and `?fake=` exist only in development builds.
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const root = fileURLToPath(new URL('..', import.meta.url));
const outDir = `${root}tests/screenshots/photo-tiles`;
mkdirSync(outDir, { recursive: true });

const SCREENS = ['dashboard', 'inventory', 'item', 'found'];
const port = 5188;
const base = `http://localhost:${port}`;
const server = spawn(
  process.execPath,
  ['node_modules/vite/bin/vite.js', '--port', String(port), '--strictPort'],
  { cwd: root, stdio: 'ignore' },
);

async function waitForServer() {
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(base)).ok) return;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error('dev server did not start');
}

async function settle(page, name, theme) {
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(900);
  await page.waitForFunction(() => {
    const shown = [...document.querySelectorAll('img.mp-slot')].filter(
      (img) => img.getBoundingClientRect().width > 0,
    );
    return (
      shown.some((img) => img.classList.contains('mp-slot--photo')) &&
      shown.every((img) => img.complete && img.naturalWidth > 0)
    );
  });
  await page.screenshot({ path: `${outDir}/${name}-${theme}.png` });
}

async function phone(browser, theme) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    colorScheme: theme,
  });
  const page = await context.newPage();
  await page.addInitScript((a) => window.localStorage.setItem('mp.appearance', a), theme);
  try {
    await page.goto(`${base}/?mode=ios&seed=sample&fake=off`);
    await page.getByTestId('page-dashboard').waitFor();
    await settle(page, 'dashboard', theme);
    await page.getByRole('tab', { name: 'Inventory' }).click();
    await page.getByTestId('inventory-row').first().waitFor();
    await settle(page, 'inventory', theme);
    await page.goto(`${base}/tabs/inventory/p_atum?mode=ios&seed=sample&fake=off`);
    await page.getByTestId('item-content').waitFor();
    await settle(page, 'item', theme);
    await page.goto(`${base}/?mode=ios&seed=sample&fake=off`);
    await page.getByTestId('page-dashboard').waitFor();
    await page.getByTestId('tab-scan').click();
    await page.getByTestId('page-scan').waitFor();
    await page.getByTestId('scan-manual').click();
    await page.getByLabel('Barcode number').fill('5601045300150');
    await page.getByRole('button', { name: 'Continue' }).click();
    const anyway = page.getByRole('button', { name: 'Use it anyway' });
    if (await anyway.isVisible().catch(() => false)) await anyway.click();
    await page.getByTestId('found-next').waitFor();
    await settle(page, 'found', theme);
  } finally {
    await context.close();
  }
}

async function desktop(browser) {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
    colorScheme: 'light',
    userAgent:
      'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36',
  });
  const page = await context.newPage();
  await page.addInitScript(() => window.localStorage.setItem('mp.appearance', 'light'));
  try {
    await page.goto(`${base}/tabs/inventory/p_jerrican?seed=sample&fake=off`);
    await page.getByTestId('pane-heading').waitFor();
    await settle(page, 'desktop-inventory', 'light');
  } finally {
    await context.close();
  }
}

const uri = (name) =>
  `data:image/png;base64,${readFileSync(`${outDir}/${name}.png`).toString('base64')}`;

const browser = await chromium.launch({
  executablePath: process.env.PW_CHROMIUM_PATH || undefined,
});
try {
  await waitForServer();
  for (const theme of ['light', 'dark']) await phone(browser, theme);
  await desktop(browser);

  const row = (theme) =>
    `<div class="row">${SCREENS.map((s) => `<img src="${uri(`${s}-${theme}`)}" alt="">`).join('')}</div>`;
  const html = `<!doctype html><meta charset="utf-8"><style>
    body{margin:0;padding:24px;background:#8A9590;font:14px/20px system-ui,sans-serif;width:1700px}
    h1{font-size:20px;margin:0 0 4px;color:#0E1412} h2{font-size:15px;margin:20px 0 8px;color:#0E1412}
    p{margin:0 0 12px;color:#14201C}
    .row{display:grid;grid-template-columns:repeat(4,1fr);gap:10px} .row img{width:100%;border-radius:12px;display:block}
    .desk img{width:100%;border-radius:12px;display:block}
  </style>
  <h1>MyPrepstock photo tiles</h1>
  <p>Dashboard cards and Inventory group headers (56 px), item detail and Product found (72 px), desktop detail pane (96 px). Rows, chips and buttons stay line icons and drawings.</p>
  <h2>Phone, light</h2>${row('light')}<h2>Phone, dark</h2>${row('dark')}
  <h2>Desktop, 1440 px</h2><div class="desk"><img src="${uri('desktop-inventory-light')}" alt=""></div>`;
  const sheet = await browser.newPage({ viewport: { width: 1748, height: 800 }, deviceScaleFactor: 1 });
  await sheet.setContent(html);
  await sheet.waitForFunction(() => [...document.images].every((i) => i.complete));
  await sheet.screenshot({ path: `${outDir}/contact-sheet.png`, fullPage: true });
  await sheet.close();
} finally {
  await browser.close();
  server.kill();
}
console.log(`Screenshots written to ${outDir}`);
