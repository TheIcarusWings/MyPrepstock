// SPDX-License-Identifier: GPL-3.0-only
// Review screenshots of the Scan screen (T14): 390 x 844, scale 1. iOS and Material mode, light
// and dark, offline (chip + card, as on the artboards), with Chromium's fake camera showing a
// generated EAN-13 behind the viewfinder; plus the camera-denied state (R2).
// Uses the dev server because the `?mode=` and `?fake=` flags exist only in development builds.
// The fake scanner shows the camera but never decodes, so the viewfinder stays as on the artboard.
// Output: tests/screenshots/t14/*.png
import { spawn, execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import bwipjs from 'bwip-js/node';

const root = fileURLToPath(new URL('..', import.meta.url));
const outDir = `${root}tests/screenshots/t14`;
const port = 5175;
const base = `http://localhost:${port}`;
mkdirSync(outDir, { recursive: true });

async function fakeCameraVideo() {
  const dir = join(tmpdir(), 'myprepstock-e2e');
  const y4m = join(dir, 'screenshot-ean13.y4m');
  if (existsSync(y4m)) return y4m;
  mkdirSync(dir, { recursive: true });
  const png = join(dir, 'screenshot-ean13.png');
  writeFileSync(
    png,
    await bwipjs.toBuffer({
      bcid: 'ean13',
      text: '5600000000106',
      scale: 3,
      height: 16,
      includetext: true,
      paddingwidth: 14,
      paddingheight: 10,
      backgroundcolor: 'E9EEEB',
    }),
  );
  // A dim, warm "kitchen" background with the pack label in the middle.
  execFileSync('ffmpeg', [
    '-y',
    '-loglevel',
    'error',
    '-loop',
    '1',
    '-i',
    png,
    '-vf',
    'pad=720:1280:(ow-iw)/2:(oh-ih)/2-60:0x3a352e,format=yuv420p',
    '-r',
    '5',
    '-frames:v',
    '5',
    y4m,
  ]);
  return y4m;
}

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

async function shoot(browser, { name, mode, theme, fakeOptions, offline }) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 1,
    isMobile: true,
    hasTouch: true,
    colorScheme: 'light',
    permissions: ['camera'],
  });
  const page = await context.newPage();
  await page.addInitScript(
    ([appearance, options]) => {
      window.localStorage.setItem('mp.appearance', appearance);
      window.__mpFakeScannerOptions = options;
    },
    [theme, fakeOptions],
  );
  const path = mode === 'ios' ? '/tabs/scan' : '/scan';
  await page.goto(`${base}${path}?mode=${mode}&fake=scanner`);
  await page.getByTestId('page-scan').waitFor();
  if (offline) await context.setOffline(true);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(1500); // camera start and page transition
  await page.screenshot({ path: `${outDir}/${name}.png` });
  await context.close();
}

try {
  const y4m = await fakeCameraVideo();
  await waitForServer();
  const browser = await chromium.launch({
    executablePath: process.env.PW_CHROMIUM_PATH || undefined,
    args: [
      '--use-fake-device-for-media-stream',
      '--use-fake-ui-for-media-stream',
      `--use-file-for-fake-video-capture=${y4m}`,
    ],
  });
  const live = { previewCamera: true, torch: true };
  for (const mode of ['ios', 'md']) {
    for (const theme of ['light', 'dark']) {
      await shoot(browser, {
        name: `${mode}-${theme}`,
        mode,
        theme,
        fakeOptions: live,
        offline: true,
      });
    }
  }
  await shoot(browser, {
    name: 'ios-denied',
    mode: 'ios',
    theme: 'dark',
    fakeOptions: { startError: 'permissionDenied' },
    offline: false,
  });
  await browser.close();
  console.log(`screenshots written to ${outDir}`);
} finally {
  server.kill();
}
