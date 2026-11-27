// SPDX-License-Identifier: GPL-3.0-only
// Store screenshots (T23, T34): App Store 6.9" (1320 x 2868) and Android / Zapstore phone
// (1080 x 2400), one set of six per language (all ten), each with a caption band above the screen.
//
// The screens come from the real app: the test-flag build (VITE_TEST_FLAGS=1) with the
// store-screenshot household (`?seed=store`: the go-bag fixture with the product names of
// tests/fixtures/store/names.json in the set's language), the clock frozen on the fixture's day
// (tests/e2e/clock.ts) and the Open Food Facts transport faked (`fake=off`), so nothing leaves
// localhost. The browser locale is the language's own, so dates and numbers are formatted as that
// phone would show them. iOS sets use the iOS mode of the app, Android sets the Material mode. No
// device frame and no status bar are drawn: the screen is a plain rounded card on the pine
// background.
//
// Captions: scripts/store-captions.json (one block per language). Sample text: names.json above.
// Output folders use the App Store Connect codes of docs/release/app-store-metadata/ (es-ES,
// fr-FR, de-DE; the others are the app's own codes).
//
// Usage:  node scripts/store-screenshots.mjs [--no-build] [--lang=en,de] [--platform=ios,android]
//   --check-captions only checks that every caption fits in two lines, then stops.
//   --lang takes app language codes. PW_CHROMIUM_PATH selects the browser; STORE_SHOTS_PORT the
//   preview port (default 4184).
// Fonts: Japanese and Chinese need Noto Sans CJK installed (Debian/Ubuntu: fonts-noto-cjk and
//   fonts-noto-cjk-extra); the script stops if it is missing rather than draw them in a fallback.
// Output: ../docs/release/screenshots/{ios,android}/{folder}/NN-name.png (opaque PNG, no alpha).
//   When `optipng` is installed the files are recompressed losslessly (about 15 % smaller); the
//   pixels are the same without it.
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { decodePng, encodePng } from './png.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const outRoot = join(root, '../docs/release/screenshots');
const port = Number(process.env.STORE_SHOTS_PORT || 4184);
const base = `http://localhost:${port}`;

/** The day the sample household is anchored to (tests/e2e/clock.ts). */
const FROZEN_NOW = new Date('2026-11-24T10:00:00');
/** The scanned six-pack of the label check (services/off/fixtures.fake.ts). */
const SCANNED_BARCODE = '5601045399984';
/** Mineral water 1.5 L: three batches in three places. */
const SAMPLE_PRODUCT = 'p_agua15';

/**
 * The ten languages in store order: the app's code, the output folder (App Store Connect's code)
 * and the browser locale, which is what dates and numbers follow. English uses en-GB (day-month
 * order, like the app's own dates).
 */
const LANGUAGES = [
  { code: 'en', folder: 'en', locale: 'en-GB' },
  { code: 'pt-PT', folder: 'pt-PT', locale: 'pt-PT' },
  { code: 'es', folder: 'es-ES', locale: 'es-ES' },
  { code: 'fr', folder: 'fr-FR', locale: 'fr-FR' },
  { code: 'de', folder: 'de-DE', locale: 'de-DE' },
  { code: 'it', folder: 'it', locale: 'it-IT' },
  { code: 'pl', folder: 'pl', locale: 'pl-PL' },
  { code: 'ru', folder: 'ru', locale: 'ru-RU' },
  { code: 'ja', folder: 'ja', locale: 'ja-JP', cjk: 'Noto Sans CJK JP' },
  { code: 'zh-Hans', folder: 'zh-Hans', locale: 'zh-CN', cjk: 'Noto Sans CJK SC' },
];

const args = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const [key, value] = a.replace(/^--/, '').split('=');
    return [key, value ?? true];
  }),
);
const list = (value, fallback) => (typeof value === 'string' ? value.split(',') : fallback);

/**
 * Canvas and screen geometry. The screen is captured at exactly the size it is shown at (the
 * device scale factor is chosen for that), so nothing is resampled.
 */
const PLATFORMS = {
  ios: {
    mode: 'ios',
    canvas: { width: 1320, height: 2868 },
    viewport: { width: 440, height: 956 }, // 6.9" in points
    shotWidth: 1056,
    bottom: 96,
    captionSize: 82,
    radius: 64,
  },
  android: {
    mode: 'md',
    canvas: { width: 1080, height: 2400 },
    viewport: { width: 412, height: 915 }, // 20:9 phone in dp
    shotWidth: 880,
    bottom: 76,
    captionSize: 68,
    radius: 44,
  },
};

/** One caption per screen and language (store-captions.json): two lines at most. */
const CAPTIONS = JSON.parse(readFileSync(join(root, 'scripts/store-captions.json'), 'utf8'));

/** Scrolls the visible page's content to `top`. */
async function scrollTo(page, top = 0) {
  await page.evaluate(async (y) => {
    const content = [...document.querySelectorAll('ion-content')].find((c) =>
      c.closest('.ion-page:not(.ion-page-hidden)'),
    );
    const el = await content?.getScrollElement?.();
    el?.scrollTo(0, y);
  }, top);
}

/**
 * The screens, in store order: the first three are what a search result shows. Each `go` leaves
 * the page ready to be captured.
 */
const SCREENS = [
  {
    name: 'dashboard',
    go: async () => {},
  },
  {
    name: 'expiring',
    go: async (page) => {
      await page.getByTestId('tab-expiring').click();
      await page.getByTestId('expiring-count').waitFor();
    },
  },
  {
    name: 'goBag',
    file: 'go-bag',
    go: async (page) => {
      // The Dashboard scope: At home, then the go-bag.
      await page.getByTestId('page-dashboard').getByRole('radio').nth(1).click();
      await page.getByTestId('bag-headline').waitFor();
      await scrollTo(page, 0);
    },
  },
  {
    name: 'item',
    go: async (page, { query }) => {
      await page.goto(`${base}/tabs/inventory/${SAMPLE_PRODUCT}?${query}`);
      await page.getByTestId('page-item').waitFor();
      await page.getByTestId('item-tiles').waitFor();
    },
  },
  {
    // A scanned six-pack: the check card asks whether the size is one bottle or the whole pack.
    name: 'labelCheck',
    file: 'label-check',
    go: async (page, { mode }) => {
      await page.getByTestId(mode === 'ios' ? 'tab-scan' : 'scan-fab').click();
      await page.getByTestId('page-scan').waitFor();
      await page.getByTestId('scan-manual').click();
      const form = page.getByTestId('manual-entry-form');
      await form.locator('input').fill(SCANNED_BARCODE);
      await form.locator('button[type=submit]').click();
      // The fixture's barcode has a non-standard check digit: "Use it anyway".
      const anyway = form.locator('button[type=button]');
      await Promise.race([anyway.waitFor(), page.getByTestId('found-next').waitFor()]);
      if (await anyway.isVisible()) await anyway.click();
      await page.getByTestId('found-next').click(); // "Yes, add it"
      await page.locator('[data-testid^="chk-flag-"]').first().waitFor();
    },
  },
  {
    name: 'privacy',
    go: async (page) => {
      await page.getByTestId('tab-settings').click();
      await page.getByTestId('page-settings').waitFor();
      // The privacy statement and the lookup switch at the foot of the screen, "Your data" above.
      await page
        .getByTestId('privacy-text')
        .evaluate((node) => node.closest('.mp-onb-grp')?.scrollIntoView({ block: 'end' }));
    },
  },
];

function build() {
  const result = spawnSync(
    process.execPath,
    [
      'node_modules/vite/bin/vite.js',
      'build',
      '--outDir',
      'dist-testflags',
      '--emptyOutDir',
      '--logLevel',
      'warn',
    ],
    { cwd: root, stdio: 'inherit', env: { ...process.env, VITE_TEST_FLAGS: '1' } },
  );
  if (result.status !== 0) throw new Error('the test-flag build failed');
}

async function waitForServer() {
  for (let i = 0; i < 150; i++) {
    try {
      if ((await fetch(base)).ok) return;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error('the preview server did not start');
}

/** Opens the app with the sample household in a fresh browser context and captures one screen. */
async function capture(browser, platform, language, screen) {
  const { code, locale } = language;
  const spec = PLATFORMS[platform];
  const context = await browser.newContext({
    viewport: spec.viewport,
    deviceScaleFactor: spec.shotWidth / spec.viewport.width,
    isMobile: true,
    hasTouch: true,
    colorScheme: 'light',
    locale,
  });
  const page = await context.newPage();
  await page.clock.setFixedTime(FROZEN_NOW);
  await page.addInitScript(() => window.localStorage.setItem('mp.appearance', 'light'));
  // `lang` sets the app language at start-up (src/devFlags.ts) and names the household.
  const query = `fake=off,platform&platform=${platform}&mode=${spec.mode}&lang=${code}`;
  await page.goto(`${base}/?seed=store&${query}`);
  await page.getByTestId('page-dashboard').waitFor();
  await page.getByTestId('dashboard').waitFor();
  await screen.go(page, { mode: spec.mode, query });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(1200); // page transitions, sheets and toasts settle
  const shot = await page.screenshot();
  await context.close();
  return shot;
}

const font = readFileSync(join(root, 'public/fonts/inter-latin-wght.woff2')).toString('base64');
const fontExt = readFileSync(join(root, 'public/fonts/inter-latin-ext-wght.woff2')).toString(
  'base64',
);
const fontCyrillic = readFileSync(join(root, 'public/fonts/inter-cyrillic-wght.woff2')).toString(
  'base64',
);

/**
 * Lays the screen out under its caption on the store canvas and returns an opaque PNG. Without a
 * `shot` it only measures the caption and returns how many lines it takes.
 */
async function compose(browser, platform, language, caption, shot) {
  const spec = PLATFORMS[platform];
  const { width, height } = spec.canvas;
  const image = shot ? decodePng(shot) : spec.viewport;
  const shotHeight = Math.round((image.height * spec.shotWidth) / image.width);
  const band = height - shotHeight - spec.bottom;
  const page = await browser.newPage({ viewport: spec.canvas, deviceScaleFactor: 1 });
  await page.setContent(`<!doctype html><html lang="${language.code}"><head><style>
    @font-face { font-family: Inter; font-weight: 100 900; src: url(data:font/woff2;base64,${font}) format('woff2'); }
    @font-face { font-family: InterExt; font-weight: 100 900; src: url(data:font/woff2;base64,${fontExt}) format('woff2'); }
    @font-face { font-family: InterCyrillic; font-weight: 100 900; src: url(data:font/woff2;base64,${fontCyrillic}) format('woff2'); }
    html, body { margin: 0; }
    body { width: ${width}px; height: ${height}px; background: #0F5C4D; overflow: hidden;
      font-family: Inter, InterExt, InterCyrillic, ${language.cjk ? `'${language.cjk}', ` : ''}sans-serif; -webkit-font-smoothing: antialiased; }
    .band { height: ${band}px; display: flex; align-items: center; justify-content: center;
      padding: ${Math.round(band * 0.08)}px ${Math.round(width * 0.09)}px 0; box-sizing: border-box; }
    h1 { margin: 0; color: #FFFFFF; font-size: ${spec.captionSize}px; line-height: 1.14; font-weight: 700;
      letter-spacing: ${language.cjk ? '0' : '-0.022em'}; text-align: center; text-wrap: balance; white-space: pre-line;
      ${language.cjk ? 'line-height: 1.26; word-break: keep-all; line-break: strict;' : ''} }
    img { display: block; margin: 0 auto; width: ${spec.shotWidth}px; height: ${shotHeight}px;
      border-radius: ${spec.radius}px; box-shadow: 0 0 0 2px rgba(255,255,255,.14), 0 30px 80px rgba(4,30,25,.45); }
  </style></head><body>
    <div class="band"><h1></h1></div>
    ${shot ? `<img src="data:image/png;base64,${shot.toString('base64')}" alt="">` : ''}
  </body></html>`);
  await page.locator('h1').evaluate((node, text) => (node.textContent = text), caption);
  await page.evaluate(async () => {
    await document.fonts.ready;
    await document.querySelector('img')?.decode();
  });
  const lines = await page.locator('h1').evaluate((node) => {
    const style = getComputedStyle(node);
    return Math.round(node.getBoundingClientRect().height / parseFloat(style.lineHeight));
  });
  if (!shot) {
    await page.close();
    return lines;
  }
  if (lines > 2) throw new Error(`caption is ${lines} lines, shorten it: "${caption}"`);
  const png = decodePng(await page.screenshot());
  await page.close();
  if (png.width !== width || png.height !== height) throw new Error('unexpected canvas size');
  return encodePng(png, { alpha: false });
}

/** Lossless recompression with optipng, when it is installed. */
async function optimise(files) {
  if (spawnSync('optipng', ['-v'], { stdio: 'ignore' }).status !== 0) {
    console.log('optipng is not installed: the PNGs are left as written');
    return;
  }
  const queue = [...files];
  const worker = async () => {
    for (let file = queue.shift(); file; file = queue.shift()) {
      const done = spawn('optipng', ['-quiet', '-o2', '-strip', 'all', file], { stdio: 'inherit' });
      const code = await new Promise((resolve) => done.on('close', resolve));
      if (code !== 0) throw new Error(`optipng failed on ${file}`);
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, cpus().length) }, worker));
  console.log(`optipng: ${files.length} files recompressed`);
}

const wanted = list(
  args.lang,
  LANGUAGES.map((l) => l.code),
);
const languages = wanted.map((code) => {
  const language = LANGUAGES.find((l) => l.code === code);
  if (!language) throw new Error(`unknown language "${code}"`);
  for (const screen of SCREENS) {
    if (!CAPTIONS[code]?.[screen.name]) {
      throw new Error(`no "${screen.name}" caption for "${code}": add it to store-captions.json`);
    }
  }
  return language;
});
const platforms = list(args.platform, ['ios', 'android']);
for (const { cjk } of languages) {
  if (!cjk) continue;
  const found = spawnSync('fc-list', [cjk, 'family'], { encoding: 'utf8' });
  if (found.status !== 0 || !found.stdout.includes(cjk)) {
    throw new Error(`the font "${cjk}" is not installed (fonts-noto-cjk, fonts-noto-cjk-extra)`);
  }
}

if (!args['no-build']) build();
const server = spawn(
  process.execPath,
  [
    'node_modules/vite/bin/vite.js',
    'preview',
    '--outDir',
    'dist-testflags',
    '--port',
    String(port),
    '--strictPort',
    '--host',
    'localhost',
  ],
  { cwd: root, stdio: 'ignore' },
);

try {
  await waitForServer();
  const browser = await chromium.launch({
    executablePath: process.env.PW_CHROMIUM_PATH || undefined,
  });
  // Every caption must fit in two lines on every canvas: checked before anything is captured.
  const tooLong = [];
  for (const platform of platforms) {
    for (const language of languages) {
      for (const screen of SCREENS) {
        const caption = CAPTIONS[language.code][screen.name];
        const lines = await compose(browser, platform, language, caption);
        if (lines > 2) tooLong.push(`${platform} ${language.code} ${screen.name}: ${lines} lines`);
      }
    }
  }
  if (tooLong.length > 0) {
    throw new Error(`captions longer than two lines (store-captions.json):\n${tooLong.join('\n')}`);
  }
  if (args['check-captions']) process.exit(0);
  const written = [];
  for (const platform of platforms) {
    for (const language of languages) {
      const outDir = join(outRoot, platform, language.folder);
      mkdirSync(outDir, { recursive: true });
      // A full set replaces the folder, so a renamed screen leaves no stale file behind.
      for (const old of readdirSync(outDir)) if (old.endsWith('.png')) rmSync(join(outDir, old));
      for (const [index, screen] of SCREENS.entries()) {
        const shot = await capture(browser, platform, language, screen);
        const file = `${String(index + 1).padStart(2, '0')}-${screen.file ?? screen.name}.png`;
        written.push(join(outDir, file));
        writeFileSync(
          join(outDir, file),
          await compose(browser, platform, language, CAPTIONS[language.code][screen.name], shot),
        );
        console.log(`${platform}/${language.folder}/${file}`);
      }
    }
  }
  await browser.close();
  await optimise(written);
} finally {
  server.kill();
}
