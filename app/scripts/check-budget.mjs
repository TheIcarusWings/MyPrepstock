// SPDX-License-Identifier: GPL-3.0-only
// Bundle budget check: docs/architecture.md section 18.1. Run after `vite build`; exits 1 when a
// budget is exceeded.
//   - Initial JS (gzip): every script and modulepreload referenced by dist/index.html, <= 350 KB
//   - Fonts: dist/fonts/*.woff2, <= 120 KB
//   - PWA precache total: every file listed in the generated service worker, <= 5 MB (5120 KB;
//     raised on 30 Nov 2026 for the essentials picker; 4 MB to 4.5 MB on 25 Nov 2026 for photos)
//   - The desktop web layout's lazy chunk (gzip), assets/desktopLayout-*.js, <= 25 KB
//     (docs/design/desktop-web.md §12 rule 6)
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { gzipSync } from 'node:zlib';

const KB = 1024;
export const BUDGETS = {
  initialJsGzip: 350 * KB,
  fonts: 120 * KB,
  precache: 5120 * KB,
  desktopChunkGzip: 25 * KB,
};

/** The desktop layout chunk (src/ui/desktop/desktopLayout.tsx), by its file name. */
export function desktopChunks(files) {
  return files.filter((f) => /^desktopLayout-[\w-]+\.js$/.test(f));
}

/** Paths of the JS files the HTML loads up front (scripts and modulepreloads). */
export function initialScripts(html) {
  const found = new Set();
  for (const m of html.matchAll(/<script\b[^>]*\bsrc="([^"]+)"/g)) found.add(m[1]);
  for (const m of html.matchAll(/<link\b[^>]*\brel="modulepreload"[^>]*\bhref="([^"]+)"/g))
    found.add(m[1]);
  return [...found].filter((p) => p.endsWith('.js') && !/^https?:/.test(p));
}

/** URLs listed in the generated service worker's precache manifest, relative to dist. */
export function precacheUrls(swSource) {
  return [...swSource.matchAll(/\{url:"([^"]+)"/g)].map((m) => m[1]);
}

const strip = (p) => p.replace(/^\//, '');

export function measure(distDir) {
  const html = readFileSync(join(distDir, 'index.html'), 'utf-8');
  const initialJsGzip = initialScripts(html).reduce(
    (sum, p) => sum + gzipSync(readFileSync(join(distDir, strip(p)))).length,
    0,
  );

  const fontsDir = join(distDir, 'fonts');
  const fonts = existsSync(fontsDir)
    ? readdirSync(fontsDir)
        .filter((f) => f.endsWith('.woff2'))
        .reduce((sum, f) => sum + statSync(join(fontsDir, f)).size, 0)
    : 0;

  const sw = readFileSync(join(distDir, 'sw.js'), 'utf-8');
  const urls = precacheUrls(sw);
  const precache = urls.reduce((sum, u) => sum + statSync(join(distDir, strip(u))).size, 0);

  const assetsDir = join(distDir, 'assets');
  const desktopChunkGzip = existsSync(assetsDir)
    ? desktopChunks(readdirSync(assetsDir)).reduce(
        (sum, f) => sum + gzipSync(readFileSync(join(assetsDir, f))).length,
        0,
      )
    : 0;

  return { initialJsGzip, fonts, precache, precacheEntries: urls.length, desktopChunkGzip };
}

export function check(distDir, budgets = BUDGETS) {
  const m = measure(distDir);
  const rows = [
    { name: 'Initial JS (gzip)', value: m.initialJsGzip, limit: budgets.initialJsGzip },
    { name: 'Fonts', value: m.fonts, limit: budgets.fonts },
    {
      name: `PWA precache (${m.precacheEntries} files)`,
      value: m.precache,
      limit: budgets.precache,
    },
    { name: 'Desktop layout chunk (gzip)', value: m.desktopChunkGzip, limit: budgets.desktopChunkGzip },
  ];
  return rows.map((r) => ({ ...r, ok: r.value <= r.limit }));
}

function main() {
  const dist = resolve(fileURLToPath(new URL('..', import.meta.url)), 'dist');
  if (!existsSync(join(dist, 'index.html'))) {
    console.error('dist/ not found: run `npm run build` first.');
    process.exit(1);
  }
  const rows = check(dist);
  for (const r of rows) {
    const kb = (n) => `${(n / KB).toFixed(1)} KB`;
    console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}: ${kb(r.value)} (budget ${kb(r.limit)})`);
  }
  if (rows.some((r) => !r.ok)) {
    console.error('Bundle budget exceeded (docs/architecture.md section 18.1).');
    process.exit(1);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
