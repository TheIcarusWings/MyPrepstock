// SPDX-License-Identifier: GPL-3.0-only
// @vitest-environment node
// pdfmake is a lazy chunk (docs/architecture.md 10.6 rule 9, 18.1): a production build puts it, and
// its fonts, in a file the page does not load up front. The build runs into a temporary folder.
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from 'vite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { initialScripts } from '../../../scripts/check-budget.mjs';

const appRoot = join(import.meta.dirname, '..', '..', '..');
const out = mkdtempSync(join(tmpdir(), 'mp-build-'));
let html = '';
const files = new Map<string, string>();

beforeAll(async () => {
  await build({
    root: appRoot,
    logLevel: 'silent',
    build: { outDir: out, emptyOutDir: true },
  });
  html = readFileSync(join(out, 'index.html'), 'utf-8');
  for (const name of readdirSync(join(out, 'assets')))
    if (name.endsWith('.js')) files.set(`assets/${name}`, readFileSync(join(out, 'assets', name), 'utf-8'));
}, 120_000);

afterAll(() => rmSync(out, { recursive: true, force: true }));

describe('production build', () => {
  // pdfmake's virtual file system API and the bundled font names only occur in the renderer.
  const marker = 'Roboto-Medium.ttf';

  it('keeps pdfmake and its fonts out of every initial script', () => {
    const initial = initialScripts(html).map((p) => p.replace(/^\//, ''));
    expect(initial.length).toBeGreaterThan(0);
    for (const path of initial) {
      const code = readFileSync(join(out, path), 'utf-8');
      expect(code, path).not.toContain(marker);
      expect(code, path).not.toContain('addVirtualFileSystem');
    }
  });

  it('puts pdfmake in a chunk of its own', () => {
    const holders = [...files].filter(([, code]) => code.includes(marker)).map(([path]) => path);
    expect(holders).toHaveLength(1);
    const holder = (holders[0] as string).replace(/^assets\//, '');
    // Nothing preloads it: the page asks for it when a PDF is built.
    expect(html).not.toContain(holder);
  });
});

describe('production build: the label reader (ADR-0009)', () => {
  // tesseract.js's own option name only occurs in its API, which lives in ocrEngine-*.js.
  const marker = 'workerBlobURL';

  it('keeps tesseract.js out of every initial script, in the ocrEngine chunk only', () => {
    const initial = initialScripts(html).map((p) => p.replace(/^\//, ''));
    for (const path of initial) expect(readFileSync(join(out, path), 'utf-8'), path).not.toContain(marker);
    const holders = [...files].filter(([, code]) => code.includes(marker)).map(([path]) => path);
    expect(holders).toHaveLength(1);
    expect(holders[0]).toMatch(/^assets\/ocrEngine-[\w-]+\.js$/);
    expect(html).not.toContain(holders[0]!.replace(/^assets\//, ''));
  });

  it('never names a CDN for the engine, and leaves the reader out of the precache', () => {
    for (const [path, code] of files) expect(code, path).not.toMatch(/cdn\.jsdelivr\.net\/npm\/tesseract|unpkg\.com/);
    const sw = readFileSync(join(out, 'sw.js'), 'utf-8');
    expect(sw).not.toMatch(/url:"(ocr\/|assets\/(ocrEngine|ocrReader|ReadLabelSheet|labelCamera|labelReader))/);
    expect(sw).toContain('mp-ocr');
  });
});
