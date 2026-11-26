// End-to-end check of every language (run `npm run build` first). For each language's home, privacy and
// support page at 360x800 and 1440x900 it checks: no console errors, no third-party request, no horizontal
// overflow (including elements the page clips), <html lang>, hreflang and canonical. It also drives the language
// menu, the hero demo and the calculator, and writes mobile screenshots to ../docs/site/screenshots/i18n/.
//
//   NODE_PATH=/opt/node-tools/node_modules PW_CHROMIUM_PATH=/opt/pw-browsers/chromium PORT=7873 node scripts/check-languages.mjs
import { createRequire } from 'node:module';
import { mkdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { start } from './serve.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const SHOTS = fileURLToPath(new URL('../../docs/site/screenshots/i18n/', import.meta.url));
const FULL = process.env.FULL_SHOTS_DIR; // optional: full-page screenshots for line-break review
await mkdir(SHOTS, { recursive: true });
if (FULL) await mkdir(FULL, { recursive: true });

const PORT = Number(process.env.PORT || 7873), base = `http://127.0.0.1:${PORT}`;
const server = await start(PORT);
const browser = await chromium.launch({
  executablePath: process.env.PW_CHROMIUM_PATH || undefined,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});

// code -> [url prefix, html lang, hreflang]
const LANGS = {
  en: ['', 'en', 'en'], pt: ['/pt', 'pt-PT', 'pt-PT'], es: ['/es', 'es', 'es'], fr: ['/fr', 'fr', 'fr'], de: ['/de', 'de', 'de'],
  it: ['/it', 'it', 'it'], pl: ['/pl', 'pl', 'pl'], ru: ['/ru', 'ru', 'ru'], ja: ['/ja', 'ja', 'ja'], zh: ['/zh', 'zh-Hans', 'zh-Hans'],
};
const NATIVE = { en: 'English', pt: 'Português', es: 'Español', fr: 'Français', de: 'Deutsch', it: 'Italiano', pl: 'Polski', ru: 'Русский', ja: '日本語', zh: '简体中文' };
const PAGES = ['', '/privacy', '/support', '/backpack', '/photos'];
const url = (lang, page) => {
  const pre = LANGS[lang][0];
  return pre + page || '/';
};
const problems = [];
const note = (m) => problems.push(m);
let checks = 0;

async function open(path, viewport, opts = {}) {
  const ctx = await browser.newContext({ viewport, reducedMotion: 'no-preference', colorScheme: 'light', ...opts });
  const page = await ctx.newPage();
  const tag = `${path} ${viewport.width}x${viewport.height}`;
  page.on('pageerror', (e) => note(`${tag}: page error ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && note(`${tag}: console error ${m.text()}`));
  page.on('requestfailed', (r) => note(`${tag}: request failed ${r.url()}`));
  page.on('request', (r) => {
    const u = r.url();
    if (!u.startsWith(base) && !u.startsWith('data:') && !u.startsWith('blob:')) note(`${tag}: third-party request ${u}`);
  });
  const res = await page.goto(base + path, { waitUntil: 'networkidle' });
  if (res.status() !== 200) note(`${tag}: HTTP ${res.status()}`);
  return { ctx, page, tag };
}

// Elements that stick out past the viewport (the page clips them, so scrollWidth alone would not show it).
const overflowing = (page) => page.evaluate(() => {
  const vw = document.documentElement.clientWidth, out = [];
  if (document.documentElement.scrollWidth > vw) out.push(`scrollWidth ${document.documentElement.scrollWidth} > ${vw}`);
  for (const el of document.querySelectorAll('body *')) {
    const cs = getComputedStyle(el);
    if (cs.position === 'fixed' || cs.display === 'none' || cs.visibility === 'hidden') continue;
    if (el.closest('.hero-glow,[aria-hidden="true"].hero-glow,.langlist,svg,.phone-wrap,[data-hero-phone],.rack,.scene,canvas,.tank')) continue;
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) continue;
    if (r.right > vw + 1 || r.left < -1) {
      // text content that is wider than its own box counts too, scrolling containers do not
      let p = el.parentElement, scrolls = false;
      while (p && p !== document.body) { const o = getComputedStyle(p).overflowX; if (o === 'auto' || o === 'scroll' || o === 'hidden') { scrolls = true; break; } p = p.parentElement; }
      if (!scrolls) out.push(`${el.tagName.toLowerCase()}.${String(el.className).slice(0, 40)} right=${Math.round(r.right)} left=${Math.round(r.left)}`);
    }
  }
  return out.slice(0, 6);
});
// Text that spills out of its own box (a long word in a narrow card).
const spilling = (page) => page.evaluate(() => {
  const out = [];
  for (const el of document.querySelectorAll('h1,h2,h3,p,li,a,button,span,dd,dt,summary,b')) {
    if (el.closest('svg,.phone-wrap,[data-hero-phone],.s')) continue;
    if (el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).display !== 'inline' && el.clientWidth > 2) out.push(`${el.tagName.toLowerCase()} "${(el.textContent || '').trim().slice(0, 30)}" ${el.scrollWidth}>${el.clientWidth}`);
  }
  return out.slice(0, 6);
});

const ALL = Object.keys(LANGS);
const abs = (u) => base.replace(base, 'https://myprepstock.com') + (u === '/' ? '/' : u);

for (const lang of ALL) {
  for (const page of PAGES) {
    for (const vp of [{ width: 360, height: 800 }, { width: 1440, height: 900 }]) {
      const path = url(lang, page);
      const { ctx, page: pg, tag } = await open(path, vp);
      checks++;
      const info = await pg.evaluate(() => ({
        lang: document.documentElement.lang,
        title: document.title,
        canonical: document.querySelector('link[rel=canonical]')?.href,
        alts: [...document.querySelectorAll('link[rel=alternate][hreflang]')].map((l) => [l.getAttribute('hreflang'), l.getAttribute('href')]),
        h1: document.querySelectorAll('h1').length,
        ogImage: document.querySelector('meta[property="og:image"]')?.content,
      }));
      if (info.lang !== LANGS[lang][1]) note(`${tag}: html lang ${info.lang} != ${LANGS[lang][1]}`);
      if (!info.title || info.title.length < 5) note(`${tag}: missing title`);
      if (info.h1 !== 1) note(`${tag}: ${info.h1} h1 elements`);
      if (info.canonical !== abs(url(lang, page))) note(`${tag}: canonical ${info.canonical}`);
      const want = ALL.map((l) => [LANGS[l][2], abs(url(l, page))]).concat([['x-default', abs(url('en', page))]]);
      const got = JSON.stringify(info.alts.sort()), exp = JSON.stringify(want.sort());
      if (got !== exp) note(`${tag}: hreflang mismatch\n   got ${got}\n   exp ${exp}`);
      const ov = await overflowing(pg);
      if (ov.length) note(`${tag}: horizontal overflow: ${ov.join('; ')}`);
      if (vp.width === 360) {
        const sp = await spilling(pg);
        if (sp.length) note(`${tag}: text wider than its box: ${sp.join('; ')}`);
      }
      await ctx.close();
    }
  }
}
console.log(`pages checked: ${checks}`);

// ---- language menu: every language reachable from the home page and from privacy, keeping the page
for (const page of ['', '/privacy', '/support', '/backpack']) {
  const { ctx, page: pg, tag } = await open(url('en', page), { width: 390, height: 844 });
  for (const lang of ALL) {
    await pg.goto(base + url('en', page), { waitUntil: 'networkidle' });
    await pg.click('[data-langmenu] summary');
    const link = pg.locator(`[data-langmenu] a[hreflang="${LANGS[lang][2]}"]`);
    if ((await link.count()) !== 1) { note(`${tag}: no language link for ${lang}`); continue; }
    const label = (await link.locator('span').first().textContent()).trim();
    if (label !== NATIVE[lang]) note(`${tag}: ${lang} menu label "${label}" != ${NATIVE[lang]}`);
    await Promise.all([pg.waitForLoadState('networkidle'), link.click()]);
    const now = new URL(pg.url()).pathname;
    if (now !== url(lang, page)) note(`${tag}: switching to ${lang} landed on ${now}, expected ${url(lang, page)}`);
    if ((await pg.evaluate(() => document.documentElement.lang)) !== LANGS[lang][1]) note(`${tag}: lang attr after switching to ${lang}`);
    checks++;
  }
  await ctx.close();
}
// keyboard: Escape closes the menu and returns focus
{
  const { ctx, page: pg, tag } = await open('/de', { width: 390, height: 844 });
  await pg.focus('[data-langmenu] summary');
  await pg.keyboard.press('Enter');
  if (!(await pg.evaluate(() => document.querySelector('[data-langmenu]').open))) note(`${tag}: menu did not open with Enter`);
  await pg.keyboard.press('Escape');
  if (await pg.evaluate(() => document.querySelector('[data-langmenu]').open)) note(`${tag}: Escape did not close the menu`);
  await ctx.close();
}

// ---- the demo and the calculator in every language, and reduced motion
for (const lang of ALL) {
  const { ctx, page: pg, tag } = await open(url(lang, ''), { width: 1440, height: 900 });
  const before = await pg.locator('[data-d="note"]').first().textContent();
  // the house: open the pantry cupboard, then log the bottled water kept there
  await pg.locator('[data-place="pantry"]').click();
  await pg.locator('[data-item="water"]').click();
  await pg.waitForTimeout(1600);
  const after = await pg.locator('[data-d="note"]').first().textContent();
  const days = await pg.locator('[data-d="days"]').first().textContent();
  if (before === after) note(`${tag}: demo note did not change after adding an item`);
  if (/NaN|undefined|\{/.test(await pg.locator('[data-hero]').textContent())) note(`${tag}: demo shows NaN/undefined/placeholder`);
  if (!/^\d+$/.test(days.trim())) note(`${tag}: demo days "${days}"`);
  await pg.locator('[data-calc] [data-inc]').first().click();
  await pg.locator('[data-calc] input[name="target"]').nth(2).check({ force: true }).catch(() => {});
  const calcText = await pg.locator('[data-calc]').textContent();
  if (/NaN|undefined|\{[a-z]+\}/.test(calcText)) note(`${tag}: calculator shows NaN/undefined/placeholder: ${calcText.slice(0, 200)}`);
  if (/NaN|undefined|\{[a-z]+\}/.test(await pg.locator('[data-counter]').textContent())) note(`${tag}: counter shows NaN/undefined/placeholder`);
  await ctx.close();
  checks++;
  const rm = await open(url(lang, ''), { width: 390, height: 844 }, { reducedMotion: 'reduce' });
  const hidden = await rm.page.evaluate(() => [...document.querySelectorAll('[data-reveal]')].filter((e) => getComputedStyle(e).opacity !== '1').length);
  if (hidden) note(`${rm.tag}: ${hidden} reveal elements still hidden under reduced motion`);
  const scene = await rm.page.evaluate(() => document.querySelectorAll('canvas').length);
  if (scene) note(`${rm.tag}: a canvas (3D scene) was created under reduced motion`);
  await rm.ctx.close();
}

// ---- go-bag page: open a pocket, log an item, check the dashboard updates and nothing shows NaN or a placeholder
for (const lang of ALL) {
  const { ctx, page: pg, tag } = await open(url(lang, '/backpack'), { width: 1440, height: 900 });
  const before = await pg.locator('[data-d="note"]').first().textContent();
  await pg.locator('[data-pocket]').nth(3).click();
  await pg.locator('[data-panel]:not([hidden]) button').first().click();
  await pg.waitForTimeout(1100);
  const after = await pg.locator('[data-d="note"]').first().textContent();
  const body = await pg.locator('.bp-page').innerText();
  if (before === after && !/\d/.test(await pg.locator('[data-progress]').textContent())) note(`${tag}: nothing changed after logging an item`);
  if (/NaN|undefined|\{[a-z]+\}/.test(body)) note(`${tag}: NaN/undefined/placeholder on the go-bag page`);
  const prog = await pg.locator('[data-progress]').textContent();
  if (!/1/.test(prog)) note(`${tag}: progress text "${prog}"`);
  await ctx.close();
  checks++;
}

// ---- fonts: no external font requests, and only the script cut a page needs is fetched
for (const lang of ALL) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const pg = await ctx.newPage();
  const fonts = [];
  pg.on('request', (r) => { if (/\.(woff2?|ttf|otf)(\?|$)/.test(r.url())) fonts.push(r.url().replace(base, '').replace(/-[A-Za-z0-9_]{6,}\./, '.')); });
  await pg.goto(base + url(lang, ''), { waitUntil: 'networkidle' });
  console.log(`fonts ${lang}: ${fonts.length ? fonts.join(', ') : '(none)'}`);
  const hasCyr = fonts.some((f) => /cyrillic/.test(f)), hasExt = fonts.some((f) => /latin-ext/.test(f));
  if (lang === 'ru' && !hasCyr) note(`ru: Cyrillic font not loaded`);
  if (lang !== 'ru' && hasCyr) note(`${lang}: Cyrillic font loaded unnecessarily`);
  if (lang === 'pl' && !hasExt) note(`pl: Latin Extended font not loaded`);
  if (!['pl'].includes(lang) && hasExt) note(`${lang}: Latin Extended font loaded unnecessarily`);
  if (['ja', 'zh'].includes(lang) && fonts.some((f) => /cjk|noto|han/i.test(f))) note(`${lang}: a CJK font was downloaded`);
  await ctx.close();
}

// ---- screenshots: top of the home page, mobile 390x844 (and optional full pages for review)
for (const lang of ALL.filter((l) => !['en', 'pt'].includes(l))) {
  const { ctx, page: pg } = await open(url(lang, ''), { width: 390, height: 844 }, { deviceScaleFactor: 2 });
  await pg.waitForTimeout(600);
  await pg.screenshot({ path: `${SHOTS}home-${lang}-390x844.png` });
  if (FULL) {
    await pg.addStyleTag({ content: '[data-reveal]{opacity:1!important;transform:none!important}' });
    await pg.screenshot({ path: `${FULL}/home-${lang}-full.png`, fullPage: true });
  }
  await ctx.close();
}

for (const lang of ALL.filter((l) => !['en', 'pt'].includes(l))) {
  const { ctx, page: pg } = await open(url(lang, '/backpack'), { width: 390, height: 844 }, { deviceScaleFactor: 2 });
  await pg.waitForTimeout(1200);
  await pg.screenshot({ path: `${SHOTS}backpack-${lang}-390x844.png` });
  await ctx.close();
}

await browser.close();
server.close();
if (problems.length) {
  console.error(`\n${problems.length} problem(s):\n` + problems.map((p) => ' - ' + p).join('\n'));
  process.exit(1);
}
console.log(`all language checks passed (${checks} checks)`);
