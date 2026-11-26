// Generates the site's own image assets from the built site (run `npm run build` first, and again afterwards):
//   public/img/house-{closed,pantry,cellar,garage,bath,hall}-{light,dark}.webp   hero posters: stills of the 3D house
//   public/og-{en,pt}.png               1200x630 social images
//   public/favicon.ico, apple-touch-icon.png, icon-192.png, icon-512.png
// Uses the Chromium that Playwright provides. Nothing is downloaded.
import { createRequire } from 'node:module';
import { copyFile, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { start } from './serve.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const pub = (f) => fileURLToPath(new URL('../public/' + f, import.meta.url));
const dist = (f) => fileURLToPath(new URL('../dist/' + f, import.meta.url));
const PORT = 4388, base = `http://127.0.0.1:${PORT}`;
const server = await start(PORT);
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });

// 1. hero posters: the 3D house, held still, one per place and theme. They stand in for the scene
//    until it loads, and replace it under prefers-reduced-motion and Save-Data.
for (const theme of ['light', 'dark']) {
  for (const pose of ['closed', 'pantry', 'cellar', 'garage', 'bath', 'hall']) {
    const page = await browser.newPage({ viewport: { width: 620, height: 900 }, colorScheme: theme, deviceScaleFactor: 2 });
    await page.goto(`${base}/?poster${pose === 'closed' ? '' : '=' + pose}`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.__sceneReady, null, { timeout: 60000 });
    await page.addStyleTag({ content: 'html,body,.hero,.stage{background:none!important}.hero-glow,.site-header{display:none!important}.stage{box-shadow:none!important;border-radius:0!important}.stage>:not(canvas){display:none!important}' });
    await page.waitForTimeout(700);
    const png = await page.locator('[data-house-zone]').screenshot({ omitBackground: true });
    const name = `img/house-${pose}-${theme}.webp`;
    await sharp(png).resize(1120, 1218, { fit: 'fill' }).webp({ quality: 80, alphaQuality: 90, effort: 6 }).toFile(pub(name));
    await copyFile(pub(name), dist(name)); // so the social images below can use it without a rebuild
    console.log('wrote', name);
    await page.close();
  }
}

// 2. social images, composed from the site's own type, poster and app mockup
for (const lang of ['en', 'pt']) {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, colorScheme: 'light', deviceScaleFactor: 1 });
  await page.goto(base + (lang === 'en' ? '/' : '/pt'), { waitUntil: 'networkidle' });
  await page.evaluate((lang) => {
    const phone = document.querySelector('.hero-phone .phone').cloneNode(true);
    phone.querySelector('.s').classList.add('force-light');
    phone.querySelector('[data-d="toast"]')?.remove();
    const logo = document.querySelector('.brand').cloneNode(true);
    const copy = lang === 'en'
      ? ['Know how long your stores will last.', 'Inventory, rotation and days of cover. Offline, no account, free.']
      : ['Saiba quanto tempo duram as suas reservas.', 'Inventário, rotação e dias de cobertura. Sem ligação, sem conta, gratuito.'];
    document.documentElement.dataset.theme = 'light';
    document.body.innerHTML = `<div id="og" style="width:1200px;height:630px;position:relative;overflow:hidden;background:#EEF1EF">
      <div style="position:absolute;right:-180px;top:-260px;width:900px;height:900px;border-radius:50%;background:radial-gradient(closest-side,#CFE3DB,transparent 70%)"></div>
      <div style="position:absolute;left:72px;top:64px" id="og-logo"></div>
      <h1 class="display" style="position:absolute;left:72px;top:${lang === 'en' ? 180 : 170}px;width:520px;font-size:${lang === 'en' ? 72 : 66}px;line-height:1.04">${copy[0]}</h1>
      <p style="position:absolute;z-index:1;left:72px;bottom:60px;width:430px;font-size:26px;line-height:1.35;color:#46534E;font-weight:500">${copy[1]}</p>
      <img src="/img/house-closed-light.webp" style="position:absolute;left:478px;top:52px;width:470px">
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
