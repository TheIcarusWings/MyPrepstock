// Review screenshots of the built site (run `npm run build` first). Writes to ../docs/site/screenshots/.
// 390x844 and 1440x900, light and dark, EN and PT, plus checks: reduced motion, keyboard, 360 px overflow.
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

async function open(url, size, theme, reducedMotion = 'no-preference') {
  const ctx = await browser.newContext({ viewport: sizes[size], colorScheme: theme, reducedMotion, deviceScaleFactor: size === 'desktop' ? 1 : 2, hasTouch: size !== 'desktop' });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => problems.push(`${url} ${size} ${theme}: ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && problems.push(`${url} ${size} ${theme}: ${m.text()}`));
  page.on('request', (r) => { if (!r.url().startsWith(base) && !r.url().startsWith('data:') && !r.url().startsWith('blob:')) problems.push(`third-party request: ${r.url()}`); });
  await page.goto(base + url, { waitUntil: 'networkidle' });
  const o = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
  if (o[0] > o[1]) problems.push(`${url} ${size}: horizontal overflow ${o[0]} > ${o[1]}`);
  return { ctx, page };
}

for (const [lang, url] of [['en', '/'], ['pt', '/pt']]) {
  for (const size of ['mobile', 'desktop']) {
    for (const theme of ['light', 'dark']) {
      const { ctx, page } = await open(url, size, theme);
      // hero with the live 3D scene: the closed bag, then a pocket open with one item logged
      await page.mouse.move(200, 300);
      await page.waitForFunction(() => window.__sceneReady, null, { timeout: 30000 });
      await page.waitForTimeout(1300);
      if (lang === 'en' && theme === 'light') await page.screenshot({ path: `${out}home-${lang}-${size}-${theme}-closed.jpg`, type: 'jpeg', quality: 84 });
      const [pocket, item] = theme === 'light' ? ['main', 'rations'] : ['lid', 'headlamp'];
      await page.evaluate((p) => document.querySelector(`[data-pocket="${p}"]`).click(), pocket);
      await page.waitForTimeout(2600);
      await page.evaluate((i) => document.querySelector(`[data-item="${i}"]`).click(), item);
      await page.waitForTimeout(2200);
      await page.screenshot({ path: `${out}home-${lang}-${size}-${theme}.jpg`, type: 'jpeg', quality: 84 });
      if (lang === 'en' && theme === 'light' || lang === 'pt' && theme === 'dark') {
        const H = await page.evaluate(() => document.documentElement.scrollHeight);
        for (let y = 0; y < H; y += 400) { await page.evaluate((y) => scrollTo(0, y), y); await page.waitForTimeout(50); }
        await page.evaluate(() => scrollTo(0, 0));
        await page.waitForTimeout(700);
        // the pinned phone only makes sense while scrolling; lay the steps out flat for a still capture
        await page.addStyleTag({ content: '.step-screen{position:static!important;opacity:1!important;transform:none!important;grid-row:auto!important}.step-text{opacity:1!important;min-height:0!important}.steps{row-gap:48px!important;align-items:center}' });
        await page.waitForTimeout(300);
        await page.screenshot({ path: `${out}home-${lang}-${size}-${theme}-full.jpg`, fullPage: true, type: 'jpeg', quality: 72, scale: 'css' });
      }
      await ctx.close();
    }
  }
}
for (const [name, url, size, theme] of [['privacy-en-desktop-light', '/privacy', 'desktop', 'light'], ['privacy-pt-mobile-dark', '/pt/privacy', 'mobile', 'dark'], ['support-en-mobile-light', '/support', 'mobile', 'light'], ['support-pt-desktop-dark', '/pt/support', 'desktop', 'dark']]) {
  const { ctx, page } = await open(url, size, theme);
  await page.screenshot({ path: `${out}${name}.jpg`, type: 'jpeg', quality: 84 });
  await ctx.close();
}

// reduced motion: the 3D scene must not load, nothing animates, and the bag still works through the buttons
{
  const { ctx, page } = await open('/', 'desktop', 'light', 'reduce');
  await page.mouse.move(200, 300);
  await page.keyboard.press('Tab');
  await page.waitForTimeout(1500);
  const r = await page.evaluate(() => ({
    canvas: document.querySelectorAll('canvas').length,
    sceneChunk: performance.getEntriesByType('resource').some((e) => /bag\.|three/i.test(e.name)),
    hidden: [...document.querySelectorAll('[data-reveal]')].filter((e) => getComputedStyle(e).opacity !== '1').length,
    running: document.getAnimations().filter((a) => a.playState === 'running').length,
  }));
  await page.click('[data-pocket="main"]');
  await page.click('[data-item="rations"]');
  await page.click('[data-item="radio"]');
  await page.waitForTimeout(600);
  Object.assign(r, await page.evaluate(() => ({
    poster: document.querySelector('[data-poster="light"]').getAttribute('src'),
    foodDays: document.querySelector('[data-d="fd"]').textContent,
    essentials: document.querySelector('[data-d="ess"]').textContent,
    record: document.querySelector('[data-t="name"]').textContent,
    live: document.querySelector('[data-announce]').textContent,
  })));
  console.log('reduced motion:', JSON.stringify(r));
  if (r.canvas || r.sceneChunk || r.hidden || r.running || !/bag-main-light/.test(r.poster) || !/^7/.test(r.foodDays) || !/^7 /.test(r.essentials)) problems.push('reduced-motion check failed: ' + JSON.stringify(r));
  await page.screenshot({ path: `${out}home-en-desktop-light-reduced-motion.jpg`, type: 'jpeg', quality: 84 });
  await ctx.close();
}

// keyboard only: every pocket and item is a button; the view controls appear once the scene is live
{
  const { ctx, page } = await open('/', 'desktop', 'light');
  await page.keyboard.press('Tab');
  await page.waitForFunction(() => window.__sceneReady, null, { timeout: 30000 });
  await page.focus('[data-pocket="left"]');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(1500);
  await page.keyboard.press('Tab'); // right side pocket button
  await page.keyboard.press('Tab'); // first item of the open pocket
  const focused = await page.evaluate(() => document.activeElement?.getAttribute('data-item'));
  await page.keyboard.press('Space');
  await page.waitForTimeout(2200);
  await page.focus('[data-view="right"]');
  await page.keyboard.press('Enter');
  const k = await page.evaluate(() => ({
    expanded: document.querySelector('[data-pocket="left"]').getAttribute('aria-expanded'),
    pressed: document.querySelector('[data-item="bottle"]').getAttribute('aria-pressed'),
    water: document.querySelector('[data-d="wv"]').textContent,
    live: document.querySelector('[data-announce]').textContent,
    views: !document.querySelector('[data-views]').hidden,
    touchAction: getComputedStyle(document.querySelector('.hero-visual canvas')).touchAction,
    unlabelled: [...document.querySelectorAll('.hero button')].filter((b) => !(b.textContent.trim() || b.getAttribute('aria-label'))).length,
  }));
  k.focused = focused;
  console.log('keyboard:', JSON.stringify(k));
  if (k.expanded !== 'true' || k.pressed !== 'true' || focused !== 'bottle' || !/^53[.,]5/.test(k.water) || !k.views || k.touchAction !== 'pan-y' || k.unlabelled) problems.push('keyboard check failed: ' + JSON.stringify(k));
  await ctx.close();
}

// 360 px: no horizontal scroll, in either language, with a pocket open
for (const url of ['/', '/pt', '/privacy', '/pt/support']) {
  const { ctx, page } = await open(url, 'narrow', 'light');
  if (url === '/' || url === '/pt') {
    await page.mouse.move(100, 200);
    await page.waitForFunction(() => window.__sceneReady, null, { timeout: 30000 });
    await page.evaluate(() => document.querySelector('[data-pocket="main"]').click());
    await page.waitForTimeout(1800);
    await page.evaluate(() => document.querySelector('[data-item="dog"]').click());
    await page.waitForTimeout(1500);
    const o = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
    if (o[0] > o[1]) problems.push(`${url} narrow, pocket open: horizontal overflow ${o[0]} > ${o[1]}`);
    if (url === '/pt') await page.screenshot({ path: `${out}home-pt-360-light.jpg`, type: 'jpeg', quality: 84 });
  }
  await ctx.close();
}

await browser.close();
server.close();
console.log(problems.length ? 'PROBLEMS:\n' + [...new Set(problems)].join('\n') : 'No console errors, no third-party requests, no horizontal overflow.');
process.exit(problems.length ? 1 : 0);
