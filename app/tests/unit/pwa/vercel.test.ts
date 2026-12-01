// SPDX-License-Identifier: GPL-3.0-only
// app/vercel.json (docs/architecture.md 15.2, 19 T25): the header CSP matches the meta CSP, the
// caching rules cover the shell, the service worker and the hashed assets, and the SPA rewrite
// never swallows files.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

interface Header {
  key: string;
  value: string;
}
interface Config {
  framework: string | null;
  installCommand: string;
  buildCommand: string;
  outputDirectory: string;
  rewrites: { source: string; destination: string }[];
  headers: { source: string; headers: Header[] }[];
}

const read = (path: string) => readFileSync(join(process.cwd(), path), 'utf-8');
const config = JSON.parse(read('vercel.json')) as Config;

// Vercel sources are path-to-regexp patterns; the ones used here are regexes plus `:name`.
const toRegExp = (source: string) => new RegExp(`^${source.replace(/:[a-z]+/g, '[^/]+')}$`);
const matches = (source: string, path: string) => toRegExp(source).test(path);

function headersFor(path: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const block of config.headers) {
    if (matches(block.source, path)) for (const h of block.headers) out[h.key] = h.value;
  }
  return out;
}

const rewritten = (path: string) => config.rewrites.some((r) => matches(r.source, path));

function metaCsp(): string {
  const html = read('index.html');
  const m = /http-equiv="Content-Security-Policy"\s+content="([^"]+)"/.exec(html);
  if (!m?.[1]) throw new Error('index.html has no CSP meta tag');
  return m[1];
}

describe('app/vercel.json', () => {
  it('builds the app from its own root directory', () => {
    expect(config.installCommand).toBe('npm ci');
    expect(config.buildCommand).toBe('npm run build');
    expect(config.outputDirectory).toBe('dist');
    expect(config.framework).toBeNull();
  });

  it('the header CSP is the meta CSP plus frame-ancestors (meta cannot set it)', () => {
    const header = headersFor('/')['Content-Security-Policy'];
    expect(header).toBe(`${metaCsp()}; frame-ancestors 'none'`);
  });

  it('sets the other security headers on every path', () => {
    for (const path of ['/', '/inventory', '/assets/index-abc.js', '/sw.js']) {
      const h = headersFor(path);
      expect(h['X-Content-Type-Options']).toBe('nosniff');
      expect(h['Referrer-Policy']).toBe('no-referrer');
      expect(h['Permissions-Policy']).toBe('camera=(self), microphone=(), geolocation=()');
    }
  });

  it('never caches the shell, the service worker or the manifest', () => {
    for (const path of [
      '/',
      '/index.html',
      '/inventory',
      '/item/12',
      '/sw.js',
      '/workbox-1a2b3c4d.js',
      '/registerSW.js',
      '/manifest.webmanifest',
      '/theme-init.js',
    ]) {
      expect(headersFor(path)['Cache-Control'], path).toBe('public, max-age=0, must-revalidate');
    }
  });

  it('caches hashed assets, wasm included, as immutable', () => {
    const files = ['/assets/index-Abc123.js', '/assets/index-Abc123.css', '/assets/zxing_reader-x1.wasm'];
    for (const path of files) {
      expect(headersFor(path)['Cache-Control'], path).toBe('public, max-age=31536000, immutable');
    }
    expect(headersFor('/assets/zxing_reader-x1.wasm')['Content-Type']).toBe('application/wasm');
  });

  it('serves the label reader files (versioned paths) as immutable, wasm typed, .gz as bytes', () => {
    const wasm = '/ocr/engine-7.0.0-core-7.0.0/tesseract-core-simd-lstm.wasm';
    const lang = '/ocr/lang-4.0.0_best_int/eng.traineddata.gz';
    for (const path of [wasm, lang, '/ocr/engine-7.0.0-core-7.0.0/worker.min.js']) {
      expect(headersFor(path)['Cache-Control'], path).toBe('public, max-age=31536000, immutable');
      expect(rewritten(path), path).toBe(false);
    }
    expect(headersFor(wasm)['Content-Type']).toBe('application/wasm');
    expect(headersFor(lang)['Content-Type']).toBe('application/octet-stream');
  });

  it('rewrites client routes to index.html but never files', () => {
    expect(config.rewrites.every((r) => r.destination === '/index.html')).toBe(true);
    for (const path of ['/', '/inventory', '/item/12', '/settings/about']) {
      expect(rewritten(path), path).toBe(true);
    }
    for (const path of [
      '/assets/index-Abc123.js',
      '/assets/zxing_reader-x1.wasm',
      '/assets/missing',
      '/sw.js',
      '/manifest.webmanifest',
      '/icons/icon-192.png',
      '/fonts/inter-latin-wght.woff2',
      '/theme-init.js',
    ]) {
      expect(rewritten(path), path).toBe(false);
    }
  });
});
