// SPDX-License-Identifier: GPL-3.0-only
// One review sheet for the T23 assets: the app icon at 1024, 180, 60 and 29 px, the Android
// adaptive previews (circle, squircle, themed), both splash screens and thumbnails of every store
// screenshot. It reads the generated files (scripts/gen-icons.mjs, scripts/store-screenshots.mjs),
// so it shows what ships. The corner masks here only preview what each launcher applies.
// Usage:  node scripts/store-review-sheet.mjs      Output: ../docs/release/screenshots/review-sheet.png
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

const sets = [];
for (const platform of ['ios', 'android']) {
  for (const language of existsSync(join(shots, platform))
    ? readdirSync(join(shots, platform)).sort()
    : []) {
    const dir = join(shots, platform, language);
    const files = readdirSync(dir)
      .filter((f) => f.endsWith('.png'))
      .sort();
    sets.push(
      `<h2>${platform === 'ios' ? 'App Store 6.9"' : 'Android / Zapstore'} · ${language}</h2><div class="row shots ${platform}">${files
        .map(
          (f) => `<figure><img src="${uri(join(dir, f))}"><figcaption>${f}</figcaption></figure>`,
        )
        .join('')}</div>`,
    );
  }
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
  .shots img { width: 368px; border-radius: 14px; }
  .shots { gap: 28px; }
</style></head><body>
  <h1>MyPrepstock: icon, splash and store screenshots</h1>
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
  ${sets.join('')}
</body></html>`;

const browser = await chromium.launch({
  executablePath: process.env.PW_CHROMIUM_PATH || undefined,
});
try {
  const page = await browser.newPage({
    viewport: { width: 2600, height: 1200 },
    deviceScaleFactor: 1,
  });
  await page.setContent(html);
  await page.evaluate(() => Promise.all([...document.images].map((image) => image.decode())));
  const out = join(shots, 'review-sheet.png');
  writeFileSync(
    out,
    encodePng(decodePng(await page.screenshot({ fullPage: true })), { alpha: false }),
  );
  console.log(`review sheet written to ${out}`);
} finally {
  await browser.close();
}
