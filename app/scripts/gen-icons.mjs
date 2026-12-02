// SPDX-License-Identifier: GPL-3.0-only
// Generates every app icon and splash file from the SVG sources in resources/ (T23; the sources
// themselves are written by scripts/gen-icon-sources.py):
//   iOS      ios/App/App/Assets.xcassets/AppIcon.appiconset (light, dark, tinted) and Splash.imageset
//   Android  adaptive icon layers (foreground, monochrome), legacy launcher icons, the status-bar
//            notification icon and the splash icon (day and night) under android/app/src/main/res
//   PWA      public/icons (192, 512, maskable 512, apple-touch-icon)
//   Stores   ../docs/release/screenshots/icon-512.png and icon-1024.png
// The SVGs are drawn on a canvas in a local Chromium (the Playwright dev dependency; no network)
// and encoded by scripts/png.mjs. The generated files are committed: run this only after changing
// a source SVG.  Usage: node scripts/gen-icons.mjs   (PW_CHROMIUM_PATH selects the browser)
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { blit, encodePng, solid } from './png.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const resources = join(root, 'resources');
const androidRes = join(root, 'android/app/src/main/res');
const iosAssets = join(root, 'ios/App/App/Assets.xcassets');
const storeDir = join(root, '../docs/release/screenshots');

/**
 * ICON_BG: the photograph's studio backdrop as a flat colour (the Android colour
 * ic_launcher_background; BACKDROP in scripts/gen-icon-sources.py). SPLASH_BG: the app background
 * in both themes (docs/design/canvas/kit.css).
 */
export const ICON_BG = '#DDDCDD';
export const SPLASH_BG = { light: '#EEF1EF', dark: '#0E1412' };

const DENSITIES = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };

const source = (name) => readFileSync(join(resources, name), 'utf-8');

function write(path, image, options) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, encodePng(image, options));
  written.push(relative(root, path));
}
const written = [];

const browser = await chromium.launch({
  executablePath: process.env.PW_CHROMIUM_PATH || undefined,
});
const page = await browser.newPage();

/**
 * Draws SVG layers on a `size` x `size` canvas and returns the RGBA pixels.
 * `clip`: 'circle', or a corner radius as a fraction of the size, applied to every layer.
 */
async function raster(size, layers, clip) {
  const base64 = await page.evaluate(
    async ({ size, layers, clip }) => {
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      if (clip === 'circle') {
        ctx.beginPath();
        ctx.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
        ctx.clip();
      } else if (typeof clip === 'number') {
        ctx.beginPath();
        ctx.roundRect(0, 0, size, size, size * clip);
        ctx.clip();
      }
      for (const layer of layers) {
        if (layer.fill) {
          ctx.fillStyle = layer.fill;
          ctx.fillRect(0, 0, size, size);
          continue;
        }
        const image = new Image();
        image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(layer.svg)}`;
        await image.decode();
        const scale = layer.scale ?? 1;
        const side = size * scale;
        ctx.drawImage(image, (size - side) / 2, (size - side) / 2, side, side);
      }
      const bytes = ctx.getImageData(0, 0, size, size).data;
      let binary = '';
      for (let i = 0; i < bytes.length; i += 0x8000) {
        binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      }
      return btoa(binary);
    },
    { size, layers, clip },
  );
  return { width: size, height: size, data: Buffer.from(base64, 'base64') };
}

try {
  const icon = source('icon.svg');
  const foreground = source('icon-foreground.svg');
  const monochrome = source('icon-monochrome.svg');

  // --- iOS app icon: one 1024 px image per appearance, opaque, no alpha channel -----------------
  const appIcon = join(iosAssets, 'AppIcon.appiconset');
  rmSync(join(appIcon, 'AppIcon-512@2x.png'), { force: true }); // the Capacitor placeholder
  const iosIcons = [
    ['AppIcon-1024.png', icon, undefined],
    ['AppIcon-1024-dark.png', source('icon-dark.svg'), 'dark'],
    ['AppIcon-1024-tinted.png', source('icon-tinted.svg'), 'tinted'],
  ];
  for (const [file, svg] of iosIcons) {
    write(join(appIcon, file), await raster(1024, [{ svg }]), { alpha: false });
  }
  writeFileSync(
    join(appIcon, 'Contents.json'),
    `${JSON.stringify(
      {
        images: iosIcons.map(([filename, , appearance]) => ({
          ...(appearance ? { appearances: [{ appearance: 'luminosity', value: appearance }] } : {}),
          filename,
          idiom: 'universal',
          platform: 'ios',
          size: '1024x1024',
        })),
        info: { author: 'xcode', version: 1 },
      },
      null,
      2,
    )}\n`,
  );

  // --- iOS splash: the mark centred on the app background, light and dark -----------------------
  // LaunchScreen.storyboard shows the image aspect-fill, so a portrait phone sees the middle ~46 %
  // of the 2732 px square; the mark is 480 px wide, about 38 % of the screen width.
  const splashSet = join(iosAssets, 'Splash.imageset');
  for (const old of ['splash-2732x2732.png', 'splash-2732x2732-1.png', 'splash-2732x2732-2.png']) {
    rmSync(join(splashSet, old), { force: true });
  }
  const splashImages = [];
  for (const theme of ['light', 'dark']) {
    const mark = await raster(480, [
      { svg: source(theme === 'dark' ? 'mark-dark.svg' : 'mark.svg') },
    ]);
    const image = blit(
      solid(2732, 2732, SPLASH_BG[theme]),
      mark,
      (2732 - 480) / 2,
      (2732 - 480) / 2,
    );
    const encoded = encodePng(image, { alpha: false });
    for (const scale of ['1x', '2x', '3x']) {
      const filename = `Default@${scale}~universal~anyany${theme === 'dark' ? '-dark' : ''}.png`;
      writeFileSync(join(splashSet, filename), encoded);
      written.push(relative(root, join(splashSet, filename)));
      splashImages.push({
        ...(theme === 'dark' ? { appearances: [{ appearance: 'luminosity', value: 'dark' }] } : {}),
        idiom: 'universal',
        filename,
        scale,
      });
    }
  }
  writeFileSync(
    join(splashSet, 'Contents.json'),
    `${JSON.stringify({ images: splashImages, info: { version: 1, author: 'xcode' } }, null, 2)}\n`,
  );

  // --- Android ----------------------------------------------------------------------------------
  for (const [density, factor] of Object.entries(DENSITIES)) {
    const mipmap = join(androidRes, `mipmap-${density}`);
    // Adaptive layers on the 108 dp canvas. The background layer is the colour resource
    // ic_launcher_background (ICON_BG), so the foreground is the cut-out alone on transparency.
    write(
      join(mipmap, 'ic_launcher_foreground.png'),
      await raster(108 * factor, [{ svg: foreground }]),
    );
    write(
      join(mipmap, 'ic_launcher_monochrome.png'),
      await raster(108 * factor, [{ svg: monochrome }]),
    );
    // Legacy icons (API 24 and 25 only): the adaptive layers cropped to the 72 dp viewport.
    const legacy = [{ fill: ICON_BG }, { svg: foreground, scale: 108 / 72 }];
    write(join(mipmap, 'ic_launcher.png'), await raster(48 * factor, legacy, 0.2));
    write(join(mipmap, 'ic_launcher_round.png'), await raster(48 * factor, legacy, 'circle'));
    // Status-bar notification icon: white silhouette on transparency, 24 dp.
    write(
      join(androidRes, `drawable-${density}/ic_stat_myprepstock.png`),
      await raster(24 * factor, [{ svg: source('notification.svg') }]),
    );
    // Splash icon (androidx.core.splashscreen): 288 dp canvas, the mark inside the 192 dp circle.
    for (const [qualifier, svg] of [
      ['', source('mark.svg')],
      ['-night', source('mark-dark.svg')],
    ]) {
      write(
        join(androidRes, `drawable${qualifier}-${density}/splash_icon.png`),
        await raster(288 * factor, [{ svg, scale: 128 / 288 }]),
      );
    }
  }

  // --- PWA --------------------------------------------------------------------------------------
  const pwa = join(root, 'public/icons');
  const tile = source('icon-tile.svg');
  write(join(pwa, 'icon-192.png'), await raster(192, [{ svg: tile }]));
  write(join(pwa, 'icon-512.png'), await raster(512, [{ svg: tile }]));
  write(
    join(pwa, 'icon-maskable-512.png'),
    await raster(512, [{ svg: source('icon-maskable.svg') }]),
    {
      alpha: false,
    },
  );
  write(join(pwa, 'apple-touch-icon.png'), await raster(180, [{ svg: icon }]), { alpha: false });

  // --- Store listing icons (App Store Connect takes the 1024 from the build; Zapstore: 512) -----
  write(join(storeDir, 'icon-1024.png'), await raster(1024, [{ svg: icon }]), { alpha: false });
  write(join(storeDir, 'icon-512.png'), await raster(512, [{ svg: icon }]), { alpha: false });
} finally {
  await browser.close();
}

console.log(`${written.length} files written:`);
for (const path of written.sort()) console.log(`  ${path}`);
