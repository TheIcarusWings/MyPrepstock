// Generates the site's own image assets from the built site (run `npm run build` first):
//   public/img/shelf-{light,dark}.webp  hero poster, a still of the procedural 3D shelf
//   public/og-{en,pt}.png               1200x630 social images
//   public/favicon.ico, apple-touch-icon.png, icon-192.png, icon-512.png
// Uses the Chromium that Playwright provides. Nothing is downloaded.
import { createRequire } from 'node:module';
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { start } from './serve.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const pub = (f) => fileURLToPath(new URL('../public/' + f, import.meta.url));
const dist = (f) => fileURLToPath(new URL('../dist/' + f, import.meta.url));
const PORT = 4388, base = `http://127.0.0.1:${PORT}`;
const server = await start(PORT);
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
await mkdir(pub('img'), { recursive: true });

// 1. hero posters: the live scene, captured still, on a transparent background
for (const theme of ['light', 'dark']) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, colorScheme: theme, deviceScaleFactor: 2 });
  await page.goto(base + '/?poster', { waitUntil: 'networkidle' });
  await page.addStyleTag({ content: `html,body{background:transparent!important}
    .hero-visual{width:560px!important;height:509px!important;max-width:none!important}
    .shelf-zone{inset:0!important;width:100%!important;height:100%!important}
    .hero-grid::before{display:none!important}.hero-visual::before,.hero-visual::after{display:none!important}.hero-glow,.hero-phone,.shelf-zone img,.hint-tag,.site-header,.hero-copy,.demo{visibility:hidden!important}` });
  await page.waitForFunction(() => window.__sceneReady, null, { timeout: 30000 });
  await page.waitForTimeout(1200);
  const png = await page.locator('[data-hero]').screenshot({ omitBackground: true });
  const file = `img/shelf-${theme}.webp`;
  await sharp(png).webp({ quality: 82, alphaQuality: 90, effort: 6 }).toFile(pub(file));
  await mkdir(dist('img'), { recursive: true });
  await copyFile(pub(file), dist(file));
  console.log('wrote', file, (await sharp(pub(file)).metadata()).width + 'px');
  await page.close();
}

// 2. social images, composed from the site's own type, poster and app mockup
for (const lang of ['en', 'pt']) {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, colorScheme: 'light', deviceScaleFactor: 1 });
  await page.goto(base + (lang === 'en' ? '/' : '/pt'), { waitUntil: 'networkidle' });
  await page.evaluate((lang) => {
    const phone = document.querySelector('.looks-phones figure:nth-child(' + (lang === 'en' ? 1 : 2) + ') .phone').cloneNode(true);
    phone.querySelector('.s').classList.remove('force-dark');
    phone.querySelector('.s').classList.add('force-light');
    const logo = document.querySelector('.brand').cloneNode(true);
    const copy = lang === 'en'
      ? ['Know how long your stores will last.', 'Inventory, rotation and days of cover. Offline, no account, open source.']
      : ['Saiba quanto tempo duram as suas reservas.', 'Inventário, rotação e dias de cobertura. Sem ligação, sem conta, código aberto.'];
    document.documentElement.dataset.theme = 'light';
    document.body.innerHTML = `<div id="og" style="width:1200px;height:630px;position:relative;overflow:hidden;background:#EEF1EF">
      <div style="position:absolute;right:-180px;top:-260px;width:900px;height:900px;border-radius:50%;background:radial-gradient(closest-side,#CFE3DB,transparent 70%)"></div>
      <div style="position:absolute;left:72px;top:64px" id="og-logo"></div>
      <h1 class="display" style="position:absolute;left:72px;top:${lang === 'en' ? 180 : 170}px;width:520px;font-size:${lang === 'en' ? 72 : 66}px;line-height:1.04">${copy[0]}</h1>
      <p style="position:absolute;left:72px;bottom:66px;width:560px;font-size:26px;line-height:1.35;color:#46534E;font-weight:500">${copy[1]}</p>
      <img src="/img/shelf-light.webp" style="position:absolute;left:560px;top:60px;width:470px">
      <div id="og-phone" style="position:absolute;right:56px;top:150px"></div></div>`;
    document.body.style.margin = '0';
    document.getElementById('og-logo').append(logo);
    logo.style.fontSize = '30px';
    logo.querySelector('svg').style.cssText = 'width:48px;height:48px';
    phone.style.setProperty('--k', '0.62');
    phone.style.setProperty('--h', '860px');
    document.getElementById('og-phone').append(phone);
  }, lang);
  await page.waitForTimeout(600);
  await page.locator('#og').screenshot({ path: pub(`og-${lang}.png`) });
  await sharp(await readFile(pub(`og-${lang}.png`))).png({ compressionLevel: 9, palette: true, quality: 92, colours: 256 }).toFile(pub(`og-${lang}.tmp.png`));
  await copyFile(pub(`og-${lang}.tmp.png`), pub(`og-${lang}.png`));
  await (await import('node:fs/promises')).rm(pub(`og-${lang}.tmp.png`));
  console.log('wrote', `og-${lang}.png`);
  await page.close();
}

// 3. icons from favicon.svg
const svg = await readFile(pub('favicon.svg'));
const square = Buffer.from(String(svg).replace('rx="15"', 'rx="0"')); // full-bleed for the touch icon
await sharp(square, { density: 400 }).resize(180, 180).png().toFile(pub('apple-touch-icon.png'));
await sharp(svg, { density: 400 }).resize(192, 192).png().toFile(pub('icon-192.png'));
await sharp(svg, { density: 800 }).resize(512, 512).png().toFile(pub('icon-512.png'));
const p32 = await sharp(svg, { density: 300 }).resize(32, 32).png().toBuffer();
const ico = Buffer.alloc(22);
ico.writeUInt16LE(0, 0); ico.writeUInt16LE(1, 2); ico.writeUInt16LE(1, 4); // ICONDIR: one image
ico.writeUInt8(32, 6); ico.writeUInt8(32, 7); ico.writeUInt8(0, 8); ico.writeUInt8(0, 9);
ico.writeUInt16LE(1, 10); ico.writeUInt16LE(32, 12); ico.writeUInt32LE(p32.length, 14); ico.writeUInt32LE(22, 18);
await writeFile(pub('favicon.ico'), Buffer.concat([ico, p32]));
console.log('wrote icons');

await browser.close();
server.close();
