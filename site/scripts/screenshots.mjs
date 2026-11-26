// Review screenshots of the built site (run `npm run build` first). Writes to ../docs/site/screenshots/.
// 390x844 and 1440x900, light and dark, EN and PT, plus checks: console errors, third-party requests,
// horizontal overflow (also at 360 px), reduced motion, Save-Data, a keyboard-only run and the demo arithmetic.
import { createRequire } from 'node:module';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { start } from './serve.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const out = fileURLToPath(new URL('../../docs/site/screenshots/', import.meta.url));
await mkdir(out, { recursive: true });
const PORT = 4366, base = `http://127.0.0.1:${PORT}`;
const server = await start(PORT);
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const sizes = { mobile: { width: 390, height: 844 }, desktop: { width: 1440, height: 900 }, narrow: { width: 360, height: 740 } };
const problems = [];
const ITEMS = ['water', 'tins', 'pasta', 'jerricans', 'buckets', 'stove', 'dog', 'meds', 'pain', 'aid', 'radio', 'torch'];

async function open(url, size, theme, opts = {}) {
  const ctx = await browser.newContext({ viewport: sizes[size], colorScheme: theme, reducedMotion: opts.reducedMotion || 'no-preference', deviceScaleFactor: size === 'desktop' ? 1 : 2 });
  if (opts.saveData) await ctx.addInitScript(() => Object.defineProperty(navigator, 'connection', { value: { saveData: true } }));
  const page = await ctx.newPage();
  page.on('pageerror', (e) => problems.push(`${url} ${size} ${theme}: ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && problems.push(`${url} ${size} ${theme}: ${m.text()}`));
  page.on('request', (r) => { if (!r.url().startsWith(base) && !r.url().startsWith('data:') && !r.url().startsWith('blob:')) problems.push(`third-party request: ${r.url()}`); });
  page.on('response', (r) => { if (r.status() >= 400) problems.push(`${url}: ${r.status()} ${r.url()}`); });
  await page.goto(base + url, { waitUntil: 'networkidle' });
  const o = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
  if (o[0] > o[1]) problems.push(`${url} ${size}: horizontal overflow ${o[0]} > ${o[1]}`);
  return { ctx, page };
}
/** Wakes the lazy 3D scene and waits until it has replaced the poster. */
async function wake(page) {
  await page.mouse.move(200, 300);
  await page.waitForFunction(() => window.__sceneReady && document.querySelector('[data-hero].live'), null, { timeout: 60000 });
  await page.waitForTimeout(1600);
}
const flat = '.step-screen{position:static!important;opacity:1!important;transform:none!important;grid-row:auto!important}.step-text{opacity:1!important;min-height:0!important}.steps{row-gap:48px!important;align-items:center}';
async function fullPage(page, path) {
  const H = await page.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y < H; y += 400) { await page.evaluate((y) => scrollTo(0, y), y); await page.waitForTimeout(50); }
  await page.evaluate(() => scrollTo(0, 0));
  await page.waitForTimeout(700);
  // the pinned phone only makes sense while scrolling; lay the steps out flat for a still capture
  await page.addStyleTag({ content: flat });
  await page.waitForTimeout(300);
  await page.screenshot({ path, fullPage: true, type: 'jpeg', quality: 72, scale: 'css' });
}

// home: the house, as loaded and after opening the pantry and logging the bottled water
for (const [lang, url] of [['en', '/'], ['pt', '/pt']]) {
  for (const size of ['mobile', 'desktop']) {
    for (const theme of ['light', 'dark']) {
      const { ctx, page } = await open(url, size, theme);
      await wake(page);
      const shot = async (name) => {
        if (size === 'mobile') await page.evaluate(() => scrollTo(0, document.querySelector('.where').getBoundingClientRect().top + scrollY - 70));
        await page.waitForTimeout(300);
        await page.screenshot({ path: `${out}${name}.jpg`, type: 'jpeg', quality: 84 });
      };
      if (size === 'mobile') { await page.evaluate(() => scrollTo(0, 0)); await page.screenshot({ path: `${out}home-${lang}-${size}-${theme}-top.jpg`, type: 'jpeg', quality: 84 }); }
      await shot(`home-${lang}-${size}-${theme}`);
      await page.click('[data-place="pantry"]');
      await page.waitForTimeout(1600);
      await page.click('[data-item="water"]');
      await page.waitForTimeout(1700);
      await shot(`home-${lang}-${size}-${theme}-pantry`);
      if (lang === 'en' && theme === 'light' || lang === 'pt' && theme === 'dark') await fullPage(page, `${out}home-${lang}-${size}-${theme}-full.jpg`);
      await ctx.close();
    }
  }
}
// the other places, once each
for (const [place, item, size, theme] of [['cellar', 'jerricans', 'desktop', 'light'], ['garage', 'stove', 'mobile', 'light'], ['bath', 'aid', 'desktop', 'dark'], ['hall', 'radio', 'mobile', 'dark']]) {
  const { ctx, page } = await open('/', size, theme);
  await wake(page);
  await page.click(`[data-place="${place}"]`);
  await page.waitForTimeout(1800);
  await page.click(`[data-item="${item}"]`);
  await page.waitForTimeout(1700);
  if (size === 'mobile') await page.evaluate(() => scrollTo(0, document.querySelector('.where').getBoundingClientRect().top + scrollY - 70));
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${out}home-en-${size}-${theme}-${place}.jpg`, type: 'jpeg', quality: 84 });
  await ctx.close();
}
for (const [name, url, size, theme] of [
  ['backpack-en-desktop-light', '/backpack', 'desktop', 'light'], ['backpack-pt-mobile-dark', '/pt/backpack', 'mobile', 'dark'],
  ['photos-en-desktop-light', '/photos', 'desktop', 'light'], ['photos-pt-mobile-dark', '/pt/photos', 'mobile', 'dark'],
  ['privacy-en-desktop-light', '/privacy', 'desktop', 'light'], ['privacy-pt-mobile-dark', '/pt/privacy', 'mobile', 'dark'],
  ['support-en-mobile-light', '/support', 'mobile', 'light'], ['support-pt-desktop-dark', '/pt/support', 'desktop', 'dark'],
]) {
  const { ctx, page } = await open(url, size, theme);
  if (name.startsWith('backpack')) { await page.mouse.move(200, 300); await page.waitForFunction(() => window.__sceneReady, null, { timeout: 60000 }); await page.waitForTimeout(3200); }
  await page.screenshot({ path: `${out}${name}.jpg`, type: 'jpeg', quality: 84 });
  await ctx.close();
}
// 360 px wide: nothing may overflow sideways, also with a place open
for (const url of ['/', '/pt', '/backpack', '/pt/backpack', '/photos', '/pt/photos', '/privacy', '/support']) {
  const { ctx, page } = await open(url, 'narrow', 'light');
  if (url === '/' || url === '/pt') {
    await wake(page);
    await page.click('[data-place="bath"]');
    await page.click('[data-item="meds"]');
    await page.waitForTimeout(1500);
    const o = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
    if (o[0] > o[1]) problems.push(`${url} narrow, place open: horizontal overflow ${o[0]} > ${o[1]}`);
    if (url === '/pt') { await page.evaluate(() => scrollTo(0, document.querySelector('.where').getBoundingClientRect().top + scrollY - 70)); await page.waitForTimeout(300); await page.screenshot({ path: `${out}home-pt-360-light-bath.jpg`, type: 'jpeg', quality: 84 }); }
  }
  await ctx.close();
}

// reduced motion and Save-Data: no 3D is loaded, nothing animates, the demo still works through the buttons and posters
for (const [label, opts] of [['reduced motion', { reducedMotion: 'reduce' }], ['Save-Data', { saveData: true }]]) {
  const { ctx, page } = await open('/', 'desktop', 'light', opts);
  await page.mouse.move(200, 300);
  await page.keyboard.press('Tab');
  await page.waitForTimeout(1500);
  const r = await page.evaluate(() => ({
    canvas: document.querySelectorAll('canvas').length,
    sceneChunk: performance.getEntriesByType('resource').some((e) => /house\.[^/]*\.js|three/i.test(e.name)),
    hidden: [...document.querySelectorAll('[data-reveal]')].filter((e) => getComputedStyle(e).opacity !== '1').length,
    running: document.getAnimations().filter((a) => a.playState === 'running').length,
  }));
  await page.click('[data-place="cellar"]');
  await page.waitForTimeout(400);
  r.poster = await page.evaluate(() => document.querySelector('[data-poster="light"]').getAttribute('src'));
  for (const id of ITEMS) await page.click(`[data-place="${await page.evaluate((id) => Object.entries(JSON.parse(document.getElementById('site-cfg').textContent).places).find(([, l]) => l.includes(id))[0], id)}"][aria-expanded="false"]`).catch(() => {}).then(() => page.click(`[data-item="${id}"]`));
  r.days = await page.textContent('[data-d="days"]');
  r.water = await page.textContent('[data-d="wv"]');
  r.food = await page.textContent('[data-d="fv"]');
  r.essentials = await page.textContent('[data-d="ess"]');
  console.log(`${label}:`, JSON.stringify(r));
  if (label === 'Save-Data') { r.hidden = 0; r.running = 0; } // motion is allowed there; only the 3D is skipped
  if (r.canvas || r.sceneChunk || r.hidden || r.running || r.poster !== '/img/house-cellar-light.webp' || r.days !== '8' || !r.water.startsWith('81.5 L') || !r.food.startsWith('71,680') || !r.essentials.startsWith('7 ')) problems.push(`${label} check failed: ` + JSON.stringify(r));
  if (label === 'reduced motion') await page.screenshot({ path: `${out}home-en-desktop-light-reduced-motion.jpg`, type: 'jpeg', quality: 84 });
  await ctx.close();
}

// keyboard only: reach a place, open it, log an item, hear it announced, leave with Escape
{
  const { ctx, page } = await open('/', 'desktop', 'light');
  const tabTo = async (sel) => {
    for (let i = 0; i < 80; i++) {
      await page.keyboard.press('Tab');
      if (await page.evaluate((sel) => document.activeElement?.matches(sel), sel)) return true;
    }
    return false;
  };
  const r = { reachedPlace: await tabTo('[data-place="pantry"]') };
  await page.waitForFunction(() => window.__sceneReady, null, { timeout: 60000 });
  await page.keyboard.press('Enter');
  await page.waitForTimeout(1500);
  r.expanded = await page.getAttribute('[data-place="pantry"]', 'aria-expanded');
  r.announcedOpen = await page.textContent('[data-announce]');
  r.reachedItem = await tabTo('[data-item="water"]');
  await page.keyboard.press('Space');
  await page.waitForTimeout(1800);
  r.pressed = await page.getAttribute('[data-item="water"]', 'aria-pressed');
  r.announcedItem = await page.textContent('[data-announce]');
  r.viewButtons = await page.evaluate(() => [...document.querySelectorAll('[data-view]')].every((b) => b.offsetParent && b.getAttribute('aria-label')));
  await page.screenshot({ path: `${out}home-en-desktop-light-keyboard.jpg`, type: 'jpeg', quality: 84 });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  r.closedByEscape = (await page.getAttribute('[data-place="pantry"]', 'aria-expanded')) === 'false';
  console.log('keyboard:', JSON.stringify(r));
  if (!r.reachedPlace || r.expanded !== 'true' || !r.reachedItem || r.pressed !== 'true' || !/9 L/.test(r.announcedItem) || !r.viewButtons || !r.closedByEscape) problems.push('keyboard check failed: ' + JSON.stringify(r));
  await ctx.close();
}

await browser.close();
server.close();
console.log(problems.length ? 'PROBLEMS:\n' + [...new Set(problems)].join('\n') : 'No console errors, no failed or third-party requests, no horizontal overflow.');
process.exit(problems.length ? 1 : 0);
