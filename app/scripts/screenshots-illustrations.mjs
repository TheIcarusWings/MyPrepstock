// SPDX-License-Identifier: GPL-3.0-only
// Review canvas of the illustration set (T30). Output: tests/screenshots/t30/
//   contact-sheet.png: every drawing in both themes at the slot sizes (160, 72 and 40 px, and the
//     240 px Welcome hero), on the app's own grounds.
//   <screen>-light.png / <screen>-dark.png: the screens of docs/architecture.md 13.3 at 390 x 844,
//     scale 1: welcome, dashboard-empty, inventory-empty, inventory-no-results, expiring-empty,
//     kit-review, found (the product tile of an item without a product image), saved, item.
// Uses the dev server because `?mode=`, `?seed=sample` and `?fake=` exist only in development builds.
import { spawn } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const root = fileURLToPath(new URL('..', import.meta.url));
const assets = `${root}src/ui/illustrations/assets/`;
const outDir = `${root}tests/screenshots/t30`;
mkdirSync(outDir, { recursive: true });

const ids = [
  ...new Set(
    readdirSync(assets)
      .filter((f) => f.endsWith('.svg'))
      .map((f) => f.replace(/-(light|dark)\.svg$/, '')),
  ),
];
const uri = (id, theme) =>
  `data:image/svg+xml;base64,${readFileSync(`${assets}${id}-${theme}.svg`).toString('base64')}`;

// Grounds from docs/design/canvas/kit.css: page background and card, light and dark.
const THEMES = {
  light: { bg: '#EEF1EF', card: '#FFFFFF', ink: '#14201C', ink2: '#4D5A55' },
  dark: { bg: '#0E1412', card: '#1A2320', ink: '#F1F5F3', ink2: '#A9B5AF' },
};

const cell = (id, theme) => {
  const t = THEMES[theme];
  const img = (px) => `<img src="${uri(id, theme)}" width="${px}" height="${px}" alt="">`;
  return `<div class="cell" style="background:${t.bg};color:${t.ink}">
    <div class="big">${img(160)}</div>
    <div class="small" style="background:${t.card}">${img(72)}${img(40)}</div>
    <div class="cap" style="color:${t.ink2}">${id} · ${theme}</div>
  </div>`;
};

const html = `<!doctype html><meta charset="utf-8"><style>
  body{margin:0;padding:24px;background:#8A9590;font:13px/18px system-ui,sans-serif;width:1480px}
  h1{font-size:20px;line-height:28px;margin:0 0 4px;color:#0E1412}
  p{margin:0 0 20px;color:#14201C}
  .grid{display:grid;grid-template-columns:repeat(7,1fr);gap:8px}
  .pair{display:grid;grid-template-rows:auto auto;border-radius:12px;overflow:hidden}
  .cell{padding:14px 14px 10px;display:flex;flex-direction:column;align-items:center;gap:10px}
  .big{height:160px}
  .small{display:flex;align-items:center;gap:14px;padding:8px 14px;border-radius:12px}
  .cap{font-size:12px}
  .hero{display:flex;gap:8px;margin-top:8px}
  .hero>div{flex:1;border-radius:12px;display:flex;justify-content:center;padding:16px}
</style>
<h1>MyPrepstock in-app illustrations (T30)</h1>
<p>${ids.length} drawings, light and dark. Each cell: empty slot (160 px), then tile (72 px) and row (40 px) on a card. Last row: the Welcome hero (240 px).</p>
<div class="grid">${ids
  .map((id) => `<div class="pair">${cell(id, 'light')}${cell(id, 'dark')}</div>`)
  .join('')}</div>
<div class="hero">${['light', 'dark']
  .map(
    (theme) =>
      `<div style="background:${THEMES[theme].bg}"><img src="${uri('goBag', theme)}" width="240" height="240" alt=""></div>`,
  )
  .join('')}</div>`;

const port = 5186;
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

async function session(browser, theme, run) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 1,
    isMobile: true,
    hasTouch: true,
    colorScheme: theme,
  });
  const page = await context.newPage();
  await page.addInitScript((a) => window.localStorage.setItem('mp.appearance', a), theme);
  const shot = async (name) => {
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(900); // let the page transition settle
    // Every illustration on the screen must have loaded (lazy tiles included).
    await page.waitForFunction(() =>
      [...document.querySelectorAll('img.mp-slot')]
        .filter((img) => img.getBoundingClientRect().width > 0)
        .every((img) => img.complete && img.naturalWidth > 0),
    );
    await page.screenshot({ path: `${outDir}/${name}-${theme}.png` });
  };
  try {
    await run(page, shot);
  } finally {
    await context.close();
  }
}

async function screens(browser, theme) {
  // First run: Welcome, then the empty states of a household with no stock.
  await session(browser, theme, async (page, shot) => {
    await page.goto(`${base}/?mode=ios`);
    await page.getByTestId('page-welcome').waitFor();
    await shot('welcome');
    await page.getByTestId('get-started').click();
    await page.getByTestId('continue').click();
    await page.getByTestId('finish').click();
    await page.getByTestId('page-dashboard').waitFor();
    await shot('dashboard-empty');
    await page.getByRole('tab', { name: 'Inventory' }).click();
    await page.getByTestId('inventory-empty').waitFor();
    await shot('inventory-empty');
    await page.getByRole('tab', { name: 'Expiring' }).click();
    await page.getByTestId('expiring-empty').waitFor();
    await shot('expiring-empty');
  });

  // The sample household: no results, kit review, item detail.
  await session(browser, theme, async (page, shot) => {
    await page.goto(`${base}/tabs/inventory?mode=ios&seed=sample`);
    await page.getByTestId('inventory-row').first().waitFor();
    await page.getByTestId('inventory-search').fill('radio');
    await page.getByTestId('inventory-no-results').waitFor();
    await shot('inventory-no-results');
    await page.goto(`${base}/kit-review?mode=ios&fake=off`);
    await page.getByTestId('page-kit-review').waitFor();
    await page.getByTestId('kit-check').first().waitFor();
    await shot('kit-review');
    await page.goto(`${base}/tabs/inventory/p_agua15?mode=ios`);
    await page.getByTestId('item-tiles').waitFor();
    await shot('item');
  });

  // The add flow of a known product: the Found sheet's product tile, then Saved.
  await session(browser, theme, async (page, shot) => {
    await page.goto(`${base}/?seed=sample&fake=off&mode=ios`);
    await page.getByTestId('page-dashboard').waitFor();
    await page.getByTestId('tab-scan').click();
    await page.getByTestId('page-scan').waitFor();
    await page.getByTestId('scan-manual').click();
    await page.getByLabel('Barcode number').fill('5601045300150');
    await page.getByRole('button', { name: 'Continue' }).click();
    const anyway = page.getByRole('button', { name: 'Use it anyway' });
    if (await anyway.isVisible().catch(() => false)) await anyway.click();
    await page.getByTestId('found-next').waitFor();
    await shot('found');
    await page.getByTestId('found-next').click();
    await page.getByTestId('quick-plus12').click();
    await page.getByTestId('pack-12').click();
    await page.getByTestId('qty-done').click();
    await page.getByTestId('add-saved').waitFor();
    await shot('saved');
  });
}

const browser = await chromium.launch({
  executablePath: process.env.PW_CHROMIUM_PATH || undefined,
});
try {
  const sheet = await browser.newPage({
    viewport: { width: 1528, height: 800 },
    deviceScaleFactor: 1,
  });
  await sheet.setContent(html);
  await sheet.screenshot({ path: `${outDir}/contact-sheet.png`, fullPage: true });
  await sheet.close();

  await waitForServer();
  for (const theme of ['light', 'dark']) await screens(browser, theme);
} finally {
  await browser.close();
  server.kill();
}
console.log(`Screenshots written to ${outDir}`);
