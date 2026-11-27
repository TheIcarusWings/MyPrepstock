// SPDX-License-Identifier: GPL-3.0-only
// Review sheets for the owner (T23, T34), all under ../docs/release/screenshots/:
//   review-sheet.png          the app icon at 1024, 180, 60 and 29 px, the Android adaptive
//                             previews (circle, squircle, themed) and both splash screens;
//   review-sheet-ios.png      every App Store screenshot: one row per language, six screens;
//   review-sheet-android.png  the same for the Android / Zapstore sets.
// They read the generated files (scripts/gen-icons.mjs, scripts/store-screenshots.mjs), so they
// show what ships. The corner masks here only preview what each launcher applies.
// Usage:  node scripts/store-review-sheet.mjs
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { decodePng, encodePng } from './png.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const shots = join(root, '../docs/release/screenshots');
const res = join(root, 'android/app/src/main/res');
const ios = join(root, 'ios/App/App/Assets.xcassets');

const uri = (path) => `data:image/png;base64,${readFileSync(path).toString('base64')}`;
const icon = uri(join(ios, 'AppIcon.appiconset/AppIcon-1024.png'));
const foreground = uri(join(res, 'mipmap-xxxhdpi/ic_launcher_foreground.png'));
const monochrome = uri(join(res, 'mipmap-xxxhdpi/ic_launcher_monochrome.png'));

const ICON_RADIUS = 0.2237; // the iOS home-screen mask, approximated as a rounded rectangle
const iosIcon = (src, size, label) =>
  `<figure><img src="${src}" width="${size}" height="${size}" style="border-radius:${size * ICON_RADIUS}px"><figcaption>${label}</figcaption></figure>`;

/** An adaptive icon as a launcher shows it: the 72 dp viewport of the 108 dp layers. */
const adaptive = (layer, shape, background, label, filter = '') =>
  `<figure><div class="adaptive" style="border-radius:${shape};background:${background}"><img src="${layer}" style="filter:${filter || 'none'}"></div><figcaption>${label}</figcaption></figure>`;

const splash = (file, label) =>
  `<figure><div class="phone"><img src="${uri(join(ios, 'Splash.imageset', file))}"></div><figcaption>${label}</figcaption></figure>`;

/** Store order of the language folders (App Store Connect codes); others follow alphabetically. */
const ORDER = ['en', 'pt-PT', 'es-ES', 'fr-FR', 'de-DE', 'it', 'pl', 'ru', 'ja', 'zh-Hans'];
const rank = (folder) => (ORDER.includes(folder) ? ORDER.indexOf(folder) : ORDER.length);

/** One sheet per platform: a row of six thumbnails for each language. */
function setsHtml(platform) {
  const dir = join(shots, platform);
  const folders = existsSync(dir)
    ? readdirSync(dir).sort((a, b) => rank(a) - rank(b) || a.localeCompare(b))
    : [];
  const title =
    platform === 'ios' ? 'App Store 6.9" (1320 × 2868)' : 'Android / Zapstore (1080 × 2400)';
  const rows = folders.map((folder) => {
    const files = readdirSync(join(dir, folder))
      .filter((f) => f.endsWith('.png'))
      .sort();
    return `<h2>${folder}</h2><div class="row">${files
      .map(
        (f) =>
          `<figure><img src="${uri(join(dir, folder, f))}"><figcaption>${f}</figcaption></figure>`,
      )
      .join('')}</div>`;
  });
  return `<!doctype html><html><head><style>
  body { margin: 0; padding: 48px; width: 2084px; background: #EEF1EF; color: #14201C;
    font: 20px/1.3 system-ui, sans-serif; }
  h1 { font-size: 40px; margin: 0 0 8px; } h2 { font-size: 28px; margin: 44px 0 16px; }
  .row { display: flex; gap: 24px; }
  figure { margin: 0; } figcaption { margin-top: 8px; color: #4D5A55; font-size: 18px; }
  img { display: block; width: 320px; border-radius: 12px; }
</style></head><body>
  <h1>MyPrepstock store screenshots: ${title}</h1>
  <div>${folders.length} languages, six screens each, in store order. Captions: app/scripts/store-captions.json.</div>
  ${rows.join('')}
</body></html>`;
}

const html = `<!doctype html><html><head><style>
  body { margin: 0; padding: 56px; width: 2488px; background: #EEF1EF; color: #14201C;
    font: 22px/1.3 system-ui, sans-serif; }
  h1 { font-size: 44px; margin: 0 0 8px; } h2 { font-size: 28px; margin: 56px 0 20px; }
  .row { display: flex; gap: 40px; align-items: flex-end; flex-wrap: wrap; }
  figure { margin: 0; } figcaption { margin-top: 10px; color: #4D5A55; font-size: 20px; }
  img { display: block; }
  .adaptive { width: 288px; height: 288px; overflow: hidden; position: relative; }
  .adaptive img { position: absolute; width: 432px; height: 432px; left: -72px; top: -72px; }
  .phone { width: 360px; height: 780px; border-radius: 40px; overflow: hidden; position: relative;
    box-shadow: 0 0 0 2px #C9D1CC; }
  .phone img { position: absolute; height: 780px; left: 50%; transform: translateX(-50%); }
</style></head><body>
  <h1>MyPrepstock: icon and splash</h1>
  <div>Mark: one bay of the storage rack. Pine #0F5C4D, items in mint, white and amber.</div>
  <h2>App icon (iOS mask preview)</h2>
  <div class="row">
    ${iosIcon(icon, 1024, '1024 px')}${iosIcon(icon, 180, '180 px')}${iosIcon(icon, 60, '60 px')}${iosIcon(icon, 29, '29 px')}
    ${iosIcon(uri(join(ios, 'AppIcon.appiconset/AppIcon-1024-dark.png')), 180, 'iOS 18 dark')}
    ${iosIcon(uri(join(ios, 'AppIcon.appiconset/AppIcon-1024-tinted.png')), 180, 'iOS 18 tinted (source)')}
  </div>
  <h2>Android adaptive icon, notification icon, PWA</h2>
  <div class="row">
    ${adaptive(foreground, '50%', '#0F5C4D', 'Circle')}
    ${adaptive(foreground, '28%', '#0F5C4D', 'Squircle')}
    ${adaptive(monochrome, '50%', '#D7E8DE', 'Themed (light)', 'brightness(0) invert(0.18)')}
    ${adaptive(monochrome, '50%', '#2A3531', 'Themed (dark)', 'brightness(0) invert(0.85)')}
    <figure><div style="background:#14201C;padding:24px;border-radius:12px;display:flex;gap:24px;align-items:center">
      <img src="${uri(join(res, 'drawable-xxxhdpi/ic_stat_myprepstock.png'))}" width="96" height="96">
      <img src="${uri(join(res, 'drawable-mdpi/ic_stat_myprepstock.png'))}" width="24" height="24"></div>
      <figcaption>Notification icon, 96 and 24 px</figcaption></figure>
    <figure><img src="${uri(join(root, 'public/icons/icon-192.png'))}" width="192"><figcaption>PWA 192</figcaption></figure>
    <figure><img src="${uri(join(root, 'public/icons/icon-maskable-512.png'))}" width="192" style="border-radius:50%"><figcaption>PWA maskable (circle)</figcaption></figure>
  </div>
  <h2>Splash</h2>
  <div class="row">
    ${splash('Default@3x~universal~anyany.png', 'Light')}${splash('Default@3x~universal~anyany-dark.png', 'Dark')}
  </div>
</body></html>`;

const browser = await chromium.launch({
  executablePath: process.env.PW_CHROMIUM_PATH || undefined,
});
async function render(content, file, width) {
  const page = await browser.newPage({ viewport: { width, height: 1200 }, deviceScaleFactor: 1 });
  await page.setContent(content);
  await page.evaluate(() => Promise.all([...document.images].map((image) => image.decode())));
  const out = join(shots, file);
  writeFileSync(
    out,
    encodePng(decodePng(await page.screenshot({ fullPage: true })), { alpha: false }),
  );
  await page.close();
  // Lossless recompression when optipng is installed (as in store-screenshots.mjs).
  spawnSync('optipng', ['-quiet', '-o2', '-strip', 'all', out], { stdio: 'ignore' });
  console.log(`review sheet written to ${out}`);
}

try {
  await render(html, 'review-sheet.png', 2600);
  await render(setsHtml('ios'), 'review-sheet-ios.png', 2180);
  await render(setsHtml('android'), 'review-sheet-android.png', 2180);
} finally {
  await browser.close();
}
