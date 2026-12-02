// SPDX-License-Identifier: GPL-3.0-only
// Captures the real app screens (test-flag build, store sample household) used in the videos.
// Usage: node capture.mjs [flow,flow] [en|pt-PT]. Needs marketing/build/dist (see README).
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
import { fileURLToPath } from 'node:url';
const APP = fileURLToPath(new URL('../../app', import.meta.url)).replace(/\/$/, '');
const S = process.env.S || fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, '');
const port = 4199, base = `http://localhost:${port}`;
const server = spawn(process.execPath, [`${APP}/node_modules/vite/bin/vite.js`, 'preview', '--outDir', `${S}/build/dist`, '--port', String(port), '--strictPort', '--host', 'localhost'], { cwd: APP, stdio: 'ignore' });
for (let i = 0; i < 100; i++) { try { if ((await fetch(base)).ok) break; } catch {} await new Promise(r => setTimeout(r, 200)); }
const NOW = new Date('2026-11-24T10:00:00');
const LANGS = [{ code: 'en', locale: 'en-GB' }, { code: 'pt-PT', locale: 'pt-PT' }];
const VP = { width: 390, height: 844 }, DSF = 2.5;
const meta = {};
const browser = await chromium.launch();
const photo = (n) => `data:image/png;base64,${readFileSync(`${APP}/tests/fixtures/labels/${n}.png`).toString('base64')}`;
const vis = (page, id) => page.locator(`[data-testid="${id}"]:visible`).first();
async function settle(page) { await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(1300); }
async function scrollTo(page, top) {
  await page.evaluate(async (y) => { const c = [...document.querySelectorAll('ion-content')].find(c => c.closest('.ion-page:not(.ion-page-hidden)')); const el = await c?.getScrollElement?.(); el?.scrollTo(0, y); }, top);
}
async function open(lang, { height = 844, seed = 'store', fake = 'off,platform', label } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height }, deviceScaleFactor: DSF, isMobile: true, hasTouch: true, colorScheme: 'light', locale: lang.locale });
  const page = await ctx.newPage(); page.setDefaultTimeout(12000);
  await page.clock.setFixedTime(NOW);
  await page.addInitScript(() => window.localStorage.setItem('mp.appearance', 'light'));
  if (label) await page.addInitScript((u) => { window.__mpFakeLabelPhoto = u; }, photo(label));
  const query = `fake=${fake}&platform=ios&mode=ios&lang=${lang.code}`;
  await page.goto(`${base}/?seed=${seed}&${query}`);
  await page.getByTestId('page-dashboard').waitFor();
  await page.getByTestId('dashboard').waitFor();
  return { ctx, page, query };
}
async function shot(page, lang, name) {
  await settle(page);
  const dir = `${S}/shots/${lang.code}`; mkdirSync(dir, { recursive: true });
  await page.screenshot({ path: `${dir}/${name}.png` });
  console.log('ok', lang.code, name);
}
const FLOWS = {
  tall2: async (l) => { let o = await open(l, { height: 1500 }); await o.page.goto(`${base}/tabs/inventory/p_agua15?${o.query}`); await o.page.getByTestId('page-item').waitFor(); await o.page.getByTestId('item-tiles').waitFor(); await shot(o.page, l, 'item-tall'); await o.ctx.close();
    o = await open(l, { height: 1800 }); await o.page.getByTestId('tab-settings').click(); await o.page.getByTestId('page-settings').waitFor(); await shot(o.page, l, 'settings-tall'); await o.ctx.close(); },
  dash: async (l) => { const { ctx, page } = await open(l); await shot(page, l, 'dash');
    const tb = await page.locator('ion-tab-bar:visible').first().boundingBox(); meta.tabbar = tb; await ctx.close(); },
  dashTall: async (l) => { const { ctx, page } = await open(l, { height: 1900 }); await shot(page, l, 'dash-tall'); await ctx.close(); },
  expiring: async (l) => { for (const [h, n] of [[844, 'expiring'], [1700, 'expiring-tall']]) { const { ctx, page } = await open(l, { height: h }); await page.getByTestId('tab-expiring').click(); await page.getByTestId('expiring-count').waitFor(); await shot(page, l, n); await ctx.close(); } },
  gobag: async (l) => { for (const [h, n] of [[844, 'gobag'], [1900, 'gobag-tall']]) { const { ctx, page } = await open(l, { height: h }); await page.getByTestId('page-dashboard').getByRole('radio').nth(1).click(); await page.getByTestId('bag-headline').waitFor(); await scrollTo(page, 0); await shot(page, l, n); await ctx.close(); } },
  carkit: async (l) => { const { ctx, page } = await open(l); const r = page.getByTestId('page-dashboard').getByRole('radio'); console.log('radios', await r.count()); await r.nth(2).click(); await shot(page, l, 'carkit'); await ctx.close(); },
  item: async (l) => { const { ctx, page, query } = await open(l); await page.goto(`${base}/tabs/inventory/p_agua15?${query}`); await page.getByTestId('page-item').waitFor(); await page.getByTestId('item-tiles').waitFor(); await shot(page, l, 'item'); await ctx.close(); },
  inventory: async (l) => { const { ctx, page } = await open(l); await page.getByTestId('tab-inventory').click(); await page.getByTestId('page-inventory').waitFor(); await shot(page, l, 'inventory'); await ctx.close(); },
  scan: async (l) => { const { ctx, page } = await open(l);
    await page.getByTestId('tab-scan').click(); await page.getByTestId('page-scan').waitFor(); await shot(page, l, 'scan');
    await page.getByTestId('scan-manual').click(); const form = page.getByTestId('manual-entry-form');
    await form.locator('input').fill('5601045399984'); await form.locator('button[type=submit]').click();
    const anyway = form.locator('button[type=button]');
    await Promise.race([anyway.waitFor(), page.getByTestId('found-next').waitFor()]);
    if (await anyway.isVisible()) await anyway.click();
    await page.getByTestId('found-next').waitFor(); await shot(page, l, 'found');
    await page.getByTestId('found-next').click(); await page.locator('[data-testid^="chk-flag-"]').first().waitFor(); await shot(page, l, 'labelcheck');
    await ctx.close(); },
  privacy: async (l) => { const { ctx, page } = await open(l); await page.getByTestId('tab-settings').click(); await page.getByTestId('page-settings').waitFor();
    await shot(page, l, 'settings');
    await page.getByTestId('privacy-text').evaluate(n => n.closest('.mp-onb-grp')?.scrollIntoView({ block: 'end' })); await shot(page, l, 'privacy'); await ctx.close(); },
  essentials: async (l) => { for (const [h, n] of [[844, 'essentials'], [1700, 'essentials-tall']]) { const { ctx, page } = await open(l, { height: h });
    const row = page.getByTestId('gap-essentials'); await row.scrollIntoViewIfNeeded(); if (h === 844) await shot(page, l, 'dash-gap');
    await row.click(); await page.locator('[data-testid="page-essentials"]:not(.ion-page-hidden)').waitFor(); await shot(page, l, n); await ctx.close(); } },
  ocr: async (l) => { const { ctx, page } = await open(l, { fake: 'off,platform,labelCamera', label: 'label-pt-beans-photo' });
    await Promise.race([page.evaluate(async () => { await navigator.serviceWorker.ready; }), page.waitForTimeout(8000)]); console.log('sw', await page.evaluate(() => navigator.serviceWorker.controller !== null));
    await vis(page, 'tab-scan').click(); await vis(page, 'scan-no-barcode').click();
    await page.waitForTimeout(800); await shot(page, l, 'ocr-0-kind');
    await page.locator('.action-sheet-button').first().click();
    await vis(page, 'add-name').fill(l.code === 'en' ? 'Red kidney beans' : 'Feijão vermelho'); await vis(page, 'add-continue').click();
    await vis(page, 'cat-cat_food').click(); await shot(page, l, 'ocr-1-empty');
    await vis(page, 'read-label').click(); const sh = page.getByTestId('read-label-sheet'); await page.waitForTimeout(2500); await page.screenshot({path: S + '/shots/dbg.png'});
    await sh.getByTestId('read-download').waitFor(); await shot(page, l, 'ocr-2-download');
    await sh.getByTestId('read-download-start').click(); await sh.getByTestId('read-capture').waitFor({ timeout: 90000 });
    await page.waitForTimeout(1500); await shot(page, l, 'ocr-3-capture');
    await sh.getByTestId('read-shutter').click(); await sh.getByTestId('read-result').waitFor({ timeout: 60000 }); await shot(page, l, 'ocr-4-result');
    await sh.getByTestId('read-use').click(); await shot(page, l, 'ocr-5-filled'); await ctx.close(); },
};
const only = process.argv[2]?.split(',');
for (const l of LANGS.filter(x => !process.argv[3] || process.argv[3] === x.code)) for (const [name, fn] of Object.entries(FLOWS)) {
  if (only && !only.includes(name)) continue;
  try { await fn(l); } catch (e) { console.log('FAIL', l.code, name, String(e).split('\n')[0]); }
}
writeFileSync(`${S}/shots/meta.json`, JSON.stringify(meta));
await browser.close(); server.kill();
