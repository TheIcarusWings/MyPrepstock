// SPDX-License-Identifier: GPL-3.0-only
// Store screenshots (T23): App Store 6.9" (1320 x 2868) and Android / Zapstore phone (1080 x 2400),
// one set per language, each with a caption band above the screen.
//
// The screens come from the real app: the test-flag build (VITE_TEST_FLAGS=1) with the sample
// household (`?seed=sample`), the clock frozen on the fixture's day (tests/e2e/clock.ts) and the
// Open Food Facts transport faked (`fake=off`), so nothing leaves localhost. iOS sets use the iOS
// mode of the app, Android sets the Material mode. No device frame is drawn: the screen is shown
// as a plain rounded card on the pine background.
//
// Usage:  node scripts/store-screenshots.mjs [--no-build] [--lang=en,pt-PT] [--platform=ios,android]
//   PW_CHROMIUM_PATH selects the browser; STORE_SHOTS_PORT the preview port (default 4184).
// Output: ../docs/release/screenshots/{ios,android}/{language}/NN-name.png (opaque PNG, no alpha).
// To add a language (T34): add its captions to CAPTIONS and pass it in --lang; the build must
// include it (VITE_LANGS).
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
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
/** Água mineral 1,5 L: two batches in the sample household. */
const SAMPLE_BARCODE = '5601045300150';
const SAMPLE_PRODUCT = 'p_agua15';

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

/** One caption per screen and language: two lines at most at the sizes above (`\n` forces a break). */
const CAPTIONS = {
  en: {
    dashboard: 'Know how many days you’re covered',
    add: 'Add supplies in a few taps',
    expiring: 'See what expires next',
    item: 'Every batch, place and date',
    kitReview: 'A calm kit check, twice a year',
    privacy: 'No account. No tracking.\nWorks offline.',
  },
  'pt-PT': {
    dashboard: 'Saiba para quantos dias está coberto',
    add: 'Adicione mantimentos em poucos toques',
    expiring: 'Veja o que expira a seguir',
    item: 'Cada lote, com local e validade',
    kitReview: 'Uma revisão tranquila, duas vezes por ano',
    privacy: 'Sem conta. Sem rastreio.\nFunciona offline.',
  },
};

/** The screens, in store order. Each `go` leaves the page ready to be captured. */
const SCREENS = [
  {
    name: 'dashboard',
    go: async () => {},
  },
  {
    name: 'add',
    go: async (page, { mode }) => {
      await page.getByTestId(mode === 'ios' ? 'tab-scan' : 'scan-fab').click();
      await page.getByTestId('page-scan').waitFor();
      await page.getByTestId('scan-manual').click();
      const form = page.getByTestId('manual-entry-form');
      await form.locator('input').fill(SAMPLE_BARCODE);
      await form.locator('button[type=submit]').click();
      // The fixture's barcode has a non-standard check digit: "Use it anyway".
      const anyway = form.locator('button[type=button]');
      await Promise.race([anyway.waitFor(), page.getByTestId('found-next').waitFor()]);
      if (await anyway.isVisible()) await anyway.click();
      await page.getByTestId('found-next').click(); // "Yes, add more"
      await page.getByTestId('quick-plus12').click(); // expiry: +1 yr
      await page.getByTestId('pack-12').click(); // 12 bottles
      await page.getByTestId('qty-done').click();
      await page.getByTestId('add-saved').waitFor(); // Saved, with the merge line
      // On a phone the first dated item offers reminders; "Not now" leaves Saved in view.
      const notNow = page.getByTestId('prepermission-not-now');
      if (
        await notNow.waitFor({ timeout: 2500 }).then(
          () => true,
          () => false,
        )
      )
        await notNow.click();
    },
  },
  {
    name: 'expiring',
    go: async (page) => {
      await page.getByTestId('tab-expiring').click();
      await page.getByTestId('expiring-count').waitFor();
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
    name: 'kitReview',
    file: 'kit-review',
    go: async (page, { query }) => {
      await page.goto(`${base}/kit-review?${query}`);
      await page.getByTestId('page-kit-review').waitFor();
      // A review in progress: the first three checks ticked.
      for (let i = 0; i < 3; i++) await page.getByTestId('kit-check-tick').nth(i).click();
    },
  },
  {
    name: 'privacy',
    go: async (page) => {
      await page.getByTestId('tab-settings').click();
      await page.getByTestId('page-settings').waitFor();
      await page
        .getByTestId('privacy-text')
        .evaluate((node) => node.scrollIntoView({ block: 'center' }));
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
  const spec = PLATFORMS[platform];
  const context = await browser.newContext({
    viewport: spec.viewport,
    deviceScaleFactor: spec.shotWidth / spec.viewport.width,
    isMobile: true,
    hasTouch: true,
    colorScheme: 'light',
    // The browser locale some dates follow; English uses day-month order like the app's own dates.
    locale: language === 'en' ? 'en-GB' : language,
  });
  const page = await context.newPage();
  await page.clock.setFixedTime(FROZEN_NOW);
  await page.addInitScript(() => window.localStorage.setItem('mp.appearance', 'light'));
  // `lang` sets the app language at start-up (src/devFlags.ts); the sample household is English.
  const query = `fake=off,platform&platform=${platform}&mode=${spec.mode}&lang=${language}`;
  await page.goto(`${base}/?seed=sample&${query}`);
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

/** Lays the screen out under its caption on the store canvas and returns an opaque PNG. */
async function compose(browser, platform, caption, shot) {
  const spec = PLATFORMS[platform];
  const { width, height } = spec.canvas;
  const image = decodePng(shot);
  const shotHeight = Math.round((image.height * spec.shotWidth) / image.width);
  const band = height - shotHeight - spec.bottom;
  const page = await browser.newPage({ viewport: spec.canvas, deviceScaleFactor: 1 });
  await page.setContent(`<!doctype html><html><head><style>
    @font-face { font-family: Inter; font-weight: 100 900; src: url(data:font/woff2;base64,${font}) format('woff2'); }
    @font-face { font-family: InterExt; font-weight: 100 900; src: url(data:font/woff2;base64,${fontExt}) format('woff2'); }
    html, body { margin: 0; }
    body { width: ${width}px; height: ${height}px; background: #0F5C4D; overflow: hidden;
      font-family: Inter, InterExt, sans-serif; -webkit-font-smoothing: antialiased; }
    .band { height: ${band}px; display: flex; align-items: center; justify-content: center;
      padding: ${Math.round(band * 0.08)}px ${Math.round(width * 0.09)}px 0; box-sizing: border-box; }
    h1 { margin: 0; color: #FFFFFF; font-size: ${spec.captionSize}px; line-height: 1.14; font-weight: 700;
      letter-spacing: -0.022em; text-align: center; text-wrap: balance; white-space: pre-line; }
    img { display: block; margin: 0 auto; width: ${spec.shotWidth}px; height: ${shotHeight}px;
      border-radius: ${spec.radius}px; box-shadow: 0 0 0 2px rgba(255,255,255,.14), 0 30px 80px rgba(4,30,25,.45); }
  </style></head><body>
    <div class="band"><h1></h1></div>
    <img src="data:image/png;base64,${shot.toString('base64')}" alt="">
  </body></html>`);
  await page.locator('h1').evaluate((node, text) => (node.textContent = text), caption);
  await page.evaluate(async () => {
    await document.fonts.ready;
    await document.querySelector('img').decode();
  });
  const lines = await page.locator('h1').evaluate((node) => {
    const style = getComputedStyle(node);
    return Math.round(node.getBoundingClientRect().height / parseFloat(style.lineHeight));
  });
  if (lines > 2) throw new Error(`caption is ${lines} lines, shorten it: "${caption}"`);
  const png = decodePng(await page.screenshot());
  await page.close();
  if (png.width !== width || png.height !== height) throw new Error('unexpected canvas size');
  return encodePng(png, { alpha: false });
}

const languages = list(args.lang, ['en', 'pt-PT']);
const platforms = list(args.platform, ['ios', 'android']);
for (const language of languages) {
  if (!CAPTIONS[language]) throw new Error(`no captions for "${language}": add them to CAPTIONS`);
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
  for (const platform of platforms) {
    for (const language of languages) {
      const outDir = join(outRoot, platform, language);
      mkdirSync(outDir, { recursive: true });
      for (const [index, screen] of SCREENS.entries()) {
        const shot = await capture(browser, platform, language, screen);
        const file = `${String(index + 1).padStart(2, '0')}-${screen.file ?? screen.name}.png`;
        writeFileSync(
          join(outDir, file),
          await compose(browser, platform, CAPTIONS[language][screen.name], shot),
        );
        console.log(`${platform}/${language}/${file}`);
      }
    }
  }
  await browser.close();
} finally {
  server.kill();
}
